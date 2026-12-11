let downloadContentFromMessage;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => { downloadContentFromMessage = mod.downloadContentFromMessage; });
const { error, progress } = require("../utils/ui");

async function execute(sock, msg, args) {
    await baileysReady;
    const jid = msg.key.remoteJid;

    const quoted =
        msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    if (!quoted) {
        return await sock.sendMessage(
            jid,
            { text: error("Réponds à un message Vue Unique.") },
            { quoted: msg }
        );
    }

    const viewOnce =
        quoted?.viewOnceMessageV2 ||
        quoted?.viewOnceMessageV2Extension ||
        quoted?.viewOnceMessage;

    if (!viewOnce || !viewOnce.message) {
        return await sock.sendMessage(
            jid,
            { text: error("Réponds à une photo, vidéo ou audio en Vue Unique.") },
            { quoted: msg }
        );
    }

    try {
        const type = Object.keys(viewOnce.message)[0];
        const media = viewOnce.message[type];
        if (!["imageMessage", "videoMessage", "audioMessage"].includes(type) || !media) {
            return await sock.sendMessage(jid, { text: error("Ce type de message Vue Unique n’est pas pris en charge.") }, { quoted: msg });
        }

        await sock.sendMessage(jid, { text: progress("Récupération du média Vue Unique…") }, { quoted: msg });

        const stream = await downloadContentFromMessage(
            media,
            type.replace("Message", "")
        );

        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const originalCaption = media.caption || "";
        const finalCaption = `${originalCaption}\n\nPowered by ©Mr Marco`;

        if (type === "imageMessage") {
            await sock.sendMessage(
                jid,
                { image: buffer, caption: finalCaption },
                { quoted: msg }
            );
        }

        else if (type === "videoMessage") {
            await sock.sendMessage(
                jid,
                { video: buffer, caption: finalCaption },
                { quoted: msg }
            );
        }

        else if (type === "audioMessage") {
            await sock.sendMessage(
                jid,
                { audio: buffer, mimetype: "audio/mp4", ptt: true },
                { quoted: msg }
            );
        }

    } catch (e) {
        console.error("Erreur ViewOnce :", e);

        await sock.sendMessage(
            jid,
            { text: "❌ Erreur lors de la récupération du média." },
            { quoted: msg }
        );
    }
}

module.exports = {
    name: "viewonce",
    alias: ["vv", "v"],
    execute
};
