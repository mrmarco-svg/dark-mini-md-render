const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

// Accepte une URL générique (http/https) — l'API MARCO-XMD valide ensuite
const URL_PATTERN = /https?:\/\/[^\s<>]+/i;

module.exports = {
    name: "video",
    alias: ["playvideo", "ytmp4", "vdoc"],
    category: "downloader",
    permission: "public",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;

        // ✅ Guard contre args undefined
        const text = (args || []).join(" ").trim();

        if (!text) {
            return sock.sendMessage(
                jid,
                {
                    text: error(
                        "Donne un lien vidéo ou YouTube.\n\nExemple : .video https://youtu.be/..."
                    )
                },
                { quoted: msg }
            );
        }

        // ✅ Validation URL basique
        const match = text.match(URL_PATTERN);
        const url = match ? match[0].replace(/[),.!?]+$/, "") : null;

        if (!url) {
            return sock.sendMessage(
                jid,
                { text: error("Le message ne contient pas de lien valide (http:// ou https://).") },
                { quoted: msg }
            );
        }

        try {
            await sock.sendMessage(
                jid,
                { text: progress("Recherche et téléchargement vidéo via MARCO-XMD") },
                { quoted: msg }
            );

            const result = await downloadVideo(url, "mp4");
            if (!result?.downloadUrl) {
                throw new Error("URL de téléchargement absente");
            }

            const title = String(
                result.title || result.video?.title || "Vidéo"
            ).slice(0, 120);

            await sock.sendMessage(
                jid,
                {
                    video: { url: result.downloadUrl },
                    mimetype: "video/mp4",
                    caption: panel(
                        "VIDÉO",
                        [`✓ ${title}`, "Format : MP4"],
                        "Source : MARCO-XMD"
                    )
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur vidéo MARCO-XMD :", errorObject.message);
            await sock.sendMessage(
                jid,
                { text: error(`Téléchargement vidéo échoué : ${errorObject.message}`) },
                { quoted: msg }
            );
        }
    }
};
