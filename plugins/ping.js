const config = require("../config.json");

module.exports = {
    name: "ping",
    alias: ["speed"],
    category: "main",
    desc: "Vérifie la vitesse du bot avec effet profil IA",
    async execute(conn, mek, args) {
        const from = mek.key.remoteJid;

        // Fake status pour effet profil
        const fakeStatus = {
            key: {
                fromMe: false,
                participant: "0@s.whatsapp.net",
                remoteJid: "status@broadcast"
            },
            message: {
                conversation: "powered by Mr Marco \n contact me :50941131299"
            }
        };

        try {
            const startTime = Date.now();

            // Envoi du message unique avec logo + texte stylé
            await conn.sendMessage(from, {
                image: { url: config.logo },
                caption: `> *ᴘɪɴɢɪɴɢ...*`,
            }, { quoted: fakeStatus });

            const ping = Date.now() - startTime;

            await conn.sendMessage(from, {
                text: `> *𝐌𝐚𝐫𝐜𝐨 𝐗𝐌𝐃 𝐒ᴘᴇᴇᴅ : ${ping}ms 🍷*`
            }, { quoted: fakeStatus });

        } catch (e) {
            console.error(e);
            await conn.sendMessage(from, { text: "❌ Erreur de ping." });
        }
    }
};
