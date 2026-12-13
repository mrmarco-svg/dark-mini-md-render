const { getGroupContext } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "hidetag",
    alias: ["ht"],
    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        if (!jid.endsWith("@g.us")) return sock.sendMessage(jid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
        const context = await getGroupContext(sock, msg);
        if (!context?.isSenderAdmin || !context?.isBotAdmin) return sock.sendMessage(jid, { text: error("Il faut être administrateur et le bot doit être administrateur.") }, { quoted: msg });
        if (context.participants.length > 200) return sock.sendMessage(jid, { text: error("Ce groupe contient trop de membres pour une mention massive.") }, { quoted: msg });
        const participants = context.metadata.participants.map((participant) => participant.id);
        const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quoted) {
            await sock.sendMessage(jid, { forward: { key: msg.message.extendedTextMessage.contextInfo.stanzaId, message: quoted }, contextInfo: { mentionedJid: participants, forwardingScore: 1, isForwarded: true } });
        } else {
            const text = args.join(" ").trim();
            await sock.sendMessage(jid, { text: panel("ANNONCE GROUPE", [text || "Notification de groupe"]), mentions: participants }, { quoted: msg });
        }
    }
};
