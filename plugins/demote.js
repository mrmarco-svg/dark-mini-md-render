const { getGroupContext, getTargetJids, isProtectedParticipant } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "demote",
    alias: ["low", "unadmin", "down"],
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

        const target = getTargetJids(msg)[0];
        if (!target) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Réponds à un message ou mentionne l’administrateur à retirer.") },
                { quoted: msg }
            );
        }

        if (!ctx.isBotAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Je dois être administrateur pour retirer un administrateur.") },
                { quoted: msg }
            );
        }

        if (!ctx.isSenderAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Seuls les administrateurs peuvent utiliser cette commande.") },
                { quoted: msg }
            );
        }

        const state = global.sessionStates?.get(sock.sessionId);
        if (isProtectedParticipant(target, state, null, sock)) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Impossible de retirer les droits de l’owner ou du bot.") },
                { quoted: msg }
            );
        }

        // Vérifie que la cible est vraiment admin
        const targetParticipant = ctx.participants.find((p) =>
            [p.id, p.jid, p.lid, p.phoneNumber]
                .filter(Boolean)
                .some((j) =>
                    j === target ||
                    String(j) === String(target)
                )
        );

        const isTargetAdmin =
            targetParticipant?.admin === "admin" ||
            targetParticipant?.admin === "superadmin" ||
            targetParticipant?.admin === true;

        if (!isTargetAdmin) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error(`@${target.split("@")[0]} n’est pas administrateur.`),
                    mentions: [target]
                },
                { quoted: msg }
            );
        }

        try {
            await sock.groupParticipantsUpdate(ctx.jid, [target], "demote");
            await sock.sendMessage(
                ctx.jid,
                {
                    text: panel("ADMINISTRATEUR RETIRÉ", [
                        `✓ @${target.split("@")[0]} n’est plus administrateur.`
                    ]),
                    mentions: [target]
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur Demote :", errorObject);
            await sock.sendMessage(
                ctx.jid,
                { text: error("Impossible de retirer cet administrateur.") },
                { quoted: msg }
            );
        }
    }
};
