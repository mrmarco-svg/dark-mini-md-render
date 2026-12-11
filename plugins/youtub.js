const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const url = args[0];
    if (!url) return sock.sendMessage(jid, { text: error("Donne un lien YouTube. Exemple : .youtub https://youtu.be/...") }, { quoted: msg });
    try {
        await sock.sendMessage(jid, { text: progress("Téléchargement YouTube via MARCO-XMD") }, { quoted: msg });
        const result = await downloadVideo(url, "mp4");
        const title = result.title || result.video?.title || "Vidéo YouTube";
        await sock.sendMessage(jid, { video: { url: result.downloadUrl }, mimetype: "video/mp4", caption: panel("YOUTUBE", [`✓ ${title}`, "Format : MP4"], "Source : MARCO-XMD") }, { quoted: msg });
    } catch (errorObject) {
        console.error("Erreur YouTube MARCO-XMD :", errorObject.message);
        await sock.sendMessage(jid, { text: error(`Téléchargement YouTube échoué : ${errorObject.message}`) }, { quoted: msg });
    }
}

module.exports = { name: "youtub", alias: ["ytvideo"], category: "downloader", execute };
