const { getGroupContext, getTargetJids, isProtectedParticipant } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "promote",
    alias: ["up", "admin", "setadmin"],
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
                { text: error("Réponds à un message ou mentionne le membre à promouvoir.") },
                { quoted: msg }
            );
        }

        if (!ctx.isBotAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Je dois être administrateur pour promouvoir un membre.") },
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
                { text: error("L’owner ou le bot est déjà protégé.") },
                { quoted: msg }
            );
        }

        // Vérifie que la cible est bien membre du groupe
        const targetParticipant = ctx.participants.find((p) =>
            [p.id, p.jid, p.lid, p.phoneNumber]
                .filter(Boolean)
                .some((j) =>
                    j === target ||
                    String(j) === String(target)
                )
        );

        if (!targetParticipant) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error(`@${target.split("@")[0]} n’est pas dans ce groupe.`),
                    mentions: [target]
                },
                { quoted: msg }
            );
        }

        // Vérifie que la cible n’est pas déjà admin
        const alreadyAdmin =
            targetParticipant?.admin === "admin" ||
            targetParticipant?.admin === "superadmin" ||
            targetParticipant?.admin === true;

        if (alreadyAdmin) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error(`@${target.split("@")[0]} est déjà administrateur.`),
                    mentions: [target]
                },
                { quoted: msg }
            );
        }

        try {
            await sock.groupParticipantsUpdate(ctx.jid, [target], "promote");
            await sock.sendMessage(
                ctx.jid,
                {
                    text: panel("NOUVEL ADMINISTRATEUR", [
                        `✓ @${target.split("@")[0]} est maintenant administrateur.`
                    ]),
                    mentions: [target]
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur Promote :", errorObject);
            await sock.sendMessage(
                ctx.jid,
                { text: error("Impossible de promouvoir ce membre.") },
                { quoted: msg }
            );
        }
    }
};
