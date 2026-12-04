const axios = require("axios");

async function facebook(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const url = args[0];

    if (!url) {
        return sock.sendMessage(jid, {
            text: "❌ Donne un lien Facebook.\nEx: .facebook https://facebook.com/xxxxx"
        }, { quoted: msg });
    }

    try {
        const res = await axios.get(`https://api.vreden.my.id/api/facebook?url=${encodeURIComponent(url)}`);
        const data = res.data.result;

        if (!data || !data.hd) {
            return sock.sendMessage(jid, { text: "❌ Impossible de télécharger cette vidéo Facebook." }, { quoted: msg });
        }

        await sock.sendMessage(jid, {
            video: { url: data.hd },
            caption: `📘 *Facebook Downloader*`
        }, { quoted: msg });

    } catch (e) {
        console.error("Facebook error:", e);
        await sock.sendMessage(jid, { text: "❌ Erreur lors du téléchargement Facebook." }, { quoted: msg });
    }
}

module.exports = {
    name: "facebook",
    alias: ["fb"],
    category: "downloader",
    execute: facebook
};
