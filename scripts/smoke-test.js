const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { readConfig, extractText, isGlobalOwner, isSessionOwner, canUseSession } = require("../utils/helpers");

(async () => {
  const config = readConfig();
  assert(Array.isArray(config.prefixes) && config.prefixes.length > 0, "prefixes manquants");
  assert(extractText({ message: { conversation: "!ping" } }) === "!ping", "extractText invalide");
  const globalOwner = { key: { remoteJid: `${config.owner[0]}@s.whatsapp.net`, fromMe: false }, message: { conversation: "!sessions" } };
  const session = { whatsappJids: ["1234567890@s.whatsapp.net", "555555555555@lid"] };
  assert(isGlobalOwner(globalOwner, config), "owner global non reconnu");
  assert(isSessionOwner({ key: { remoteJid: "1234567890@s.whatsapp.net", fromMe: false } }, session), "owner de session non reconnu");
  assert(isSessionOwner({ key: { remoteJid: "555555555555@lid", fromMe: false } }, session), "owner LID non reconnu");
  assert(!canUseSession({ key: { remoteJid: "9999999999@s.whatsapp.net", fromMe: false } }, session, config), "usurpation de session acceptée");
  assert(isSessionOwner({ key: { remoteJid: "someone@s.whatsapp.net", fromMe: true } }, session), "message fromMe refusé");
  const pluginsDir = path.join(__dirname, "..", "plugins");
  for (const file of fs.readdirSync(pluginsDir).filter((name) => name.endsWith(".js"))) {
    const plugin = require(path.join(pluginsDir, file));
    assert(plugin && typeof plugin.execute === "function", `${file} ne fournit pas execute()`);
  }
  const social = require(path.join(pluginsDir, "socialdownload.js"));
  for (const alias of ["tt", "tiktok", "fb", "facebook", "ig", "instagram"]) {
    assert(social.alias.includes(alias), `alias social manquant: ${alias}`);
  }
  const baileys = await import("@whiskeysockets/baileys");
  assert(typeof baileys.default === "function", "Baileys v7 non chargeable");
  console.log("Smoke test OK : configuration, plugins et Baileys v7 chargés.");
})().catch((error) => { console.error(error); process.exit(1); });
