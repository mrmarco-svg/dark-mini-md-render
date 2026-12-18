const { getGroupContext } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "open",
    alias: ["unmute", "ouvrir", "unlock"],
    category: "admin",
    permission: "admin",

    async execute(sock, msg) {
        const ctx = await getGroupContext(sock, msg);
        if (!ctx) {
            return sock.sendMessage(
                msg.key.remoteJid,
                { text: error("Cette commande fonctionne uniquement dans un groupe.") },
                { quoted: msg }
            );
        }

        if (!ctx.isBotAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Je dois être administrateur pour rouvrir le groupe.") },
                { quoted: msg }
            );
        }

        if (!ctx.isSenderAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Seuls les administrateurs peuvent ouvrir le groupe.") },
                { quoted: msg }
            );
        }

        try {
            await sock.groupSettingUpdate(ctx.jid, "not_announcement");
            await sock.sendMessage(
                ctx.jid,
                {
                    text: panel("GROUPE OUVERT", [
                        "✓ Tous les membres peuvent écrire."
                    ])
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur Open Group :", errorObject);
            await sock.sendMessage(
                ctx.jid,
                { text: error("Impossible d’ouvrir le groupe.") },
                { quoted: msg }
            );
        }
    }
};
