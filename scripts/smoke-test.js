const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { readConfig, extractText, getQuotedMessage, getGroupContext, isSessionOwner, canUseSession, getCommandPermission } = require("../utils/helpers");

(async () => {
  const config = readConfig();
  assert(Array.isArray(config.prefixes) && config.prefixes.length > 0, "prefixes manquants");
  assert(extractText({ message: { conversation: "!ping" } }) === "!ping", "extractText invalide");
  const quotedFixture = { imageMessage: { viewOnce: true, mimetype: "image/jpeg" } };
  const wrappedReply = { message: { ephemeralMessage: { message: { extendedTextMessage: { text: ".vv", contextInfo: { quotedMessage: quotedFixture, stanzaId: "quoted-1" } } } } } };
  assert(extractText(wrappedReply) === ".vv", "extractText ne déballe pas les messages encapsulés");
  assert(getQuotedMessage(wrappedReply) === quotedFixture, "message cité non détecté dans une réponse");
  const formerGlobalOwner = { key: { remoteJid: "50958243482@s.whatsapp.net", fromMe: false }, message: { conversation: "!sessions" } };
  const session = { whatsappJids: ["1234567890@s.whatsapp.net", "555555555555@lid"] };
  assert(!canUseSession(formerGlobalOwner, session), "un numéro externe ne doit pas obtenir les droits d'une session");
  assert(isSessionOwner({ key: { remoteJid: "1234567890@s.whatsapp.net", fromMe: false } }, session), "owner de session non reconnu");
  assert(isSessionOwner({ key: { remoteJid: "555555555555@lid", fromMe: false } }, session), "owner LID non reconnu");
  assert(!canUseSession({ key: { remoteJid: "9999999999@s.whatsapp.net", fromMe: false } }, session, config), "usurpation de session acceptée");
  assert(isSessionOwner({ key: { remoteJid: "123@g.us", fromMe: true } }, session), "fromMe doit identifier le compte connecté sur son propre socket");
  assert(isSessionOwner({ key: { remoteJid: "1234567890@s.whatsapp.net", fromMe: true } }, session), "identité de session reconnue");
  const groupSock = {
    user: { id: "999999@lid", lid: "999999@lid", phoneNumber: "50999999999" },
    groupMetadata: async () => ({ participants: [
      { id: "555555@lid", jid: "50955555555@s.whatsapp.net", admin: "admin" },
      { id: "999999@lid", jid: "50999999999@s.whatsapp.net", admin: "admin" }
    ] })
  };
  const groupAdmin = { key: { remoteJid: "123@g.us", participant: "555555@lid", participantAlt: "50955555555@s.whatsapp.net" }, message: { conversation: ".mute" } };
  const groupContext = await getGroupContext(groupSock, groupAdmin);
  assert(groupContext.isSenderAdmin && groupContext.isBotAdmin, "administrateur LID/JID non détecté");
  const ownGroupCommand = { key: { remoteJid: "123@g.us", fromMe: true }, message: { conversation: ".mute" } };
  const ownGroupContext = await getGroupContext(groupSock, ownGroupCommand);
  assert(ownGroupContext.isSenderAdmin && ownGroupContext.isBotAdmin, "numéro de session non reconnu comme admin fromMe");
  const pluginsDir = path.join(__dirname, "..", "plugins");
  for (const file of fs.readdirSync(pluginsDir).filter((name) => name.endsWith(".js"))) {
    const plugin = require(path.join(pluginsDir, file));
    assert(plugin && typeof plugin.execute === "function", `${file} ne fournit pas execute()`);
  }
  const social = require(path.join(pluginsDir, "socialdownload.js"));
  for (const alias of ["ig", "instagram"]) {
    assert(social.alias.includes(alias), `alias social manquant: ${alias}`);
  }
  const aliasOwners = new Map();
  for (const file of fs.readdirSync(pluginsDir).filter((name) => name.endsWith(".js"))) {
    const plugin = require(path.join(pluginsDir, file));
    for (const alias of plugin.alias || []) {
      const previous = aliasOwners.get(alias);
      assert(!previous, `collision alias ${alias}: ${previous} / ${file}`);
      aliasOwners.set(alias, file);
    }
  }
  assert(getCommandPermission(require(path.join(pluginsDir, "control.js"))) === "session-owner", "permission control invalide");
  const control = require(path.join(pluginsDir, "control.js"));
  for (const alias of ["public", "private", "reactstatus"]) {
    assert(control.alias.includes(alias), `alias de contrôle manquant: ${alias}`);
  }
  const controlSource = fs.readFileSync(path.join(pluginsDir, "control.js"), "utf8");
  assert(controlSource.includes("on|off") && controlSource.includes("persistSessionSettings"), "contrôles on/off non persistants par session");
  const menuSource = fs.readFileSync(path.join(pluginsDir, "menu.js"), "utf8");
  for (const command of ["public on", "public off", "private on", "private off", "reactstatus on", "reactstatus off"]) {
    assert(menuSource.includes(command), `commande absente du menu: ${command}`);
  }
  assert(getCommandPermission(require(path.join(pluginsDir, "sessions.js"))) === "session-owner", "permission sessions invalide");
  assert(getCommandPermission(require(path.join(pluginsDir, "ping.js"))) === "public", "permission ping invalide");
  const ui = require(path.join(__dirname, "..", "utils", "ui.js"));
  for (const name of ["panel", "error", "info", "progress", "success"]) {
    assert(typeof ui[name] === "function", `rendu UI manquant: ${name}`);
  }
  const viewonce = require(path.join(pluginsDir, "viewonce.js"));
  assert(viewonce.alias.includes("vv") && viewonce.alias.includes("v") && viewonce.alias.includes("vvp"), "aliases viewonce .vv/.v/.vvp manquants");
  const viewonceSource = fs.readFileSync(path.join(pluginsDir, "viewonce.js"), "utf8");
  assert(viewonceSource.includes("getQuotedMessage"), "viewonce n'utilise pas la détection de réponse robuste");
  assert(viewonceSource.includes('String(msg.command || "").toLowerCase() === "vvp"'), "destination privée .vvp absente");
  const aiSource = fs.readFileSync(path.join(pluginsDir, "ai.js"), "utf8");
  assert(aiSource.includes("OPENAI_API_KEY") && aiSource.includes("XAI_API_KEY") && aiSource.includes("GROQ_API_KEY"), "fallback OpenAI/Grok/Groq absent");
  assert(aiSource.includes("chat/completions"), "API compatible chat/completions absente");
  assert(aiSource.includes("/^gsk_/i.test(configuredKey)"), "protection clé Groq vers xAI absente");
  const indexSource = fs.readFileSync(path.join(__dirname, "..", "index.js"), "utf8");
  assert(indexSource.includes("global.tempPlay?.[playKey]"), "routage play 1/2 absent");
  assert(indexSource.includes('msg.command = "numberplay"'), "commande numberplay non routée");
  assert(indexSource.includes("msg.key.fromMe && !isOwner"), "commandes du propriétaire de session bloquées");
  assert(indexSource.includes("function writeJsonAtomic"), "registre sessions non écrit atomiquement");
  assert(indexSource.includes('process.once("SIGTERM"'), "arrêt SIGTERM absent");
  assert(indexSource.includes('process.once("SIGINT"'), "arrêt SIGINT absent");
  const reactStatusSource = fs.readFileSync(path.join(__dirname, "..", "event", "reactstatus.js"), "utf8");
  assert(reactStatusSource.includes("state?.reactstatus") && reactStatusSource.includes("status@broadcast"), "reactstatus non protégé ou non ciblé par session");
  assert(reactStatusSource.includes("for (const msg of update.messages)"), "reactstatus ne traite pas plusieurs statuts");
  const reactMessageSource = fs.readFileSync(path.join(__dirname, "..", "event", "reactMessage.js"), "utf8");
  assert(!reactMessageSource.includes('text: ""'), "réaction vide encore présente");
  assert(reactMessageSource.includes("msg.key.fromMe && !isOwner"), "réactions des commandes du propriétaire bloquées");
  for (const file of ["numberplay.js", "welcome.js", "connect.js", "boutons.js"]) {
    const source = fs.readFileSync(path.join(__dirname, "..", file.includes(".") && file.startsWith("number") ? "plugins" : "event", file), "utf8");
    assert(source.includes("panel"), `${file} n'utilise pas le rendu UI partagé`);
  }
  const render = fs.readFileSync(path.join(__dirname, "..", "render.yaml"), "utf8");
  assert(render.includes("plan: 0.5c-512mb"), "plan Render persistant absent");
  assert(render.includes("value: /data") && render.includes("mountPath: /data"), "DATA_DIR et disque Render non alignés");
  for (const file of ["tiktok.js", "facebook.js", "youtub.js", "video.js"]) {
    const source = fs.readFileSync(path.join(pluginsDir, file), "utf8");
    assert(source.includes("marco-xmd") || source.includes("socialdownload"), `${file} n'utilise pas MARCO-XMD`);
  }
  const baileys = await import("@whiskeysockets/baileys");
  assert(typeof baileys.default === "function", "Baileys v7 non chargeable");
  console.log("Smoke test OK : configuration, plugins et Baileys v7 chargés.");
})().catch((error) => { console.error(error); process.exit(1); });
