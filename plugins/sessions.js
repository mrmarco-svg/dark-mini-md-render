const config = require("../config.json");
const { getSenderJid } = require("../utils/helpers");

module.exports = {
  name: "sessions",
  alias: ["session", "devices"],
  category: "owner",
  async execute(sock, msg) {
    const sender = getSenderJid(msg).split("@")[0].replace(/\D/g, "");
    const owners = (config.owner || []).map((number) => String(number).replace(/\D/g, ""));
    if (!owners.some((owner) => sender === owner || sender.endsWith(owner))) {
      return sock.sendMessage(msg.key.remoteJid, { text: "❌ Cette commande est réservée au propriétaire." }, { quoted: msg });
    }
    const states = global.sessionStates || new Map();
    const lines = [...states.values()].map((state) => {
      const status = state.socket ? "🟢 CONNECTÉ" : state.starting ? "🟡 DÉMARRAGE" : "🔴 HORS LIGNE";
      return `> ┃➪ ${state.id} · ${status} · ${String(state.mode || "qr").toUpperCase()}`;
    });
    await sock.sendMessage(msg.key.remoteJid, {
      text: `> ╭━━〔🇭🇹 𝐒𝐄𝐒𝐒𝐈𝐎𝐍𝐒 𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃〕━━⬣\n${lines.join("\n") || "> ┃➪ Aucune session chargée"}\n> ╰━━━━━━━━━━━━━━━━━━━━━⬣\n> 🔐 Les QR et codes de pairing ne sont jamais affichés ici.`
    }, { quoted: msg });
  }
};
