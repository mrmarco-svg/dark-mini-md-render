const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const input = args.join(" ").trim();
    if (!input) return sock.sendMessage(jid, { text: error("Donne un lien vidéo ou YouTube. Exemple : .video https://youtu.be/...") }, { quoted: msg });
    try {
        await sock.sendMessage(jid, { text: progress("Recherche et téléchargement vidéo via MARCO-XMD") }, { quoted: msg });
        const result = await downloadVideo(input, "mp4");
        const title = result.title || result.video?.title || "Vidéo";
        await sock.sendMessage(jid, { video: { url: result.downloadUrl }, mimetype: "video/mp4", caption: panel("VIDÉO", [`✓ ${title}`, "Format : MP4"], "Source : MARCO-XMD") }, { quoted: msg });
    } catch (errorObject) {
        console.error("Erreur vidéo MARCO-XMD :", errorObject.message);
        await sock.sendMessage(jid, { text: error(`Téléchargement vidéo échoué : ${errorObject.message}`) }, { quoted: msg });
    }
}

module.exports = { name: "video", alias: ["playvideo", "ytmp4", "vdoc"], execute };
