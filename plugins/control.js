const { readConfig, persistConfig, isGlobalOwner } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
  name: "control",
  alias: ["welcome", "autostatus"],
  async execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    if (!isGlobalOwner(msg, config)) return sock.sendMessage(jid, { text: error("Seul le propriétaire global peut modifier cette configuration.") }, { quoted: msg });
    const body = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").toLowerCase();
    if (body.includes("welcome")) {
      config.welcome = !config.welcome;
      persistConfig(config);
      return sock.sendMessage(jid, { text: panel("CONFIGURATION", [`Welcome : ${config.welcome ? "ON" : "OFF"}`]) }, { quoted: msg });
    }
    if (body.includes("autostatus")) {
      config.reactstatus = !config.reactstatus;
      persistConfig(config);
      return sock.sendMessage(jid, { text: panel("RÉACTIONS STATUT", [`Auto-status : ${config.reactstatus ? "ON" : "OFF"}`, config.reactstatus ? "Le bot réagira aux statuts récents." : "Les réactions automatiques sont désactivées."]) }, { quoted: msg });
    }
    return sock.sendMessage(jid, { text: panel("CONFIGURATION", ["Utilisation : .welcome ou .autostatus"]) }, { quoted: msg });
  }
};
