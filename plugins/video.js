const axios = require("axios");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const text = args.join(" ");

    if (!text) {
        return sock.sendMessage(jid, { text: "❌ *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃* : Donne-moi le nom d'une vidéo ou un lien YouTube !" }, { quoted: msg });
    }

    try {
        // Message d'attente
        await sock.sendMessage(jid, { text: "⏳ _Recherche et téléchargement en cours..._" }, { quoted: msg });

        // Utilisation d'une API de téléchargement (Alternative à YTDL)
        const response = await axios.get(`https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(text)}`);
        const res = response.data;

        if (res.status !== 200 || !res.result.downloadUrl) {
            // Si l'API échoue, on tente une deuxième source
            const backup = await axios.get(`https://api.agatz.xyz/api/ytmp4?url=${encodeURIComponent(text)}`);
            if (backup.data.status !== 200) throw new Error("API Offline");
            
            var videoUrl = backup.data.data.url;
            var title = backup.data.data.title;
        } else {
            var videoUrl = res.result.downloadUrl;
            var title = res.result.title;
        }

        // Envoi de la vidéo avec ton Footer
        await sock.sendMessage(jid, { 
            video: { url: videoUrl }, 
            caption: `🎥 *𝐓𝐢𝐭𝐫𝐞* : ${title}\n\nPowered by ©Mr Marco`,
            mimetype: 'video/mp4'
        }, { quoted: msg });

    } catch (e) {
        console.error("Erreur Video :", e);
        sock.sendMessage(jid, { text: "❌ *Erreur* : Impossible de récupérer la vidéo. Réessaye plus tard ou vérifie ton lien." });
    }
}

module.exports = {
    name: "video",
    alias: ["playvideo", "ytmp4", "vdoc"],
    execute: execute
};
