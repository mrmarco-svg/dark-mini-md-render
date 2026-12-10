const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { readConfig, extractText } = require("../utils/helpers");

(async () => {
  const config = readConfig();
  assert(Array.isArray(config.prefixes) && config.prefixes.length > 0, "prefixes manquants");
  assert(extractText({ message: { conversation: "!ping" } }) === "!ping", "extractText invalide");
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
