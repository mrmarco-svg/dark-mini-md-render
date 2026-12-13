const config = require("../config.json");
const { error } = require("../utils/ui");

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const sender = msg.key.participant || msg.key.remoteJid;

    // 1. Détection de la commande simple (Afficher le contact)
    // On appelle ton fichier boutons.js qui contient la VCard stylée
    try {
        const vcard = 'BEGIN:VCARD\n'
            + 'VERSION:3.0\n'
            + 'FN:Mr Marco \n'
            + 'ORG:Dark-Mini-MD Owner;\n'
            + 'TEL;type=CELL;type=VOICE;waid=50958243482:+509 58 24 3482\n'
            + 'END:VCARD';

        await sock.sendMessage(jid, {
            contacts: {
                displayName: "Mr Marco",
                contacts: [{ vcard }]
            },
            contextInfo: {
                externalAdReply: {
                    title: "𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 : 𝐎𝐖𝐍𝐄𝐑 𝐈𝐍𝐅𝐎",
                    body: "Contactez le créateur Mr Marco ⚡",
                    thumbnailUrl: config.logoconnect, // Utilise ton logo de config
                    mediaType: 1,
                    renderLargerThumbnail: true,
                    sourceUrl: "https://whatsapp.com"
                }
            }
        }, { quoted: msg });

    } catch (e) {
        console.error("Erreur Owner Plugin :", e);
        sock.sendMessage(jid, { text: error("Impossible d’afficher le contact du propriétaire.") }, { quoted: msg });
    }
}

module.exports = {
    name: "owner",
    alias: ["proprietaire", "marco", "createur"],
    execute: execute
};
