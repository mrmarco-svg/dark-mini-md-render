const { readConfig, canUseSession } = require("../utils/helpers");

module.exports = {
  name: "sessions",
  alias: ["session", "devices"],
  category: "owner",
  async execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    const current = global.sessionStates?.get(sock.sessionId);
    const states = [...(global.sessionStates || new Map()).values()]
      .filter((state) => canUseSession(msg, state, config));

    if (!current || !canUseSession(msg, current, config)) {
      return sock.sendMessage(jid, { text: "❌ Cette commande est réservée au propriétaire de cette session ou au propriétaire global." }, { quoted: msg });
    }

    const lines = states.map((state) => {
      const status = state.socket ? "● CONNECTÉ" : state.starting ? "○ DÉMARRAGE" : "× HORS LIGNE";
      return `│ ${state.id} · ${status} · ${String(state.mode || "qr").toUpperCase()}`;
    });
    await sock.sendMessage(jid, {
      text: `╭─〔 SESSIONS AUTORISÉES 〕
${lines.join("\n") || "│ Aucune session chargée"}
╰────────────────────
🔐 Les QR et codes de pairing ne sont jamais affichés ici.`
    }, { quoted: msg });
  }
};
