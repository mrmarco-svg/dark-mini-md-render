const { readConfig, canUseSession, configuredOwnerNumbers, normalizeJid, jidNumber, numbersMatch } = require("../utils/helpers");
const delay = ms => new Promise(res => setTimeout(res, ms));

function protectedIdentity(jid, state, config) {
    const number = jidNumber(jid);
    if (configuredOwnerNumbers(config).some((owner) => numbersMatch(number, owner))) return true;
    return (state?.whatsappJids || []).some((identity) => normalizeJid(identity) === normalizeJid(jid) || (number && numbersMatch(number, jidNumber(identity))));
}

async function kickAll(sock, msg) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    const state = global.sessionStates?.get(sock.sessionId);

    if (!canUseSession(msg, state, config)) {
        return sock.sendMessage(jid, { text: "❌ Cette commande est réservée au propriétaire de cette session ou au propriétaire global." }, { quoted: msg });
    }
    if (!jid.endsWith("@g.us")) return;

    try {
        const groupMetadata = await sock.groupMetadata(jid);
        const participants = groupMetadata.participants || [];
        const botId = normalizeJid(sock.user?.id);
        const victims = participants
            .filter((participant) => participant.admin == null)
            .filter((participant) => !protectedIdentity(participant.id, state, config))
            .filter((participant) => normalizeJid(participant.id) !== botId)
            .map((participant) => participant.id);

        if (victims.length === 0) {
            return sock.sendMessage(jid, { text: "✨ Le groupe est déjà nettoyé. Les administrateurs et propriétaires sont protégés." }, { quoted: msg });
        }

        await sock.sendMessage(jid, {
            text: `🛡️ *NETTOYAGE ACTIVÉ*\n\nCibles : ${victims.length}\n_Administrateurs et propriétaires protégés_`
        }, { quoted: msg });

        for (let i = 0; i < victims.length; i += 5) {
            await sock.groupParticipantsUpdate(jid, victims.slice(i, i + 5), "remove");
            await delay(2500);
        }
        await sock.sendMessage(jid, { text: "✅ *NETTOYAGE TERMINÉ*" });
    } catch (error) {
        console.error("Erreur kickall :", error);
        await sock.sendMessage(jid, { text: "❌ Erreur lors du nettoyage du groupe." });
    }
}

module.exports = {
    name: "kickall",
    alias: ["purge", "clean"],
    execute: kickAll
};
