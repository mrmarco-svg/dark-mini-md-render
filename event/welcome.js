const config = require("../config.json");
const { readConfig } = require("../utils/helpers");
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
                        caption: `> ╭━━━━━━━━━━━━━━━━━━━━━⬣\n> ┃➥ 🇭🇹✨ 𝐁𝐢𝐞𝐧𝐯𝐞𝐧𝐮𝐞 @${user.split("@")[0]} 🇭🇹\n> ┣━━━━━━━━━━━━━━━━━━━━━⬣\n> ┃➥ 𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 𝐯𝐨𝐮𝐬 𝐬𝐨𝐮𝐡𝐚𝐢𝐭𝐞 𝐥𝐚 𝐛𝐢𝐞𝐧𝐯𝐞𝐧𝐮𝐞 👹⚡\n> ┃➥ 𝐟𝐚𝐢𝐬 𝐭𝐨𝐢 𝐩𝐥𝐞𝐢𝐧 𝐝'𝐚𝐦𝐢(𝐞)𝐬 😉\n> ╰━━━━━━━━━━━━━━━━━━━━━⬣\n> Powered by ©Mr Marco`,
                        mentions: [user]
                    });
                }

                if (action === "remove") {
                    await sock.sendMessage(id, {
                        image: { url: config.logogoodbye },
                        caption: `> ╭━━━━━━━━━━━━━━━━━━━━━⬣\n> ┃➥ 🇭🇹❌ 𝐀𝐮 𝐫𝐞𝐯𝐨𝐢𝐫 @${user.split("@")[0]} 🇭🇹\n> ┣━━━━━━━━━━━━━━━━━━━━━⬣\n> ┃➥ 𝐔𝐧 𝐦𝐞𝐦𝐛𝐫𝐞 𝐚 𝐪𝐮𝐢𝐭𝐭𝐞́ 𝐥𝐞 𝐠𝐫𝐨𝐮𝐩𝐞.\n> ┃➥ 𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 𝐫𝐞𝐬𝐭𝐞 𝐬𝐭𝐫𝐨𝐧𝐠 👹⚡\n> ╰━━━━━━━━━━━━━━━━━━━━━⬣\n> Powered by ©Mr Marco`,
                        mentions: [user]
                    });
                }
            }
        } catch (err) {
            console.log("Erreur welcome/goodbye :", err);
        }
    });
};

