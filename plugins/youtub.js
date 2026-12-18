const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

const YT_PATTERN = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/[^\s<>]+/i;

module.exports = {
    name: "youtub",
    alias: ["ytvideo"],
    category: "downloader",
    permission: "public",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;

        // ✅ Guard args
        const text = (args || []).join(" ").trim();
        const match = text.match(YT_PATTERN);
        const url = match ? match[0].replace(/[),.!?]+$/, "") : null;

        if (!url) {
            return sock.sendMessage(
                jid,
                {
                    text: error(
                        "Donne un lien YouTube valide.\n\nExemple : .youtub https://youtu.be/..."
                    )
                },
                { quoted: msg }
            );
        }

        try {
            await sock.sendMessage(
                jid,
                { text: progress("Téléchargement YouTube via MARCO-XMD") },
                { quoted: msg }
            );

            const result = await downloadVideo(url, "mp4");
            if (!result?.downloadUrl) {
                throw new Error("URL de téléchargement absente");
            }

            const title = String(
                result.title || result.video?.title || "Vidéo YouTube"
            ).slice(0, 120);

            await sock.sendMessage(
                jid,
                {
                    video: { url: result.downloadUrl },
                    mimetype: "video/mp4",
                    caption: panel(
                        "YOUTUBE",
                        [`✓ ${title}`, "Format : MP4"],
                        "Source : MARCO-XMD"
                    )
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur YouTube MARCO-XMD :", errorObject.message);
            await sock.sendMessage(
                jid,
                { text: error(`Téléchargement YouTube échoué : ${errorObject.message}`) },
                { quoted: msg }
            );
        }
    }
};
