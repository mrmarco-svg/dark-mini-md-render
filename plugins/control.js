const { readConfig, persistConfig, isGlobalOwner } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
  name: "control",
  alias: ["welcome", "autostatus", "reactstatus", "public", "private"],
  async execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    if (!isGlobalOwner(msg, config)) return sock.sendMessage(jid, { text: error("Seul le propriétaire global peut modifier cette configuration.") }, { quoted: msg });
    const body = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").toLowerCase();
    if (body.includes("welcome")) {
      const value = body.match(/\b(on|off)\b/i)?.[1]?.toLowerCase();
      config.welcome = value ? value === "on" : !config.welcome;
      persistConfig(config);
      return sock.sendMessage(jid, { text: panel("CONFIGURATION", [`Welcome : ${config.welcome ? "ON" : "OFF"} `]) }, { quoted: msg });
    }
    if (body.includes("autostatus") || body.includes("reactstatus")) {
      const value = body.match(/\b(on|off)\b/i)?.[1]?.toLowerCase();
      config.reactstatus = value ? value === "on" : !config.reactstatus;
      persistConfig(config);
      return sock.sendMessage(jid, { text: panel("RÉACTIONS STATUT", [`Auto-status : ${config.reactstatus ? "ON" : "OFF"}`, config.reactstatus ? "Le bot réagira aux statuts récents." : "Les réactions automatiques sont désactivées."]) }, { quoted: msg });
    }
    if (body.includes("public") || body.includes("private")) {
      const value = body.match(/\b(on|off)\b/i)?.[1]?.toLowerCase();
      const isPrivateCommand = body.includes("private") && !body.includes("public");
      config.publicmode = isPrivateCommand ? value !== "off" : value === "on" || (value !== "off" && !config.publicmode);
      persistConfig(config);
      return sock.sendMessage(jid, { text: panel("MODE D’ACCÈS", [
        `Public : ${config.publicmode ? "ON" : "OFF"}`,
        config.publicmode ? "Tous les utilisateurs autorisés peuvent utiliser le bot." : "Seuls les propriétaires autorisés peuvent utiliser le bot."
      ]) }, { quoted: msg });
    }
    return sock.sendMessage(jid, { text: panel("CONFIGURATION", [".public on|off", ".private on|off", ".reactstatus on|off", ".welcome on|off"]) }, { quoted: msg });
  }
};
