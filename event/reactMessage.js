const config = require("../config.json");

module.exports = (sock) => {
  sock.ev.on("messages.upsert", async ({ messages }) => {
    try {
      for (const msg of messages || []) {
      if (!msg || !msg.message || msg.key.fromMe) continue;
      if (msg.key.fromMe) return; // éviter les boucles de réaction

      const texte =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        msg.message.videoMessage?.caption;

      if (!texte) return;

      const usedPrefix = config.prefixes.find(p => texte.startsWith(p));
      if (!usedPrefix) return;

      const reactions = ["🇭🇹", "⚡", "💯", "❤️"];
      const reaction = reactions[Math.floor(Math.random() * reactions.length)];

      await sock.sendMessage(msg.key.remoteJid, {
        react: { text: reaction, key: msg.key }
      });

      console.log(`Réaction envoyée pour message : ${texte}`);
      }
    } catch (err) {
      console.error("Erreur reactMessage:", err);
    }
  });
};
