const config = require("../config.json");
const { readConfig } = require("../utils/helpers");
const { panel } = require("../utils/ui");
module.exports = (sock) => {
    sock.ev.on("group-participants.update", async (update) => {
        // --- FILTRE ON/OFF ---
        const currentConfig = readConfig();
        if (!currentConfig.welcome) return;

        const { id, participants, action } = update;
        try {
            for (let participant of participants) {
                const user = typeof participant === "string" ? participant : participant.id || participant;

                if (action === "add") {
                    await sock.sendMessage(id, {
                        image: { url: config.logowelcome },
                        caption: panel("BIENVENUE", [`✨ @${user.split("@")[0]}`, "DARK-MINI-MD te souhaite la bienvenue.", "Amuse-toi bien dans le groupe."], "© Mr Marco"),
                        mentions: [user]
                    });
                }

                if (action === "remove") {
                    await sock.sendMessage(id, {
                        image: { url: config.logogoodbye },
                        caption: panel("DÉPART", [`× @${user.split("@")[0]}`, "Un membre a quitté le groupe."], "© Mr Marco"),
                        mentions: [user]
                    });
                }
            }
        } catch (err) {
            console.log("Erreur welcome/goodbye :", err);
        }
    });
};
