const { readConfig, persistConfig, isGlobalOwner } = require("../utils/helpers");

module.exports = {
  name: "control",
  alias: ["welcome", "autostatus"],
  async execute(sock, msg) {
    const config = readConfig();
    if (!isGlobalOwner(msg, config)) {
      return sock.sendMessage(msg.key.remoteJid, { text: "❌ Seul le propriétaire global peut modifier cette configuration." }, { quoted: msg });
    }

    const body = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").toLowerCase();
    if (body.includes("welcome")) {
      config.welcome = !config.welcome;
      persistConfig(config);
      return sock.sendMessage(msg.key.remoteJid, { text: `🎯 *Welcome* est désormais : ${config.welcome ? "ON ✅" : "OFF ❌"}` });
    }
    if (body.includes("autostatus")) {
      config.reactstatus = !config.reactstatus;
      persistConfig(config);
      return sock.sendMessage(msg.key.remoteJid, { text: `👀 *Auto-Status* est désormais : ${config.reactstatus ? "ON ✅" : "OFF ❌"}` });
    }
  }
};
