const { readConfig } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");
const { fakeStatus } = require("../utils/fakeStatus");

module.exports = {
    name: "ping",
    alias: ["speed"],
    category: "main",
    permission: "public",
    desc: "Vérifie la vitesse du bot",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const fake = fakeStatus();

        try {
            const startTime = Date.now();
            const caption = panel("PING", ["… Mesure de la latence"]);
            const config = readConfig();

            if (config.logo) {
                try {
                    await sock.sendMessage(
                        jid,
                        { image: { url: config.logo }, caption },
                        { quoted: fake }
                    );
                } catch (mediaError) {
                    console.warn("Logo ping indisponible, fallback texte :", mediaError.message);
                    await sock.sendMessage(jid, { text: caption }, { quoted: msg });
                }
            } else {
                await sock.sendMessage(jid, { text: caption }, { quoted: fake });
            }

            const ping = Date.now() - startTime;

            await sock.sendMessage(
                jid,
                {
                    text: panel("PING", [
                        `✓ Latence : ${ping} ms`,
                        "État : opérationnel"
                    ])
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur ping :", errorObject);
            await sock.sendMessage(
                jid,
                { text: error("Impossible de mesurer la latence.") },
                { quoted: msg }
            );
        }
    }
};
