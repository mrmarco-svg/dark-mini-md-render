const { getGroupContext, getTargetJids, isProtectedParticipant } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "kick",
    alias: ["remove"],
    category: "group",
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

        const targets = getTargetJids(msg);
        if (!targets.length) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Réponds à un message ou mentionne la personne à retirer.") },
                { quoted: msg }
            );
        }

        if (!ctx.isBotAdmin) {
            return sock.sendMessage(
                ctx.jid,
                { text: error("Je dois être administrateur pour retirer un membre.") },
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

        // ─── Filtre : protégés + absents + admins ───────────────
        const state = global.sessionStates?.get(sock.sessionId);

        const protectedTargets = targets.filter((t) =>
            isProtectedParticipant(t, state, null, sock)
        );
        if (protectedTargets.length) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error("Cette identité est protégée et ne peut pas être expulsée."),
                    mentions: protectedTargets
                },
                { quoted: msg }
            );
        }

        // Vérifie que chaque cible est bien dans le groupe
        const isInGroup = (target) =>
            ctx.participants.some((p) =>
                [p.id, p.jid, p.lid, p.phoneNumber]
                    .filter(Boolean)
                    .some((j) => j === target || String(j) === String(target))
            );

        const absentTargets = targets.filter((t) => !isInGroup(t));
        if (absentTargets.length) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error(
                        `Membre(s) introuvable(s) dans le groupe : ${absentTargets
                            .map((t) => `@${t.split("@")[0]}`)
                            .join(", ")}`
                    ),
                    mentions: absentTargets
                },
                { quoted: msg }
            );
        }

        // Avertit si une cible est admin (kick d'admin = échec silencieux sinon)
        const adminTargets = targets.filter((t) => {
            const participant = ctx.participants.find((p) =>
                [p.id, p.jid, p.lid, p.phoneNumber]
                    .filter(Boolean)
                    .some((j) => j === t || String(j) === String(t))
            );
            return (
                participant?.admin === "admin" ||
                participant?.admin === "superadmin" ||
                participant?.admin === true
            );
        });

        if (adminTargets.length) {
            return sock.sendMessage(
                ctx.jid,
                {
                    text: error(
                        `Impossible de retirer un administrateur : ${adminTargets
                            .map((t) => `@${t.split("@")[0]}`)
                            .join(", ")}. Retire d’abord ses droits avec .demote.`
                    ),
                    mentions: adminTargets
                },
                { quoted: msg }
            );
        }

        // ─── Action ─────────────────────────────────────────────
        try {
            await sock.groupParticipantsUpdate(ctx.jid, targets, "remove");
            await sock.sendMessage(
                ctx.jid,
                {
                    text: panel("MEMBRE RETIRÉ", [
                        `✓ Cible(s) : ${targets.map((t) => `@${t.split("@")[0]}`).join(", ")}`
                    ]),
                    mentions: targets
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur kick :", errorObject);
            await sock.sendMessage(
                ctx.jid,
                { text: error("Impossible de retirer le membre.") },
                { quoted: msg }
            );
        }
    }
};
