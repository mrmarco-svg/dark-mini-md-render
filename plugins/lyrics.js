const { searchLyrics } = require("../utils/marco-xmd");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const query = args.join(" ").trim();
    if (!query) return sock.sendMessage(jid, { text: "❌ Utilisation : !lyrics nom de la chanson ou artiste" }, { quoted: msg });
    try {
        const data = await searchLyrics(query);
        const video = data.video || {};
        const lyrics = String(data.lyrics || "").trim();
        if (!lyrics) return sock.sendMessage(jid, { text: "❌ Paroles introuvables pour cette chanson." }, { quoted: msg });
        const header = `🎵 *${video.title || query}*${video.artist ? `\n👤 ${video.artist}` : ""}\n🔎 Source : MARCO-XMD\n\n`;
        const maxLength = 11500;
        const body = lyrics.length > maxLength ? `${lyrics.slice(0, maxLength)}\n\n… Paroles tronquées. Consulte : https://marco-xmd1.onrender.com/tools/lyrics/` : lyrics;
        await sock.sendMessage(jid, { text: `${header}${body}` }, { quoted: msg });
    } catch (error) {
        console.error("Erreur lyrics MARCO-XMD :", error.message);
        await sock.sendMessage(jid, { text: "❌ Recherche de paroles indisponible pour le moment. Réessaie dans quelques secondes." }, { quoted: msg });
    }
}

module.exports = { name: "lyrics", alias: ["lyric", "paroles", "parole"], execute };
