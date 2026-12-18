const { isSessionOwner } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
  name: "sessions",
  alias: ["session", "devices"],
  category: "owner",
  permission: "session-owner",
  async execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const current = global.sessionStates?.get(sock.sessionId);
    if (!current || !isSessionOwner(msg, current)) {
      return sock.sendMessage(jid, { text: error("Commande réservée au numéro connecté à cette session.") }, { quoted: msg });
    }
    const status = current.socket ? "CONNECTÉ" : current.starting ? "DÉMARRAGE" : "HORS LIGNE";
    const lines = [
      `Session : ${current.id}`,
      `Statut : ${status}`,
      `Connexion : ${String(current.mode || "qr").toUpperCase()}`,
      "",
      "Cette commande affiche uniquement ta session."
    ];
    await sock.sendMessage(jid, { text: panel("MA SESSION", lines) }, { quoted: msg });
  }
};
