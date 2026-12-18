const REACTIONS = ["👀", "✨", "🔥", "💗", "🥰", "🧠", "⚡"];
const MAX_AGE_MS = 60_000;

// Convertit un participant @lid en @s.whatsapp.net si possible
async function resolveParticipant(sock, participant) {
    if (!participant || !participant.endsWith("@lid")) return participant;

    try {
        const lidMapping = sock.signalRepository?.lidMapping;
        if (lidMapping?.getPNForLID) {
            const pn = await lidMapping.getPNForLID(participant);
            if (pn) return pn;
        }
    } catch (err) {
        console.warn("⚠️ reactstatus : conversion LID→PN échouée :", err.message);
    }

    return participant;
}

module.exports = async function reactStatus(sock, update, state) {
    if (state?.reactstatus === false) return;
    if (!update?.messages?.length) return;

    for (const msg of update.messages) {
        try {
            if (msg?.key?.remoteJid !== "status@broadcast" || !msg.message) continue;

            const timestamp = Number(msg.messageTimestamp || 0) * 1000;
            if (timestamp && Date.now() - timestamp > MAX_AGE_MS) continue;

            // 1) Marque le statut comme lu
            try {
                await sock.readMessages([msg.key]);
            } catch (readErr) {
                console.warn("⚠️ reactstatus readMessages :", readErr.message);
            }

            // 2) Résout le participant (LID → PN) pour la clé
            const participant = await resolveParticipant(sock, msg.key.participant);

            const reactionKey = {
                remoteJid: "status@broadcast",
                fromMe: false,
                id: msg.key.id,
                participant
            };

            const reaction = REACTIONS[Math.floor(Math.random() * REACTIONS.length)];

            // ✅ statusJidList est OBLIGATOIRE pour que WhatsApp accepte la réaction
            await sock.sendMessage(
                "status@broadcast",
                {
                    react: {
                        text: reaction,
                        key: reactionKey
                    }
                },
                {
                    statusJidList: [participant]
                }
            );

            console.log(
                `✅ Réaction ${reaction} envoyée au status de ${participant}` +
                (participant !== msg.key.participant ? ` (converti depuis ${msg.key.participant})` : "")
            );
        } catch (error) {
            console.error("❌ Erreur réaction statut :", error.message);
        }
    }
};
