const { Sticker, StickerTypes } = require("wa-sticker-formatter");
let downloadContentFromMessage;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => { downloadContentFromMessage = mod.downloadContentFromMessage; });

async function execute(sock, msg, args) {
    await baileysReady;
    const jid = msg.key.remoteJid;

    const quoted =
        msg.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
        msg.message;

    const img =
        quoted?.imageMessage ||
        quoted?.viewOnceMessageV2?.message?.imageMessage ||
        quoted?.viewOnceMessage?.message?.imageMessage;

    const vid =
        quoted?.videoMessage ||
        quoted?.viewOnceMessageV2?.message?.videoMessage ||
        quoted?.viewOnceMessage?.message?.videoMessage;

    if (!img && !vid) {
        return await sock.sendMessage(
            jid,
            { text: "❌ *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃* : Réponds à une photo ou vidéo !" },
            { quoted: msg }
        );
    }

    try {
        const type = img ? "image" : "video";
        const media = img || vid;

        const stream = await downloadContentFromMessage(media, type);

        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const authorName = msg.pushName || "Dark-User";

        const sticker = new Sticker(buffer, {
            pack: "Dark-Mini-MD 🇭🇹",
            author: authorName,
            type: StickerTypes.FULL,
            quality: 50
        });

        const stickerBuffer = await sticker.toBuffer();

        await sock.sendMessage(
            jid,
            { sticker: stickerBuffer },
            { quoted: msg }
        );

    } catch (e) {
        console.error("ERREUR STICKER :", e);

        await sock.sendMessage(
            jid,
            {
                text: "❌ *Erreur* : Impossible de créer le sticker."
            },
            { quoted: msg }
        );
    }
}

module.exports = {
    name: "sticker",
    alias: ["s", "stickers", "stiker"],
    execute
};
