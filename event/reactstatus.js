const { readConfig } = require("../utils/helpers");

module.exports = async function reactStatus(sock, update) {
    try {
        // --- NOUVEL AJOUT : VÉRIFICATION DU BOUTON ---
        const config = readConfig();
        if (!config.reactstatus) return; // Si c'est OFF, on s'arrête ici
        // ----------------------------------------------

        if (!update.messages?.length) return;

        for (const msg of update.messages) {

        // Vérifie qu'il s'agit d'un vrai status (story) envoyé maintenant
        if (msg.key.remoteJid === "status@broadcast") {
            const statusTimestamp = msg.messageTimestamp * 1000; // ms
            const now = Date.now();

            // TA LOGIQUE : Ignore les statuts vieux de plus de 5 secondes
            if (now - statusTimestamp > 5000) return;

            // TA LOGIQUE : Liste d’emojis pour réagir au status
            const reactions = ["👀", "✨", "🔥", "💗", "🥰", "🧠", "⚡"];
            const reaction = reactions[Math.floor(Math.random() * reactions.length)];

            // TA LOGIQUE : Envoi de la réaction au participant
            await sock.sendMessage(msg.key.participant, {
                react: { text: reaction, key: msg.key }
            });

            console.log(`Réaction envoyée au status récent de ${msg.key.participant}: ${reaction}`);
        }
        }
    } catch (err) {
        console.error("Erreur reactStatus:", err);
    }
};
