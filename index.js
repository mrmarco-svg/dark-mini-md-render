const P = require("pino");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const path = require("path");
const { extractText, readConfig, ROOT, getSenderJid, isGlobalOwner, isSessionOwner, authorizeCommand } = require("./utils/helpers");
const { startAdminServer } = require("./web/admin");

const DATA_DIR = process.env.DATA_DIR || ROOT;
const SESSIONS_ROOT = path.join(DATA_DIR, "sessions");
const SESSION_REGISTRY = path.join(DATA_DIR, "sessions.json");
const sessionStates = new Map();
const plugins = {};
let baileys;
let adminServer;
let shuttingDown = false;
global.startTime = Date.now();
global.plugins = plugins;
global.tempPlay = global.tempPlay || Object.create(null);

function safeSessionId(value) {
  const id = String(value || "main").trim().toLowerCase();
  return id.replace(/[^a-z0-9_-]/g, "-").slice(0, 40) || "main";
}

function loadPlugins() {
  const pluginDir = path.join(ROOT, "plugins");
  for (const file of fs.readdirSync(pluginDir).filter((f) => f.endsWith(".js"))) {
    plugins[file.slice(0, -3)] = require(path.join(pluginDir, file));
  }
}

function getSessionDefinitions(config) {
  try {
    if (fs.existsSync(SESSION_REGISTRY)) {
      const saved = JSON.parse(fs.readFileSync(SESSION_REGISTRY, "utf8"));
      if (Array.isArray(saved) && saved.length) return saved.filter((item) => !(process.env.ONLY_USER_SESSIONS === "true" && safeSessionId(item.id) === "main"));
    }
  } catch (error) { console.error("Lecture sessions.json :", error.message); }
  if (Array.isArray(config.sessions) && config.sessions.length) {
    return config.sessions.map((session, index) => ({
      id: safeSessionId(session.id || `session-${index + 1}`),
      mode: String(session.mode || config.connectionMode || "qr").toLowerCase(),
      phoneNumber: session.phoneNumber || session.phone || ""
    }));
  }
  if (process.env.ONLY_USER_SESSIONS === "true") return [];
  return [{
    id: safeSessionId(process.env.SESSION_ID || "main"),
    mode: String(process.env.CONNECTION_MODE || config.connectionMode || "qr").toLowerCase(),
    phoneNumber: process.env.PAIRING_NUMBER || config.pairingNumber || ""
  }];
}

function normalizePhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.${process.hrtime.bigint()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, file);
}

function printPairingCode(sessionId, code) {
  console.log(`\n🔐 [${sessionId}] CODE D’APPAIRAGE : ${code}`);
  console.log("Ouvrez WhatsApp > Appareils connectés > Connecter un appareil > Connecter avec un numéro de téléphone.\n");
}

