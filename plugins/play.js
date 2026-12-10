const { searchLyrics } = require("../utils/marco-xmd");

async function play(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const query = args.join(" ").trim();
    if (!query) return sock.sendMessage(jid, { text: "❌ *DARK-MINI-MD* : Donne-moi un titre ou un artiste !" }, { quoted: msg });
    try {
        const result = await searchLyrics(query);
        const video = result.video;
        if (!video?.url) return sock.sendMessage(jid, { text: "❌ Aucune musique trouvée pour cette recherche." }, { quoted: msg });
        if (!global.tempPlay) global.tempPlay = {};
        const playKey = `${sock.sessionId || "main"}:${jid}`;
        global.tempPlay[playKey] = { url: video.url, title: video.title || query };
        const caption = `> ╭━━━━━━━━━━━━━━━━⬣
> ┃ 🎵 *Titre :* ${video.title || query}
> ┃ 👤 *Artiste :* ${video.artist || "Inconnu"}
> ┃ ⏰ *Durée :* ${video.duration || "—"}
> ┃ 🔗 *Lien :* ${video.url}
> ╰━━━━━━━━━━━━━━━━⬣
> ┃ 1️⃣ *Audio (MP3)*
> ┃ 2️⃣ *Vidéo (MP4)*
> ╰━━━━━━━━━━━━━━━━⬣
> Réponds par 1 ou 2 pour choisir.`;
        try {
            if (video.thumbnail) await sock.sendMessage(jid, { image: { url: video.thumbnail }, caption }, { quoted: msg });
            else throw new Error("thumbnail absente");
        } catch (mediaError) {
            console.warn("Miniature musique indisponible, fallback texte :", mediaError.message);
            await sock.sendMessage(jid, { text: caption }, { quoted: msg });
        }
    } catch (error) {
        console.error("Erreur recherche MARCO-XMD :", error.message);
        await sock.sendMessage(jid, { text: "❌ Recherche musicale indisponible pour le moment. Réessaie dans quelques secondes." }, { quoted: msg });
    }
}

module.exports = { name: "play", alias: ["song", "musique", "yt"], execute: play };
