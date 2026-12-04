const axios = require("axios");

async function tiktok(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const url = args[0];

    if (!url) {
        return sock.sendMessage(jid, {
            text: "❌ Donne un lien TikTok.\nEx: .tiktok https://vm.tiktok.com/xxxxx"
        }, { quoted: msg });
    }

    try {
        const res = await axios.get(`https://api.vreden.my.id/api/tiktok?url=${encodeURIComponent(url)}`);
        const data = res.data.result;

        if (!data || !data.nowm) {
            return sock.sendMessage(jid, { text: "❌ Impossible de télécharger cette vidéo TikTok." }, { quoted: msg });
        }

        await sock.sendMessage(jid, {
            video: { url: data.nowm },
            caption: `🎵 *TikTok Downloader*`
        }, { quoted: msg });

    } catch (e) {
        console.error("TikTok error:", e);
        await sock.sendMessage(jid, { text: "❌ Erreur lors du téléchargement TikTok." }, { quoted: msg });
    }
}

module.exports = {
    name: "tiktok",
    alias: ["tt"],
    category: "downloader",
    execute: tiktok
};