async function createSession(definition) {
  const sessionId = safeSessionId(definition.id);
  const existing = sessionStates.get(sessionId);
  if (existing?.starting || existing?.socket) return existing;
  const stateInfo = { id: sessionId, owner: definition.owner || process.env.PANEL_USER || "owner", starting: true, socket: null, reconnectTimer: null, pairingRequested: false, connectedAt: null, mode: definition.mode, authState: null, whatsappJids: [] };
  sessionStates.set(sessionId, stateInfo);
  const sessionDir = path.join(SESSIONS_ROOT, sessionId);

  try {
    const { state, saveCreds } = await baileys.useMultiFileAuthState(sessionDir);
    const sock = baileys.default({
      logger: P({ level: "silent" }),
      auth: state,
      // WhatsApp refuse parfois le pairing avec un triple navigateur arbitraire.
      // Browsers.ubuntu produit un identifiant compatible avec Baileys v7.
      browser: baileys.Browsers.ubuntu("Chrome"),
      markOnlineOnConnect: false,
      syncFullHistory: false
    });
    sock.sessionId = sessionId;
    stateInfo.socket = sock;
    stateInfo.authState = state;
    stateInfo.starting = false;

    const nativeSendMessage = sock.sendMessage.bind(sock);
    sock.sendMessage = async (jid, content, options = {}) => {
      if (!content || content.react || content.delete || content.sticker) return nativeSendMessage(jid, content, options);
      const contextInfo = {
        ...(content.contextInfo || {}),
        isForwarded: true,
        forwardingScore: 2,
        forwardedNewsletterMessageInfo: {
          newsletterJid: "120363401081959362@newsletter",
          serverMessageId: 100,
          newsletterName: "Voir la chaîne officielle 📢"
        }
      };
      return nativeSendMessage(jid, { ...content, contextInfo }, options);
    };

    sock.ev.on("creds.update", saveCreds);
    const reactStatus = require("./event/reactstatus");
    require("./event/welcome")(sock);
    require("./event/reactMessage")(sock);

    sock.ev.on("messages.upsert", async ({ messages = [] }) => {
      const currentConfig = readConfig();
      const statusMessages = messages.filter((message) => message?.key?.remoteJid === "status@broadcast" && !message.key.fromMe);
      if (currentConfig.reactstatus && statusMessages.length) await reactStatus(sock, { messages: statusMessages });

      for (const msg of messages) {
        if (!msg?.message) continue;
        const isOwner = isGlobalOwner(msg, currentConfig) || isSessionOwner(msg, stateInfo);
        // Le numéro qui a ouvert cette session peut utiliser son propre bot.
        // Les messages fromMe d’une autre identité restent ignorés.
        if (msg.key.fromMe && !isOwner) continue;
        const privateMode = currentConfig.publicmode === false;
        // En mode privé, le propriétaire peut commander depuis son propre numéro (fromMe).
        // Les messages entrants d'autres utilisateurs restent ignorés.
        if (privateMode && !isOwner) continue;
        const timestamp = Number(msg.messageTimestamp || 0) * 1000;
        if (timestamp && timestamp < (stateInfo.connectedAt || Date.now())) continue;
        msg.sessionId = sessionId;
        const text = extractText(msg).trim();
        if (!text) continue;
        // Une réponse 1/2 au menu musical est une continuation de play,
        // pas une nouvelle commande nécessitant un préfixe.
        const playKey = `${sessionId}:${msg.key.remoteJid}`;
        if (/^[12]$/.test(text) && global.tempPlay?.[playKey] && plugins.numberplay) {
          msg.command = "numberplay";
          await plugins.numberplay.execute(sock, msg, []);
          console.log(`[${sessionId}] Plugin exécuté : numberplay`);
          continue;
        }
        const usedPrefix = currentConfig.prefixes?.find((prefix) => text.startsWith(prefix));
        if (!usedPrefix) continue;
        const tokens = text.slice(usedPrefix.length).trim().split(/\s+/).filter(Boolean);
        const requested = (tokens.shift() || "").toLowerCase();
        if (!requested) continue;
        let command = requested;
        if (!plugins[command]) {
          const aliasOwner = Object.entries(plugins).find(([, plugin]) => plugin?.alias?.map((alias) => alias.toLowerCase()).includes(requested));
          if (aliasOwner) command = aliasOwner[0];
        }
        const plugin = plugins[command];
        if (!plugin || typeof plugin.execute !== "function") continue;
        try {
          const authorization = await authorizeCommand(sock, msg, stateInfo, plugin, currentConfig);
          if (!authorization.allowed) {
            const text = authorization.permission === "global-owner"
              ? "❌ Cette commande est réservée au propriétaire global."
              : authorization.permission === "session-owner"
                ? "❌ Cette commande est réservée au propriétaire de cette session ou au propriétaire global."
                : authorization.permission === "admin"
                  ? "❌ Cette commande exige que l’expéditeur et le bot soient administrateurs du groupe."
                  : "❌ Vous n’êtes pas autorisé à utiliser cette commande.";
            await sock.sendMessage(msg.key.remoteJid, { text }, { quoted: msg });
            continue;
          }
          msg.command = requested;
          await plugin.execute(sock, msg, tokens);
          console.log(`[${sessionId}] Plugin exécuté : ${command}`);
        } catch (error) {
          console.error(`[${sessionId}] Erreur plugin ${command} :`, error);
          await sock.sendMessage(msg.key.remoteJid, { text: "❌ Une erreur est survenue pendant l'exécution de cette commande." }, { quoted: msg }).catch(() => {});
        }
      }
    });

    sock.ev.on("connection.update", async ({ connection, qr, lastDisconnect }) => {
      if (qr && stateInfo.mode === "qr") {
        stateInfo.qr = qr;
        console.log(`\n📲 [${sessionId}] SCANNEZ LE QR CODE `);
        qrcode.generate(qr, { small: true });
      } else if (qr && stateInfo.mode === "pairing") {
        stateInfo.qr = null;
        // Le QR est émis même en mode pairing : c'est le signal officiel
        // indiquant que le socket est prêt à demander le code.
        if (!stateInfo.pairingRequested && !state.creds.registered) {
          const phone = normalizePhone(definition.phoneNumber || process.env.PAIRING_NUMBER);
          if (!phone) {
            stateInfo.pairingError = "pairingNumber manquant";
            console.error(`[${sessionId}] Pairing impossible : numéro international manquant.`);
          } else {
            stateInfo.pairingRequested = true;
            try {
              const code = await sock.requestPairingCode(phone);
              stateInfo.pairingCode = code;
              stateInfo.pairingError = null;
              setTimeout(() => { if (stateInfo.pairingCode === code) stateInfo.pairingCode = null; }, 300000);
              printPairingCode(sessionId, code);
            } catch (error) {
              stateInfo.pairingRequested = false;
              stateInfo.pairingError = error.message;
              console.error(`[${sessionId}] Impossible de demander le code de pairing :`, error.stack || error.message);
            }
          }
        }
      }
      if (connection === "open") {
        stateInfo.whatsappJids = [sock.user?.id, sock.user?.lid].filter(Boolean);
        stateInfo.whatsappJid = sock.user?.id || null;
        stateInfo.whatsappLid = sock.user?.lid || null;
        stateInfo.qr = null;
        stateInfo.pairingCode = null;
        stateInfo.connectedAt = Date.now();
        stateInfo.starting = false;
        console.log(`✅ [${sessionId}] DARK-MINI-MD CONNECTÉ — mode ${stateInfo.mode}`);
        if (sock.user?.id && !stateInfo.connectionMessageSent) {
          stateInfo.connectionMessageSent = true;
          await require("./event/connect")(sock, sock.user.id);
        }
      }
      if (connection === "close") {
        stateInfo.socket = null;
        stateInfo.starting = false;
        stateInfo.connectionMessageSent = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (statusCode === baileys.DisconnectReason.loggedOut || statusCode === 401) {
          console.error(`❌ [${sessionId}] Session déconnectée. Supprimez sessions/${sessionId}/ pour refaire un appairage.`);
          return;
        }
        if (!shuttingDown && !stateInfo.reconnectTimer) {
          stateInfo.reconnectTimer = setTimeout(() => {
            stateInfo.reconnectTimer = null;
            createSession(definition).catch((error) => console.error(`[${sessionId}] Reconnexion :`, error));
          }, 3000);
        }
      }
    });

    return stateInfo;
  } catch (error) {
    stateInfo.starting = false;
    stateInfo.socket = null;
    console.error(`Erreur démarrage session ${sessionId} :`, error.message);
    if (!shuttingDown && !stateInfo.reconnectTimer) {
      stateInfo.reconnectTimer = setTimeout(() => {
        stateInfo.reconnectTimer = null;
        createSession(definition).catch(console.error);
      }, 5000);
    }
    return stateInfo;
  }
}

