const { searchLyrics } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

// WhatsApp limite un message texte à ~65 536 caractères.
// On garde une marge pour le header/panel/séparateurs.
const MAX_MESSAGE_LENGTH = 60000;

// Découpe un texte en morceaux <= maxLen (en essayant de couper sur \n)
function splitIntoChunks(text, maxLen) {
    const chunks = [];
    let remaining = text;

    while (remaining.length > maxLen) {
        // Cherche un saut de ligne proche de la limite
        let cut = remaining.lastIndexOf("\n", maxLen);
        if (cut < maxLen * 0.5) cut = maxLen; // pas de \n proche → coupe brute
        chunks.push(remaining.slice(0, cut));
        remaining = remaining.slice(cut).replace(/^\n+/, "");
    }

    if (remaining.length) chunks.push(remaining);
    return chunks;
}

module.exports = {
    name: "lyrics",
    alias: ["lyric", "paroles", "parole"],
    category: "tools",
    permission: "public",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const query = (args || []).join(" ").trim();

        if (!query) {
            return sock.sendMessage(
                jid,
                { text: error("Utilisation : .lyrics nom de la chanson ou artiste") },
                { quoted: msg }
            );
        }

        try {
            await sock.sendMessage(
                jid,
                { text: progress(`Recherche des paroles : ${query}`) },
                { quoted: msg }
            );

            const data = await searchLyrics(query);
            const video = data?.video || {};
            const lyrics = String(data?.lyrics || "").trim();

            if (!lyrics) {
                return sock.sendMessage(
                    jid,
                    { text: error("Paroles introuvables pour cette chanson.") },
                    { quoted: msg }
                );
            }

            const header = panel(
                "PAROLES",
                [
                    `Titre : ${video.title || query}`,
                    video.artist ? `Artiste : ${video.artist}` : "",
                    "Source : MARCO-XMD"
                ].filter(Boolean)
            );

            // Calcule combien de caractères il reste pour les paroles
            const headerCost = header.length + 2; // +2 pour "\n\n"
            const availableForLyrics = MAX_MESSAGE_LENGTH - headerCost;

            // ─── Cas 1 : tout tient dans un seul message ─────────
            if (lyrics.length <= availableForLyrics) {
                await sock.sendMessage(
                    jid,
                    { text: `${header}\n\n${lyrics}` },
                    { quoted: msg }
                );
                return;
            }

            // ─── Cas 2 : découpage en plusieurs messages ─────────
            // Retire les éventuels liens/annonces de troncature → on envoie TOUT
            const chunks = splitIntoChunks(lyrics, availableForLyrics);
            const total = chunks.length;

            console.log(
                `📄 lyrics : "${query}" → ${lyrics.length} chars, découpé en ${total} message(s)`
            );

            await sock.sendMessage(
                jid,
                {
                    text: panel("PAROLES LONGUES", [
                        `Titre : ${video.title || query}`,
                        `Longueur : ${lyrics.length} caractères`,
                        `Découpé en ${total} message(s)`
                    ])
                },
                { quoted: msg }
            );

            for (let i = 0; i < chunks.length; i++) {
                const partNumber = i + 1;
                const chunkHeader = i === 0
                    ? `${header}\n\n`
                    : `╭─〔 PAROLES (${partNumber}/${total}) 〕\n│ `;
                const chunkFooter = `\n╰────────────────────`;

                const content = i === 0
                    ? `${header}\n\n${chunks[i]}`
                    : `${chunkHeader}${chunks[i]}${chunkFooter}`;

                await sock.sendMessage(
                    jid,
                    { text: content },
                    i === 0 ? { quoted: msg } : {}
                );

                // Pause légère pour ne pas saturer WhatsApp
                if (i < chunks.length - 1) {
                    await new Promise((r) => setTimeout(r, 800));
                }
            }
        } catch (errorObject) {
            console.error("Erreur lyrics MARCO-XMD :", errorObject.message);
            await sock.sendMessage(
                jid,
                {
                    text: error(
                        "Recherche de paroles indisponible pour le moment. Réessaie dans quelques secondes."
                    )
                },
                { quoted: msg }
            );
        }
    }
};
