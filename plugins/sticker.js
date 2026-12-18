const { Sticker, StickerTypes } = require("wa-sticker-formatter");
const { error } = require("../utils/ui");
const { getQuotedMessage } = require("../utils/helpers");

let downloadContentFromMessage;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => {
    downloadContentFromMessage = mod.downloadContentFromMessage;
});

module.exports = {
    name: "sticker",
    alias: ["s", "stickers", "stiker"],
    category: "tools",
    permission: "public",
    desc: "Crée un sticker depuis une image ou vidéo",

    async execute(sock, msg) {
        await baileysReady;

        const jid = msg.key.remoteJid;

        // ✅ getQuotedMessage unwrappe déjà : une réponse à un viewOnce
        // renvoie directement { imageMessage / videoMessage }
        const quoted = getQuotedMessage(msg) || msg.message;

        // Récupère le média (image ou vidéo) — priorité au quoted
        const img = quoted?.imageMessage;
        const vid = quoted?.videoMessage;

        if (!img && !vid) {
            return sock.sendMessage(
                jid,
                {
                    text: error(
                        "Réponds à une photo ou une vidéo.\n\n" +
                        "• Sur une photo → sticker image\n" +
                        "• Sur une vidéo → sticker animé"
                    )
                },
                { quoted: msg }
            );
        }

        const type = img ? "image" : "video";

        try {
            const stream = await downloadContentFromMessage(img || vid, type);

            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }

            const sticker = new Sticker(buffer, {
                pack: "Dark-Mini-MD",
                author: msg.pushName || "Dark-User",
                type: StickerTypes.FULL,
                quality: 50
            });

            await sock.sendMessage(
                jid,
                { sticker: await sticker.toBuffer() },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur sticker :", errorObject);
            await sock.sendMessage(
                jid,
                { text: error("Impossible de créer le sticker.") },
                { quoted: msg }
            );
        }
    }
};