async function addSession(definition, config) {
  const normalized = { id: safeSessionId(definition.id), mode: String(definition.mode || "qr").toLowerCase(), phoneNumber: definition.phoneNumber || "", owner: definition.owner || process.env.PANEL_USER || "owner" };
  const current = getSessionDefinitions(config);
  if (!current.some((item) => safeSessionId(item.id) === normalized.id)) {
    current.push(normalized);
    writeJsonAtomic(SESSION_REGISTRY, current);
  }
  return createSession(normalized);
}

async function startBot() {
  baileys = await import("@whiskeysockets/baileys");
  loadPlugins();
  const config = readConfig();
  fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
  const definitions = getSessionDefinitions(config);
  writeJsonAtomic(SESSION_REGISTRY, definitions);
  console.log(`🚀 DARK-MINI-MD : ${definitions.length} session(s) configurée(s).`);
  await Promise.all(definitions.map(createSession));
  adminServer = startAdminServer(sessionStates, { port: Number(process.env.PORT || config.adminPort || 3000), usersPath: path.join(DATA_DIR, "users.json"), createSession: (definition) => addSession(definition, config) });
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Arrêt demandé (${signal}), fermeture des sessions...`);
  for (const state of sessionStates.values()) {
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
    try { state.socket?.ws?.close(); } catch (error) { console.error(`[${state.id}] Fermeture socket :`, error.message); }
  }
  if (adminServer) await new Promise((resolve) => adminServer.close(() => resolve()));
  process.exit(0);
}

process.on("unhandledRejection", (error) => console.error("Unhandled rejection :", error));
process.on("uncaughtException", (error) => console.error("Uncaught exception :", error));
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
startBot().catch((error) => { console.error("Erreur démarrage bot :", error); process.exitCode = 1; });

global.sessionStates = sessionStates;
