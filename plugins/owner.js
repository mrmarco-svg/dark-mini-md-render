const { readConfig } = require("../utils/helpers");
const { loadImage } = require("../utils/image");
const { error } = require("../utils/ui");

module.exports = {
    name: "owner",
    alias: ["proprietaire", "marco", "createur"],
    category: "main",
    permission: "public",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const config = readConfig();
        const imageSource = config.logoconnect || config.logo || null;

        // ✅ Charge l'image en Buffer (depuis assets/connect.png)
        let thumbnail = null;
        try {
            if (imageSource) {
                thumbnail = await loadImage(imageSource, {
                    resize: 300,
                    jpegQuality: 75
                });
                console.log(`✅ owner : image chargée (${Math.round(thumbnail.length / 1024)} Ko)`);
            }
        } catch (err) {
            console.warn("⚠️ owner : image indisponible :", err.message);
        }

        try {
            const vcard = "BEGIN:VCARD\n"
                + "VERSION:3.0\n"
                + "FN:Mr Marco\n"
                + "ORG:Dark-Mini-MD Owner;\n"
                + "TEL;type=CELL;type=VOICE;waid=50958243482:+509 58 24 3482\n"
                + "END:VCARD";

            await sock.sendMessage(
                jid,
                {
                    contacts: {
                        displayName: "Mr Marco",
                        contacts: [{ vcard }]
                    },
                    contextInfo: {
                        externalAdReply: {
                            title: "DARK-MINI-MD : OWNER INFO",
                            body: "Contactez le créateur Mr Marco ⚡",
                            thumbnail: thumbnail || undefined,          // ✅ Buffer
                            mediaType: 1,
                            renderLargerThumbnail: Boolean(thumbnail),  // ✅ désactivé si pas d'image
                            sourceUrl: "https://whatsapp.com"
                        }
                    }
                },
                { quoted: msg }
            );
        } catch (e) {
            console.error("Erreur Owner Plugin :", e);
            await sock.sendMessage(
                jid,
                { text: error("Impossible d’afficher le contact du propriétaire.") },
                { quoted: msg }
            );
        }
    }
};
