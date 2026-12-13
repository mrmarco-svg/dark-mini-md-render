let downloadContentFromMessage;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => { downloadContentFromMessage = mod.downloadContentFromMessage; });
const { panel, error, progress } = require("../utils/ui");
const { getQuotedMessage } = require("../utils/helpers");

async function execute(sock, msg, args) {
    await baileysReady;
    const jid = msg.key.remoteJid;
    const privateMode = String(msg.command || "").toLowerCase() === "vvp";
    const destination = privateMode ? (msg.key.participant || msg.key.remoteJid) : jid;
    const destinationOptions = destination === jid ? { quoted: msg } : {};

    const quoted = getQuotedMessage(msg);
    if (!quoted) {
        return await sock.sendMessage(jid, { text: error("Réponds à un message Vue Unique.") }, { quoted: msg });
    }

    const viewOnce = quoted?.viewOnceMessageV2 || quoted?.viewOnceMessageV2Extension || quoted?.viewOnceMessage || quoted?.ephemeralMessage;
    if (!viewOnce || !viewOnce.message) {
        return await sock.sendMessage(jid, { text: error("Réponds à une photo, vidéo ou audio en Vue Unique.") }, { quoted: msg });
    }

    try {
        const type = Object.keys(viewOnce.message)[0];
        const media = viewOnce.message[type];
        if (!["imageMessage", "videoMessage", "audioMessage"].includes(type) || !media) {
            return await sock.sendMessage(jid, { text: error("Ce type de message Vue Unique n’est pas pris en charge.") }, { quoted: msg });
        }

        await sock.sendMessage(jid, {
            text: progress(privateMode ? "Récupération du média Vue Unique vers ta conversation privée…" : "Récupération du média Vue Unique…")
        }, { quoted: msg });

        const stream = await downloadContentFromMessage(media, type.replace("Message", ""));
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

        const originalCaption = media.caption || "";
        const privateNotice = privateMode ? "Destination : conversation privée" : "Destination : conversation actuelle";
        const finalCaption = panel("VUE UNIQUE", [originalCaption || "Média récupéré", privateNotice].filter(Boolean));

        if (type === "imageMessage") {
            await sock.sendMessage(destination, { image: buffer, caption: finalCaption }, destinationOptions);
        } else if (type === "videoMessage") {
            await sock.sendMessage(destination, { video: buffer, caption: finalCaption }, destinationOptions);
        } else {
            await sock.sendMessage(destination, { audio: buffer, mimetype: "audio/mp4", ptt: true }, destinationOptions);
        }
    } catch (e) {
        console.error("Erreur ViewOnce :", e);
        await sock.sendMessage(jid, { text: error("Erreur lors de la récupération du média Vue Unique.") }, { quoted: msg });
    }
}

module.exports = {
    name: "viewonce",
    alias: ["vv", "v", "vvp"],
    execute
};
