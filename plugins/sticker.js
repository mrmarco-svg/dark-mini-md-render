const { Sticker, StickerTypes } = require("wa-sticker-formatter");
const { error } = require("../utils/ui");
const { getQuotedMessage } = require("../utils/helpers");
let downloadContentFromMessage;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => { downloadContentFromMessage = mod.downloadContentFromMessage; });

async function execute(sock, msg) {
    await baileysReady;
    const jid = msg.key.remoteJid;
    const quoted = getQuotedMessage(msg) || msg.message;
    const img = quoted?.imageMessage || quoted?.viewOnceMessageV2?.message?.imageMessage || quoted?.viewOnceMessage?.message?.imageMessage;
    const vid = quoted?.videoMessage || quoted?.viewOnceMessageV2?.message?.videoMessage || quoted?.viewOnceMessage?.message?.videoMessage;
    if (!img && !vid) return sock.sendMessage(jid, { text: error("Réponds à une photo ou une vidéo.") }, { quoted: msg });
    try {
        const type = img ? "image" : "video";
        const stream = await downloadContentFromMessage(img || vid, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
        const sticker = new Sticker(buffer, { pack: "Dark-Mini-MD", author: msg.pushName || "Dark-User", type: StickerTypes.FULL, quality: 50 });
        await sock.sendMessage(jid, { sticker: await sticker.toBuffer() }, { quoted: msg });
    } catch (errorObject) {
        console.error("Erreur sticker :", errorObject);
        await sock.sendMessage(jid, { text: error("Impossible de créer le sticker.") }, { quoted: msg });
    }
}

module.exports = { name: "sticker", alias: ["s", "stickers", "stiker"], execute };
