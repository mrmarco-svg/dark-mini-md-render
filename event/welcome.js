const config = require("../config.json");
const { panel } = require("../utils/ui");

// Normalise un participant en JID string utilisable
function normalizeParticipant(participant) {
    if (typeof participant === "string") return participant;
    if (participant && typeof participant === "object") {
        return participant.id || participant.jid || participant.phoneNumber || null;
    }
    return null;
}

// Normalise l'action selon les différentes versions de Baileys
function normalizeAction(action) {
    const a = String(action || "").toLowerCase();
    if (a === "add" || a === "join") return "add";
    if (a === "remove" || a === "leave") return "remove";
    return null;
}

module.exports = (sock, state) => {
    sock.ev.on("group-participants.update", async (update) => {
        if (state?.welcome === false) return;

        const { id, participants, action } = update || {};
        const normalized = normalizeAction(action);
        if (!id || !normalized) return;

        for (const raw of participants || []) {
            const user = normalizeParticipant(raw);
            if (!user) continue;

            const tag = user.split("@")[0];
            try {
                if (normalized === "add") {
                    if (!config.logowelcome) {
                        console.warn("⚠️ config.logowelcome manquant");
                        continue;
                    }
                    await sock.sendMessage(id, {
                        image: { url: config.logowelcome },
                        caption: panel(
                            "BIENVENUE",
                            [
                                `✨ @${tag}`,
                                "DARK-MINI-MD te souhaite la bienvenue.",
                                "Amuse-toi bien dans le groupe."
                            ],
                            "© Mr Marco"
                        ),
                        mentions: [user]
                    });
                    console.log(`✅ Welcome envoyé à ${tag}`);
                }

                if (normalized === "remove") {
                    if (!config.logogoodbye) {
                        console.warn("⚠️ config.logogoodbye manquant");
                        continue;
                    }
                    await sock.sendMessage(id, {
                        image: { url: config.logogoodbye },
                        caption: panel(
                            "DÉPART",
                            [`× @${tag}`, "Un membre a quitté le groupe."],
                            "© Mr Marco"
                        ),
                        mentions: [user]
                    });
                    console.log(`✅ Goodbye envoyé pour ${tag}`);
                }
            } catch (err) {
                console.error(`❌ Erreur welcome/goodbye pour ${tag} :`, err.message);
            }
        }
    });
};
