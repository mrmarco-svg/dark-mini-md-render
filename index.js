require("dotenv").config();
const { cacheViewOnce } = require("./utils/viewonceCache");

const P = require("pino");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const path = require("path");
const { extractText, readConfig, ROOT, isSessionOwner, loadSessionSettings, authorizeCommand } = require("./utils/helpers");
const { wrapSendWithFakeStatus } = require("./utils/fakeStatus");
const { useSupabaseAuthState } = require("./utils/supabase-auth-state");
const { isSupabaseConfigured } = require("./utils/supabase-storage");
const supabaseStorageModule = require("./utils/supabase-storage");
const storageRequest = typeof supabaseStorageModule.storageRequest === "function" ? supabaseStorageModule.storageRequest : null;
const { listSessions, upsertSession, deleteSession: deleteSessionRemote, getSessionSettings, upsertSessionSettings, listPanelUsers, upsertPanelUser, flushStorageWrites } = require("./utils/supabase-persistence");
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

function toSeconds(v) {
    if (v == null) return 0;
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    if (typeof v === "bigint") return Number(v);
    if (typeof v === "string") return Number(v) || 0;
    if (typeof v === "object") {
        if (typeof v.toNumber === "function") return v.toNumber();
        if (typeof v.toString === "function") {
            const n = Number(v.toString());
            if (Number.isFinite(n)) return n;
        }
        if (typeof v.low === "number") return v.low + (v.high || 0) * 4294967296;
    }
    return 0;
}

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

