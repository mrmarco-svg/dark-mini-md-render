const { readConfig } = require("../utils/helpers");
const REACTIONS = ["👀", "✨", "🔥", "💗", "🥰", "🧠", "⚡"];

module.exports = async function reactStatus(sock, update) {
    const config = readConfig();
    if (!config.reactstatus || !update?.messages?.length) return;
    for (const msg of update.messages) {
        try {
            if (msg?.key?.remoteJid !== "status@broadcast" || !msg.message) continue;
            const target = msg.key.participant || msg.key.remoteJid;
            if (!target) continue;
            const timestamp = Number(msg.messageTimestamp || 0) * 1000;
            if (timestamp && Date.now() - timestamp > 60_000) continue;
            const reaction = REACTIONS[Math.floor(Math.random() * REACTIONS.length)];
            await sock.sendMessage(target, { react: { text: reaction, key: msg.key } });
            console.log(`Réaction envoyée au status récent de ${target}: ${reaction}`);
        } catch (error) {
            console.error("Erreur réaction statut :", error.message);
        }
    }
};
