const config = require("../config.json");
const { panel } = require("../utils/ui");

module.exports = async (sock, myJid) => {
    // Plus besoin de sock.ev.on ici, l'index s'en occupe déjà !
    try {
        await sock.sendMessage(myJid, {
            image: { url: config.logoconnect },
            caption: panel("CONNEXION", ["✓ DARK-MINI-MD est opérationnel.", "Utilise .menu pour voir les commandes."], "© Mr Marco")
        });
    } catch (err) {
        console.error("Erreur image connexion, fallback texte :", err.message);
        await sock.sendMessage(myJid, {
            text: panel("CONNEXION", ["✓ DARK-MINI-MD est opérationnel.", "Utilise .menu pour voir les commandes."], "© Mr Marco")
        }).catch((fallbackError) => console.error("Fallback connexion :", fallbackError.message));
    }
};
