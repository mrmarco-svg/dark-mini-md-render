const { readConfig, canUseSession, normalizeJid, isProtectedParticipant, getGroupContext } = require("../utils/helpers");
const { panel, error, progress } = require("../utils/ui");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function kickAll(sock, msg) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    const state = global.sessionStates?.get(sock.sessionId);
    if (!canUseSession(msg, state, config)) return sock.sendMessage(jid, { text: error("Commande réservée au propriétaire de cette session ou au propriétaire global.") }, { quoted: msg });
    if (!jid.endsWith("@g.us")) return sock.sendMessage(jid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
    try {
        const context = await getGroupContext(sock, msg);
        if (!context?.isBotAdmin) return sock.sendMessage(jid, { text: error("Je dois être administrateur du groupe.") }, { quoted: msg });
        const botId = normalizeJid(sock.user?.id);
        const victims = (context.metadata.participants || [])
            .filter((participant) => participant.admin == null)
            .filter((participant) => !isProtectedParticipant(participant.id, state, config, sock))
            .filter((participant) => normalizeJid(participant.id) !== botId)
            .map((participant) => participant.id);
        if (!victims.length) return sock.sendMessage(jid, { text: panel("GROUPE PROTÉGÉ", ["✓ Aucun membre éligible à retirer.", "Administrateurs et propriétaires protégés."]) }, { quoted: msg });
        await sock.sendMessage(jid, { text: progress(`Nettoyage activé : ${victims.length} cible(s)`) }, { quoted: msg });
        for (let i = 0; i < victims.length; i += 5) {
            await sock.groupParticipantsUpdate(jid, victims.slice(i, i + 5), "remove");
            await delay(2500);
        }
        await sock.sendMessage(jid, { text: panel("NETTOYAGE TERMINÉ", [`✓ ${victims.length} membre(s) retiré(s).`]) }, { quoted: msg });
    } catch (errorObject) {
        console.error("Erreur kickall :", errorObject);
        await sock.sendMessage(jid, { text: error("Erreur lors du nettoyage du groupe.") }, { quoted: msg });
    }
}

module.exports = { name: "kickall", alias: ["purge", "clean"], execute: kickAll };
