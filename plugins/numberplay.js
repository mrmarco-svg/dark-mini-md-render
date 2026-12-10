const { downloadVideo } = require("../utils/marco-xmd");

async function execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
    const playKey = `${sock.sessionId || "main"}:${jid}`;
    const data = global.tempPlay?.[playKey];
    if (!data) return;
    try {
        if (text !== "1" && text !== "2") return;
        const format = text === "1" ? "mp3" : "mp4";
        await sock.sendMessage(jid, { react: { text: format === "mp3" ? "🎧" : "🎬", key: msg.key } });
        await sock.sendMessage(jid, { text: `⏳ Préparation ${format.toUpperCase()} : ${data.title}` });
        const result = await downloadVideo(data.url, format);
        if (format === "mp3") {
            await sock.sendMessage(jid, { audio: { url: result.downloadUrl }, mimetype: "audio/mpeg", fileName: `${data.title}.mp3`, ptt: false }, { quoted: msg });
        } else {
            await sock.sendMessage(jid, { video: { url: result.downloadUrl }, caption: `🎥 *${data.title}*\n\nPowered by ©Mr Marco` }, { quoted: msg });
        }
        delete global.tempPlay[playKey];
    } catch (error) {
        console.error("Erreur téléchargement MARCO-XMD :", error.message);
        await sock.sendMessage(jid, { text: "❌ Le téléchargement MARCO-XMD a échoué. Réessaie avec 1 ou 2." }, { quoted: msg });
        delete global.tempPlay[playKey];
    }
}

module.exports = { name: "numberplay", execute };
