const { downloadVideo } = require("../utils/marco-xmd");
const { progress, error } = require("../utils/ui");

async function execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
    const playKey = `${sock.sessionId || "main"}:${jid}`;
    const data = global.tempPlay?.[playKey];
    if (!data || (text !== "1" && text !== "2")) return;
    try {
        const format = text === "1" ? "mp3" : "mp4";
        await sock.sendMessage(jid, { react: { text: format === "mp3" ? "🎧" : "🎬", key: msg.key } });
        await sock.sendMessage(jid, { text: progress(`Préparation ${format.toUpperCase()} : ${data.title}`) }, { quoted: msg });
        const result = await downloadVideo(data.url, format);
        const safeTitle = String(data.title || "dark-mini-md").replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
        if (format === "mp3") {
            await sock.sendMessage(jid, { audio: { url: result.downloadUrl }, mimetype: "audio/mpeg", fileName: `${safeTitle}.mp3`, ptt: false }, { quoted: msg });
        } else {
            await sock.sendMessage(jid, { video: { url: result.downloadUrl }, mimetype: "video/mp4", caption: `╭─〔 TÉLÉCHARGEMENT TERMINÉ 〕\n│ ✓ ${data.title}\n│ Format : MP4\n╰────────────────────\nSource : MARCO-XMD` }, { quoted: msg });
        }
        delete global.tempPlay[playKey];
    } catch (errorObject) {
        console.error("Erreur téléchargement MARCO-XMD :", errorObject.message);
        await sock.sendMessage(jid, { text: error(`Le téléchargement ${text === "1" ? "MP3" : "MP4"} a échoué : ${errorObject.message}`) }, { quoted: msg });
        delete global.tempPlay[playKey];
    }
}

module.exports = { name: "numberplay", execute };
