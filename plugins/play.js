const { searchLyrics } = require("../utils/marco-xmd");
const { panel, error } = require("../utils/ui");

async function play(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const query = args.join(" ").trim();
    if (!query) return sock.sendMessage(jid, { text: error("Donne un titre ou un artiste.") }, { quoted: msg });
    try {
        const result = await searchLyrics(query);
        const video = result.video;
        if (!video?.url) return sock.sendMessage(jid, { text: error("Aucune musique trouvée pour cette recherche.") }, { quoted: msg });
        if (!global.tempPlay) global.tempPlay = {};
        const playKey = `${sock.sessionId || "main"}:${jid}`;
        global.tempPlay[playKey] = { url: video.url, title: video.title || query };
        const caption = panel("RÉSULTAT MUSICAL", [
            `Titre   : ${video.title || query}`,
            `Artiste : ${video.artist || "Inconnu"}`,
            `Durée   : ${video.duration || "—"}`,
            "",
            "1 · Audio MP3",
            "2 · Vidéo MP4",
            "",
            "Réponds simplement par 1 ou 2."
        ], "Source : MARCO-XMD");
        try {
            if (video.thumbnail) await sock.sendMessage(jid, { image: { url: video.thumbnail }, caption }, { quoted: msg });
            else throw new Error("thumbnail absente");
        } catch (mediaError) {
            console.warn("Miniature musique indisponible, fallback texte :", mediaError.message);
            await sock.sendMessage(jid, { text: caption }, { quoted: msg });
        }
    } catch (errorObject) {
        console.error("Erreur recherche MARCO-XMD :", errorObject.message);
        await sock.sendMessage(jid, { text: error("Recherche musicale indisponible pour le moment. Réessaie dans quelques secondes.") }, { quoted: msg });
    }
}

module.exports = { name: "play", alias: ["song", "musique", "yt"], execute: play };
