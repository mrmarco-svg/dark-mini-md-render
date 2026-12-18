const {
    readConfig,
    canUseSession,
    normalizeJid,
    isProtectedParticipant,
    getGroupContext
} = require("../utils/helpers");
const { panel, error, progress } = require("../utils/ui");

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = {
    name: "kickall",
    alias: ["purge", "clean"],
    permission: "session-owner",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const state = global.sessionStates?.get(sock.sessionId);

        if (!canUseSession(msg, state)) {
            return sock.sendMessage(
                jid,
                { text: error("Commande réservée au numéro connecté à cette session.") },
                { quoted: msg }
            );
        }

        if (!jid?.endsWith("@g.us")) {
            return sock.sendMessage(
                jid,
                { text: error("Cette commande fonctionne uniquement dans un groupe.") },
                { quoted: msg }
            );
        }

        try {
            const context = await getGroupContext(sock, msg);

            if (!context?.isBotAdmin) {
                return sock.sendMessage(
                    jid,
                    { text: error("Le compte connecté à cette session doit être administrateur du groupe.") },
                    { quoted: msg }
                );
            }

            if (!context?.isSenderAdmin) {
                return sock.sendMessage(
                    jid,
                    { text: error("Le numéro qui envoie la commande doit être administrateur du groupe.") },
                    { quoted: msg }
                );
            }

            const botId = normalizeJid(sock.user?.id);

            // Cibles : membres non-admins, non protégés, ≠ bot
            const victims = (context.metadata.participants || [])
                .filter((participant) => participant.admin == null)
                .filter((participant) => !isProtectedParticipant(participant.id, state, null, sock))
                .filter((participant) => normalizeJid(participant.id) !== botId)
                .map((participant) => participant.id);

            if (!victims.length) {
                return sock.sendMessage(
                    jid,
                    {
                        text: panel("GROUPE PROTÉGÉ", [
                            "✓ Aucun membre éligible à retirer.",
                            "Administrateurs et propriétaires protégés."
                        ])
                    },
                    { quoted: msg }
                );
            }

            await sock.sendMessage(
                jid,
                { text: progress(`Nettoyage activé : ${victims.length} cible(s)`) },
                { quoted: msg }
            );

            // Par paquets de 5 avec pause 2.5s (rate-limit WhatsApp)
            for (let i = 0; i < victims.length; i += 5) {
                await sock.groupParticipantsUpdate(jid, victims.slice(i, i + 5), "remove");
                await delay(2500);
            }

            await sock.sendMessage(
                jid,
                {
                    text: panel("NETTOYAGE TERMINÉ", [
                        `✓ ${victims.length} membre(s) retiré(s).`
                    ])
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error("Erreur kickall :", errorObject);
            await sock.sendMessage(
                jid,
                { text: error("Erreur lors du nettoyage du groupe.") },
                { quoted: msg }
            );
        }
    }
};
