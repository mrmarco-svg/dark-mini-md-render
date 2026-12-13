const config = require("../config.json");
const { panel } = require("../utils/ui");

module.exports = async (sock, jid, msg) => {
    try {
        // Envoi d'un message interactif avec un seul bouton "Owner"
        await sock.relayMessage(jid, {
            viewOnceMessage: {
                message: {
                    interactiveMessage: {
                        header: { title: "👹 *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 : 𝐒𝐔𝐏𝐏𝐎𝐑𝐓*" },
                        body: { text: "Besoin d'aide ou envie de discuter avec le créateur ? Clique sur le bouton ci-dessous." },
                        footer: { text: "© Mr Marco" },
                        nativeFlowMessage: {
                            buttons: [
                                {
                                    // Ce bouton simule une réponse (Reply)
                                    "name": "quick_reply",
                                    "buttonParamsJson": "{\"display_text\":\"👤 𝐂𝐎𝐍𝐓𝐀𝐂𝐓𝐄𝐑 𝐋'𝐎𝐖𝐍𝐄𝐑\",\"id\":\".owner\"}"
                                }
                            ]
                        }
                    }
                }
            }
        }, { quoted: msg });

    } catch (e) {
        console.error("Erreur Bouton Owner :", e);
        // Backup si le format interactif échoue (envoie un lien direct)
        await sock.sendMessage(jid, {
            text: panel("CONTACT OWNER", ["👤 wa.me/50958243482", "Le format bouton n’est pas supporté sur cette version."])
        }, { quoted: msg });
    }
};
