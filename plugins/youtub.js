const axios = require("axios");

async function youtube(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const url = args[0];

    if (!url) {
        return sock.sendMessage(jid, {
            text: "❌ Donne un lien YouTube.\nEx: .youtub https://youtu.be/xxxxx"
        }, { quoted: msg });
    }

    try {
        const res = await axios.get(`https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(url)}`);
        const data = res.data.result;

        if (!data || !data.download) {
            return sock.sendMessage(jid, { text: "❌ Impossible de télécharger cette vidéo." }, { quoted: msg });
        }

        await sock.sendMessage(jid, {
            video: { url: data.download },
            caption: `🎬 *YouTube Downloader*\n\n📌 Titre : ${data.title || "Inconnu"}`
        }, { quoted: msg });

    } catch (e) {
        console.error("YouTube error:", e);
        await sock.sendMessage(jid, { text: "❌ Erreur lors du téléchargement YouTube." }, { quoted: msg });
    }
}

module.exports = {
    name: "youtub",
    alias: ["ytvideo"],
    category: "downloader",
    execute: youtube
};
