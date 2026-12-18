const { downloadVideo } = require("../utils/marco-xmd");
const { panel, progress, error } = require("../utils/ui");

module.exports = {
    name: "numberplay",
    permission: "public",
    // ⚠️ Ce plugin doit être appelé sur CHAQUE message (pas seulement les commandes)
    // Voir index.js → ajouter un hook onMessage ou appeler numberplay dans messages.upsert
    hidden: true, // ← indique au menu de ne pas l’afficher (pas une commande classique)

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const text = (
            msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            ""
        ).trim();

        if (text !== "1" && text !== "2") return;

        const playKey = `${sock.sessionId || "main"}:${jid}`;
        const data = global.tempPlay?.[playKey];
        if (!data) return;

        // ✅ Cleanup systématique dans tous les cas (succès, erreur, abandon)
        const cleanup = () => {
            if (global.tempPlay) delete global.tempPlay[playKey];
        };

        const format = text === "1" ? "mp3" : "mp4";

        try {
            await sock.sendMessage(jid, {
                react: { text: format === "mp3" ? "🎧" : "🎬", key: msg.key }
            });

            await sock.sendMessage(jid, {
                text: progress(`Préparation ${format.toUpperCase()} : ${data.title}`)
            }, { quoted: msg });

            const result = await downloadVideo(data.url, format);

            if (!result?.downloadUrl) {
                throw new Error("URL de téléchargement absente");
            }

            const safeTitle = String(data.title || "dark-mini-md")
                .replace(/[\\/:*?"<>|]/g, "_")
                .slice(0, 80);

            if (format === "mp3") {
                await sock.sendMessage(jid, {
                    audio: { url: result.downloadUrl },
                    mimetype: "audio/mpeg",
                    fileName: `${safeTitle}.mp3`,
                    ptt: false
                }, { quoted: msg });
            } else {
                await sock.sendMessage(jid, {
                    video: { url: result.downloadUrl },
                    mimetype: "video/mp4",
                    caption: panel(
                        "TÉLÉCHARGEMENT TERMINÉ",
                        [`✓ ${data.title}`, "Format : MP4"],
                        "Source : MARCO-XMD"
                    )
                }, { quoted: msg });
            }

            cleanup();
        } catch (errorObject) {
            console.error("Erreur téléchargement MARCO-XMD :", errorObject.message);
            await sock.sendMessage(jid, {
                text: error(
                    `Le téléchargement ${format.toUpperCase()} a échoué : ${errorObject.message}`
                )
            }, { quoted: msg });
            cleanup();
        }
    }
};
