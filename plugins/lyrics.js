const { searchLyrics } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const query = args.join(" ").trim();
    if (!query) return sock.sendMessage(jid, { text: error("Utilisation : .lyrics nom de la chanson ou artiste") }, { quoted: msg });
    try {
        await sock.sendMessage(jid, { text: progress(`Recherche des paroles : ${query}`) }, { quoted: msg });
        const data = await searchLyrics(query);
        const video = data.video || {};
        const lyrics = String(data.lyrics || "").trim();
        if (!lyrics) return sock.sendMessage(jid, { text: error("Paroles introuvables pour cette chanson.") }, { quoted: msg });
        const maxLength = 11500;
        const body = lyrics.length > maxLength ? `${lyrics.slice(0, maxLength)}\n\n… Paroles tronquées. Consulte : https://marco-xmd1.onrender.com/tools/lyrics/` : lyrics;
        const header = panel("PAROLES", [`Titre : ${video.title || query}`, video.artist ? `Artiste : ${video.artist}` : "", "Source : MARCO-XMD"].filter(Boolean));
        await sock.sendMessage(jid, { text: `${header}\n\n${body}` }, { quoted: msg });
    } catch (errorObject) {
        console.error("Erreur lyrics MARCO-XMD :", errorObject.message);
        await sock.sendMessage(jid, { text: error("Recherche de paroles indisponible pour le moment. Réessaie dans quelques secondes.") }, { quoted: msg });
    }
}

module.exports = { name: "lyrics", alias: ["lyric", "paroles", "parole"], execute };
