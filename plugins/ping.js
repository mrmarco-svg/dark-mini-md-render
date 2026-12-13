const config = require("../config.json");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "ping",
    alias: ["speed"],
    category: "main",
    desc: "Vérifie la vitesse du bot",
    async execute(conn, msg) {
        const jid = msg.key.remoteJid;
        const fakeStatus = { key: { fromMe: false, participant: "0@s.whatsapp.net", remoteJid: "status@broadcast" }, message: { conversation: "DARK-MINI-MD" } };
        try {
            const startTime = Date.now();
            const caption = panel("PING", ["… Mesure de la latence"]);
            try {
                await conn.sendMessage(jid, { image: { url: config.logo }, caption }, { quoted: fakeStatus });
            } catch (mediaError) {
                console.warn("Logo ping indisponible, fallback texte :", mediaError.message);
                await conn.sendMessage(jid, { text: caption }, { quoted: msg });
            }
            const ping = Date.now() - startTime;
            await conn.sendMessage(jid, { text: panel("PING", [`✓ Latence : ${ping} ms`, "État : opérationnel"]) }, { quoted: msg });
        } catch (errorObject) {
            console.error("Erreur ping :", errorObject);
            await conn.sendMessage(jid, { text: error("Impossible de mesurer la latence.") }, { quoted: msg });
        }
    }
};
