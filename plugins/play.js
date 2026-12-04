const axios = require("axios");

async function play(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const query = args.join(" ").trim();

    // Vérification du texte
    if (!query) {
        return sock.sendMessage(jid, { 
            text: "❌ *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃* : Donne-moi un titre ou un lien YouTube !" 
        });
    }

    try {
        // Appel API recherche YouTube
        const searchRes = await axios.get(`https://api.vreden.my.id/api/ytsearch?query=${encodeURIComponent(query)}`);

        const video = searchRes.data.result[0];

        if (!video) {
            return sock.sendMessage(jid, { 
                text: "❌ Aucune vidéo trouvée pour cette recherche." 
            });
        }

        // Stockage temporaire
        if (!global.tempPlay) global.tempPlay = {};
        const playKey = `${sock.sessionId || "main"}:${jid}`;
    global.tempPlay[playKey] = {
            url: video.url,
            title: video.title
        };

        const caption = `> ╭━━━━━━━━━━━━━━━━⬣
> ┃ 🎵  *𝐓𝐢𝐭𝐫𝐞:* ${video.title}
> ┃ ⏰  *𝐃𝐮𝐫𝐞́𝐞:* ${video.duration}
> ┃ 🔗  *𝐋𝐢𝐞𝐧:* ${video.url}
> ╰━━━━━━━━━━━━━━━━⬣
> ╭━━━━━━━━━━━━━━━━⬣
> ┃ 1️⃣  *𝐀𝐮𝐝𝐢𝐨 (𝐌𝐏𝟑)*
> ┃ 2️⃣  *𝐕𝐢𝐝𝐞́𝐨 (𝐌𝐏𝟒)*
> ╰━━━━━━━━━━━━━━━━⬣
> *Réponds par 1 ou 2 pour choisir.*
>
> Powered by ©Mr Marco`;

        await sock.sendMessage(jid, {
            image: { url: video.thumbnail },
            caption: caption
        }, { quoted: msg });

    } catch (e) {
        console.error("Erreur Play :", e);
        await sock.sendMessage(jid, { 
            text: "❌ Erreur de recherche YouTube. L'API est peut-être saturée." 
        });
    }
}

module.exports = {
    name: "play",
    alias: ["song", "musique", "yt"],
    execute: play
};