function getLocalSessionDefinitions(config, includeRegistry = true) {
    try {
        if (includeRegistry && fs.existsSync(SESSION_REGISTRY)) {
            const saved = JSON.parse(fs.readFileSync(SESSION_REGISTRY, "utf8"));
            if (Array.isArray(saved) && saved.length) {
                return saved.filter((item) =>
                    !(process.env.ONLY_USER_SESSIONS === "true" && safeSessionId(item.id) === "main")
                );
            }
        }
    } catch (error) {
        console.error("Lecture sessions.json :", error.message);
    }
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

async function getSessionDefinitions(config) {
    if (isSupabaseConfigured()) {
        let definitions = await listSessions();
        if (!definitions.length) {
            // Explicit one-time import only. Otherwise use configured seeds, never stale local records.
            const seeds = process.env.DARKMINI_IMPORT_LOCAL_DATA === "true"
                ? getLocalSessionDefinitions(config, true)
                : getLocalSessionDefinitions(config, false);
            for (const definition of seeds) {
                await upsertSession({
                    id: safeSessionId(definition.id),
                    mode: String(definition.mode || "qr").toLowerCase(),
                    phoneNumber: definition.phoneNumber || "",
                    owner: String(definition.owner || process.env.PANEL_USER || "owner").toLowerCase()
                });
            }
            definitions = await listSessions();
        }
        return definitions.filter((item) =>
            !(process.env.ONLY_USER_SESSIONS === "true" && safeSessionId(item.id) === "main")
        );
    }
    if (process.env.NODE_ENV === "production") {
        throw new Error("Supabase est obligatoire en production; configurez DARKMINI_STORAGE_SECRET et DARKMINI_STORAGE_URL.");
    }
    return getLocalSessionDefinitions(config);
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
    console.log(`\n🔐 [${sessionId}] CODE D'APPAIRAGE : ${code}`);
    console.log("Ouvrez WhatsApp > Appareils connectés > Connecter un appareil > Connecter avec un numéro de téléphone.\n");
}

async function createSession(definition) {
    const sessionId = safeSessionId(definition.id);
    const existing = sessionStates.get(sessionId);
    if (existing?.starting || existing?.socket) return existing;

    const sessionDir = path.join(SESSIONS_ROOT, sessionId);
    const legacyConfig = readConfig();
    const settingsPath = path.join(sessionDir, "settings.json");
    const defaults = {
        publicmode: legacyConfig.publicmode === true,
        welcome: legacyConfig.welcome !== false,
        reactstatus: legacyConfig.reactstatus !== false
    };
    if (process.env.NODE_ENV === "production" && !isSupabaseConfigured()) {
        throw new Error("Supabase est obligatoire en production; session non démarrée.");
    }
    let settings;
    if (isSupabaseConfigured()) {
        const remoteSettings = await getSessionSettings(sessionId);
        settings = { ...defaults, ...remoteSettings };
        if (process.env.DARKMINI_IMPORT_LOCAL_DATA === "true" && Object.keys(remoteSettings).length === 0) {
            const localSettings = loadSessionSettings(settingsPath, {});
            if (Object.keys(localSettings).length) {
                await upsertSessionSettings(sessionId, localSettings);
                settings = { ...defaults, ...localSettings };
            }
        }
    } else {
        settings = loadSessionSettings(settingsPath, defaults);
    }

    const stateInfo = {
        id: sessionId,
        owner: definition.owner || process.env.PANEL_USER || "owner",
        label: settings._label || null,
        starting: true,
        socket: null,
        reconnectTimer: null,
        pairingRequested: false,
        connectedAt: null,
        mode: definition.mode,
        authState: null,
        whatsappJids: [],
        settingsPath,
        persistSettings: isSupabaseConfigured()
            ? (next) => upsertSessionSettings(sessionId, next)
            : null,
        settings,
        publicmode: settings.publicmode,
        welcome: settings.welcome,
        reactstatus: settings.reactstatus
    };
    sessionStates.set(sessionId, stateInfo);

    // 🆕 Registry partagé (survit aux reconnects) + TTL 30 min
    if (!global.pairingSessions) global.pairingSessions = new Map();
    const _pairEntry = global.pairingSessions.get(sessionId);
    if (_pairEntry) {
        stateInfo.pairingRequested = _pairEntry.pairingRequested || false;
        stateInfo.pairingCode = _pairEntry.pairingCode || null;
        stateInfo._pairingIssuedAt = _pairEntry.issuedAt || null;
        stateInfo._firstAttemptAt = _pairEntry.firstAttemptAt || Date.now();
    } else {
        stateInfo._firstAttemptAt = Date.now();
        global.pairingSessions.set(sessionId, {
            pairingRequested: false,
            pairingCode: null,
            issuedAt: null,
            firstAttemptAt: stateInfo._firstAttemptAt
        });
    }

    // ⏱️ TTL 30 min pour sessions pair-* non connectées
    if (sessionId.startsWith("pair-") && !stateInfo._ttlTimer) {
        const TTL_MS = 30 * 60 * 1000;
        const elapsed = Date.now() - stateInfo._firstAttemptAt;
        const remaining = Math.max(1000, TTL_MS - elapsed);
        stateInfo._ttlTimer = setTimeout(async () => {
            if (stateInfo.connectedAt) return;
            console.log(`⏱️ [${sessionId}] TTL 30 min expiré → suppression`);
            try {
                if (stateInfo.reconnectTimer) clearTimeout(stateInfo.reconnectTimer);
                try { stateInfo.socket?.ws?.close(); } catch {}
                sessionStates.delete(sessionId);
                global.pairingSessions.delete(sessionId);
                if (isSupabaseConfigured() && typeof deleteSessionRemote === "function") {
                    await deleteSessionRemote(sessionId).catch(() => {});
                }
            } catch (err) {
                console.warn(`[${sessionId}] TTL cleanup :`, err.message);
            }
        }, remaining);
        if (stateInfo._ttlTimer.unref) stateInfo._ttlTimer.unref();
        console.log(`⏱️ [${sessionId}] TTL pair : ${Math.round(remaining / 60000)} min`);
    }

    try {
        // Supabase est l’autorité en production; le fichier Baileys n’est réservé qu’au développement.
        let authResult;
        if (isSupabaseConfigured()) {
            authResult = await useSupabaseAuthState(sessionId, {
                baileys,
                legacyAuthDir: process.env.DARKMINI_IMPORT_LOCAL_DATA === "true" ? sessionDir : null
            });
            console.log(`[${sessionId}] 🗄️ Session stockée dans Supabase`);
        } else {
            authResult = await baileys.useMultiFileAuthState(sessionDir);
            console.log(`[${sessionId}] 📁 Session stockée localement`);
        }
        const { state, saveCreds } = authResult;

        const sock = baileys.default({
            logger: P({ level: "silent" }),
            auth: state,
            browser: baileys.Browsers.ubuntu("Chrome"),
            markOnlineOnConnect: false,
            syncFullHistory: false
        });

        sock.sessionId = sessionId;
        stateInfo.socket = sock;
        stateInfo.authState = state;
        stateInfo.starting = false;

        // ─── Wrapper 1 : newsletter forwarding ─────────────────────
        const channelRef = { jid: null, name: null };

        const nativeSendMessage = sock.sendMessage.bind(sock);
        sock.sendMessage = async (jid, content, options = {}) => {
            if (!content || content.react || content.delete || content.sticker || content.edit) {
                return nativeSendMessage(jid, content, options);
            }
            const contextInfo = {
                ...(content.contextInfo || {}),
                isForwarded: true,
                forwardingScore: 2,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: channelRef.jid || "120363414773708909@newsletter",
                    serverMessageId: 100,
                    newsletterName: channelRef.name || "Voir la chaîne officielle 📢"
                }
            };
            return nativeSendMessage(jid, { ...content, contextInfo }, options);
        };

        // ─── Wrapper 2 : fakeStatus avec image (override quoted) ───
        // ✅ force: true → écrase le quoted des plugins pour afficher
        //    le fake status avec image sur CHAQUE message
        await wrapSendWithFakeStatus(sock, {
            force: true
        });

        sock.ev.on("creds.update", () => {
            saveCreds().catch((error) => console.error(`[${sessionId}] Échec sauvegarde credentials :`, error.message));
        });

        const reactStatus = require("./event/reactstatus");
        require("./event/welcome")(sock, stateInfo);
        require("./event/reactMessage")(sock);

        sock.ev.on("messages.upsert", async ({ messages = [], type }) => {
            // ✅ Ignore history sync / messages rejoués après reconnexion
            if (type && type !== "notify") return;
            const currentConfig = readConfig();
            const statusMessages = messages.filter(
                (message) => message?.key?.remoteJid === "status@broadcast" && !message.key.fromMe
            );
            if (stateInfo.reactstatus && statusMessages.length) {
                await reactStatus(sock, { messages: statusMessages }, stateInfo);
            }

            for (const msg of messages) {
                if (!msg?.message) continue;
                cacheViewOnce(msg);
                const isOwner = isSessionOwner(msg, stateInfo);
                if (msg.key.fromMe && !isOwner) continue;

                const privateMode = stateInfo.publicmode !== true;
                if (privateMode && !isOwner) continue;

                // ✅ Ignore les messages envoyés AVANT la connexion actuelle
                const _msgTs = toSeconds(msg.messageTimestamp) * 1000;
                const _connTs = stateInfo.connectedAt || Date.now();
                if (_msgTs && _msgTs < _connTs) {
                    continue;
                }

                msg.sessionId = sessionId;
                const text = extractText(msg).trim();
                if (!text) continue;

                // ─── Hook numberplay (réponse 1/2 au menu play) ──────
                const playKey = `${sessionId}:${msg.key.remoteJid}`;
                if (/^[12]$/.test(text) && global.tempPlay?.[playKey] && plugins.numberplay) {
                    msg.command = "numberplay";
                    await plugins.numberplay.execute(sock, msg, []);
                    console.log(`[${sessionId}] Plugin exécuté : numberplay`);
                    continue;
                }

                // ─── Hook pairage (réponse 1/2 au menu .pair) ──────
                const pairKey = `${sessionId}:${msg.key.remoteJid}`;
                if (/^[12]$/.test(text) && global.tempPair?.[pairKey] && plugins.pair?.handleChoice) {
                    const pending = global.tempPair[pairKey];
                    delete global.tempPair[pairKey];
                    const isExpired = pending.createdAt && (Date.now() - pending.createdAt > 5 * 60 * 1000);
                    if (!isExpired) {
                        const mode = text === "1" ? "qr" : "pairing";
                        msg.command = "pair";
                        // Fire-and-forget : ne bloque pas le loop
                        plugins.pair.handleChoice(sock, msg, pending, mode).catch((err) => {
                            console.error(`[${sessionId}] Erreur pairing :`, err.message);
                        });
                        continue;
                    }
                }


                // ─── Parsing de la commande ──────────────────────────
                const usedPrefix = currentConfig.prefixes?.find((prefix) => text.startsWith(prefix));
                if (!usedPrefix) continue;

                const tokens = text.slice(usedPrefix.length).trim().split(/\s+/).filter(Boolean);
                const requested = (tokens.shift() || "").toLowerCase();
                if (!requested) continue;

                let command = requested;
                if (!plugins[command]) {
                    // ✅ FIX : .some() au lieu de .map().includes()
                    //    → ne crashe plus si un plugin n'a pas d'alias
                    const aliasOwner = Object.entries(plugins).find(([, plugin]) =>
                        plugin?.alias?.some(
                            (alias) => String(alias).toLowerCase() === requested
                        )
                    );
                    if (aliasOwner) command = aliasOwner[0];
                }

                const plugin = plugins[command];
                if (!plugin || typeof plugin.execute !== "function") continue;

                try {
                    const authorization = await authorizeCommand(sock, msg, stateInfo, plugin, currentConfig);
                    if (!authorization.allowed) {
                        const denyText = authorization.permission === "session-owner"
                            ? "❌ Cette commande est réservée au numéro connecté à cette session."
                            : authorization.permission === "admin"
                                ? "❌ Cette commande exige que le compte qui envoie la commande et le compte du bot soient administrateurs du groupe."
                                : "❌ Vous n'êtes pas autorisé à utiliser cette commande.";
                        await sock.sendMessage(
                            msg.key.remoteJid,
                            { text: denyText },
                            { quoted: msg }
                        );
                        continue;
                    }

                    msg.command = requested;
                    await plugin.execute(sock, msg, tokens);
                    console.log(`[${sessionId}] Plugin exécuté : ${command}`);
                } catch (error) {
                    console.error(`[${sessionId}] Erreur plugin ${command} :`, error);
                    await sock.sendMessage(
                        msg.key.remoteJid,
                        { text: "❌ Une erreur est survenue pendant l'exécution de cette commande." },
                        { quoted: msg }
                    ).catch(() => {});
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
                if (!stateInfo.pairingRequested && !state.creds.registered) {
                    const phone = normalizePhone(definition.phoneNumber || process.env.PAIRING_NUMBER);
                    if (!phone) {
                        stateInfo.pairingError = "pairingNumber manquant";
                        console.error(`[${sessionId}] Pairing impossible : numéro international manquant.`);
                    } else {
                        if (stateInfo.pairingError === "rate_limit") {
                            // skip silencieux
                        } else {
                        stateInfo.pairingRequested = true;
                        try {
                            const code = await sock.requestPairingCode(phone);
                            stateInfo.pairingCode = code;
                            stateInfo.pairingError = null;
                            setTimeout(() => {
                                if (stateInfo.pairingCode === code) stateInfo.pairingCode = null;
                            }, 300000);
                            printPairingCode(sessionId, code);
                        } catch (error) {
                            // ✅ Ne PAS reset sur rate-overlimit → sinon boucle infinie
                            const _msg = error.message || "";
                            const _isRateLimit = /rate-overlimit/i.test(_msg);

                            if (_isRateLimit) {
                                console.log(`⏸️ [${sessionId}] rate-overlimit → arrêt des tentatives pairing`);
                                stateInfo.pairingRequested = true; // reste true → pas de retry
                                stateInfo.pairingError = "rate_limit";
                            } else {
                                // Autres erreurs → on retente UNE fois puis on abandonne
                                if (stateInfo.pairingRequested) {
                                    stateInfo.pairingError = _msg;
                                } else {
                                    stateInfo.pairingError = _msg;
                                    stateInfo.pairingRequested = false;
                                }
                            }
                            console.error(`[${sessionId}] Pairing failed :`, error.message);
                        }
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

                // 📢 Résolution de la chaîne officielle
                if (!channelRef.jid) {
                    const _cfg = readConfig();
                    if (_cfg.channelLink) {
                        const _m = _cfg.channelLink.match(/channel\/([A-Za-z0-9_-]+)/);
                        if (_m) {
                            try {
                                const _info = await sock.newsletterMetadata("invite", _m[1]);
                                if (_info?.id) {
                                    channelRef.jid = _info.id;
                                    channelRef.name = _info.name || "Voir la chaîne officielle 📢";
                                    console.log(`📢 Chaîne : ${_info.name} → ${_info.id}`);
                                } else {
                                    console.warn("⚠️ Chaîne introuvable (info vide)");
                                }
                            } catch (err) {
                                console.warn("⚠️ Impossible de résoudre la chaîne :", err.message);
                            }
                        } else {
                            console.warn("⚠️ Lien de chaîne invalide dans config.json");
                        }
                    }
                }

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
                    console.error(`❌ [${sessionId}] Session WhatsApp déconnectée; les credentials Supabase sont conservés.`);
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
        if (process.env.NODE_ENV === "production") throw error;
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
    const normalized = {
        id: safeSessionId(definition.id),
        mode: String(definition.mode || "qr").toLowerCase(),
        phoneNumber: definition.phoneNumber || "",
        owner: definition.owner || process.env.PANEL_USER || "owner"
    };
    if (isSupabaseConfigured()) {
        const current = await listSessions();
        if (current.some((item) => safeSessionId(item.id) === normalized.id)) {
            throw new Error("session_exists");
        }
        await upsertSession(normalized);
    } else {
        if (process.env.NODE_ENV === "production") throw new Error("Supabase indisponible; session non créée.");
        const current = getLocalSessionDefinitions(config);
        if (!current.some((item) => safeSessionId(item.id) === normalized.id)) {
            current.push(normalized);
            writeJsonAtomic(SESSION_REGISTRY, current);
        }
    }
    return createSession(normalized);
}

async function renameSession(sessionId, label) {
    const state = sessionStates.get(sessionId);
    if (!state) throw new Error("session_not_found");

    const cleanLabel = label ? String(label).trim().slice(0, 60) : null;

    state.label = cleanLabel;
    state.settings = { ...state.settings, _label: cleanLabel };

    if (isSupabaseConfigured() && state.persistSettings) {
        try {
            await state.persistSettings({ ...state.settings, _label: cleanLabel });
        } catch (err) {
            console.error(`[${sessionId}] Renommage Supabase :`, err.message);
            throw err;
        }
    }

    console.log(`✏️ [${sessionId}] Renommée : ${cleanLabel || sessionId}`);
}

async function deleteSession(sessionId) {
    const state = sessionStates.get(sessionId);
    if (!state) throw new Error("session_not_found");

    if (state.reconnectTimer) {
        clearTimeout(state.reconnectTimer);
        state.reconnectTimer = null;
    }
    try { state.socket?.ws?.close(); } catch {}
    state.socket = null;
    sessionStates.delete(sessionId);

    if (isSupabaseConfigured()) {
        try {
            await deleteSessionRemote(sessionId);
            console.log(`[${sessionId}] Session supprimée de Supabase`);
        } catch (err) {
            console.error(`[${sessionId}] Suppression Supabase :`, err.message);
        }
    } else {
        try {
            const current = getLocalSessionDefinitions(readConfig(), true);
            const filtered = current.filter((item) => safeSessionId(item.id) !== sessionId);
            if (filtered.length !== current.length) {
                writeJsonAtomic(SESSION_REGISTRY, filtered);
                console.log(`[${sessionId}] Session supprimée localement`);
            }
        } catch (err) {
            console.error(`[${sessionId}] Suppression locale :`, err.message);
        }
    }

    console.log(`🗑️ [${sessionId}] Session supprimée`);
}

async function renameSession(sessionId, label) {
    const state = sessionStates.get(sessionId);
    if (!state) throw new Error("session_not_found");

    const cleanLabel = label ? String(label).trim().slice(0, 60) : null;
    state.label = cleanLabel;
    state.settings = { ...state.settings, _label: cleanLabel };

    try {
        if (state.persistSettings) {
            await state.persistSettings(state.settings);
        } else {
            writeJsonAtomic(state.settingsPath, state.settings);
        }
    } catch (err) {
        console.error(`[${sessionId}] Renommage :`, err.message);
        throw err;
    }

    console.log(`✏️ [${sessionId}] Renommée : ${cleanLabel || sessionId}`);
}

// 🧹 Auto-cleanup : supprime les sessions "pair-*" orphelines (sans creds valides)
async function cleanupOrphanPairSessions(definitions) {
    if (!isSupabaseConfigured()) return definitions;
    const cleaned = [];
    for (const def of definitions) {
        if (!def.id.startsWith("pair-")) {
            cleaned.push(def);
            continue;
        }
        // Vérifie si la session a des creds "creds" enregistrés
        try {
            const { storageRequest } = require("./utils/supabase-storage");
            const rows = await storageRequest("auth_get", {
                sessionId: def.id,
                recordType: "creds",
                recordIds: ["creds"]
            });
            const hasCreds = Array.isArray(rows) && rows.length > 0;
            if (!hasCreds) {
                console.log(`🧹 [${def.id}] Session pair orpheline (pas de creds) → suppression`);
                try {
                    if (typeof deleteSessionRemote === "function") {
                        await deleteSessionRemote(def.id);
                    }
                } catch (err) {
                    console.warn(`[${def.id}] Suppression Supabase :`, err.message);
                }
                continue;
            }
        } catch (err) {
            console.warn(`[${def.id}] Vérif creds :`, err.message);
        }
        cleaned.push(def);
    }
    return cleaned;
}

async function startBot() {
    baileys = await import("@whiskeysockets/baileys");
    loadPlugins();
    const config = readConfig();
    if (process.env.NODE_ENV === "production" && !isSupabaseConfigured()) {
        throw new Error("Supabase est obligatoire en production; vérifiez DARKMINI_STORAGE_SECRET et DARKMINI_STORAGE_URL.");
    }
    if (!isSupabaseConfigured()) fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
    let definitions = await getSessionDefinitions(config);
    definitions = await cleanupOrphanPairSessions(definitions);
    if (!isSupabaseConfigured()) writeJsonAtomic(SESSION_REGISTRY, definitions);
    console.log(`🚀 DARK-MINI-MD : ${definitions.length} session(s) configurée(s).`);
    // Démarrage séquentiel : évite de saturer Supabase au démarrage
    for (const definition of definitions) {
        try {
            await createSession(definition);
        } catch (err) {
            console.error(`Erreur démarrage session ${definition?.id} :`, err.message);
        }
        // Petit délai pour laisser Supabase respirer entre 2 sessions
        await new Promise((r) => setTimeout(r, 800));
    }
    adminServer = await startAdminServer(sessionStates, {
        port: Number(process.env.PORT || config.adminPort || 3000),
        usersPath: path.join(DATA_DIR, "users.json"),
        userStore: isSupabaseConfigured() ? { list: listPanelUsers, upsert: upsertPanelUser } : null,
        createSession: (definition) => addSession(definition, config),
    });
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
        try {
            state.socket?.ws?.close();
        } catch (error) {
            console.error(`[${state.id}] Fermeture socket :`, error.message);
        }
    }
    if (adminServer) await new Promise((resolve) => adminServer.close(() => resolve()));
    await flushStorageWrites();
    process.exit(0);
}

// 🆕 Fonctions de pairing exposées (pour .pair)
global.createSessionFromPair = async function({ id, phoneNumber, mode }) {
    const config = readConfig();
    const normalized = {
        id: safeSessionId(id),
        mode: String(mode || "qr").toLowerCase(),
        phoneNumber: phoneNumber,
        owner: process.env.PANEL_USER || "owner"
    };
    return await addSession(normalized, config);
};

global.deleteSessionFromPair = async function(sessionId) {
    try {
        if (isSupabaseConfigured() && typeof deleteSessionRemote === "function") {
            await deleteSessionRemote(sessionId).catch(() => {});
        }
    } catch (err) {
        console.warn("[deleteSessionFromPair]", err.message);
    }
};

process.on("unhandledRejection", (error) => console.error("Unhandled rejection :", error));
process.on("uncaughtException", (error) => console.error("Uncaught exception :", error));
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

startBot().catch((error) => {
    console.error("Erreur démarrage bot :", error);
    process.exitCode = 1;
});

global.sessionStates = sessionStates;
