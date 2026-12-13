const { getGroupContext } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "tagall",
    alias: ["tag"],
    category: "group",
    desc: "Mentionne tous les membres du groupe",
    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        if (!jid.endsWith("@g.us")) return sock.sendMessage(jid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
        const context = await getGroupContext(sock, msg);
        if (!context?.isSenderAdmin || !context?.isBotAdmin) return sock.sendMessage(jid, { text: error("Il faut être administrateur et le bot doit être administrateur.") }, { quoted: msg });
        const participants = context.metadata.participants || [];
        if (participants.length > 200) return sock.sendMessage(jid, { text: error("Ce groupe contient trop de membres pour une mention massive.") }, { quoted: msg });
        const members = participants.map((participant) => participant.id);
        const admins = participants.filter((participant) => participant.admin !== null).length;
        const groupName = context.metadata.subject || "Groupe";
        const caption = panel("MENTION DU GROUPE", [
            `Groupe : ${groupName}`,
            `Membres : ${participants.length}`,
            `Administrateurs : ${admins}`,
            "",
            "Tous les membres sont mentionnés ci-dessous."
        ]);
        try {
            await sock.sendMessage(jid, { image: { url: require("../config.json").logo }, caption, mentions: members }, { quoted: msg });
        } catch (mediaError) {
            console.warn("Logo tagall indisponible :", mediaError.message);
            await sock.sendMessage(jid, { text: `${caption}\n\n${members.map((member) => `@${member.split("@")[0]}`).join(" ")}`, mentions: members }, { quoted: msg });
        }
    }
};
