const { getGroupContext } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "close",
    alias: ["mute", "lock", "fermer"],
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
                { text: error("Je dois être administrateur du groupe.") },
                { quoted: msg }
            );
        }

        if (!ctx.isSenderAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Seuls les administrateurs peuvent fermer le groupe.") },
                { quoted: msg }
            );
        }

        try {
            await sock.groupSettingUpdate(ctx.jid, "announcement");
            await sock.sendMessage(
                ctx.jid,
                {
                    text: panel("GROUPE FERMÉ", [
                        "✓ Seuls les administrateurs peuvent écrire."
                    ])
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur Close Group :", errorObject);
            await sock.sendMessage(
                ctx.jid,
                { text: error("Impossible de fermer le groupe. Vérifie mes permissions.") },
                { quoted: msg }
            );
        }
    }
};
