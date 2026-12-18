const config = require("../config.json");
const { panel } = require("../utils/ui");

const TITLE = "CONNEXION";
const LINES = [
    "✓ DARK-MINI-MD est opérationnel.",
    "Utilise .menu pour voir les commandes."
];
const FOOTER = "© Mr Marco";

module.exports = async (sock, myJid) => {
    if (!myJid) {
        console.error("❌ connect.js : myJid manquant, impossible d'envoyer le message.");
        return;
    }

    const caption = panel(TITLE, LINES, FOOTER);

    // 1) Tentative avec image (si config.logoconnect est défini)
    if (config.logoconnect) {
        try {
            await sock.sendMessage(myJid, {
                image: { url: config.logoconnect },
                caption
            });
            console.log("✅ Message de connexion envoyé (image).");
            return;
        } catch (err) {
            console.error("⚠️ Image connexion échouée, fallback texte :", err.message);
        }
    } else {
        console.warn("⚠️ config.logoconnect manquant, envoi en texte simple.");
    }

    // 2) Fallback texte
    try {
        await sock.sendMessage(myJid, { text: caption });
        console.log("✅ Message de connexion envoyé (texte).");
    } catch (err) {
        console.error("❌ Fallback connexion échoué :", err.message);
    }
};
