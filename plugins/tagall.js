const config = require("../config.json");
const { getGroupContext } = require("../utils/helpers");

module.exports = {
    name: "tagall",
    alias: ["tag"],
    category: "group",
    desc: "Mentionne tous les membres du groupe avec style profil et logo",
    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;

        // Vérifie si c'est un groupe
        if (!jid.endsWith("@g.us")) {
            return await sock.sendMessage(jid, { text: "❌ Cette commande ne fonctionne que dans un groupe !" });
        }

        // Récupère les infos du groupe
        const context = await getGroupContext(sock, msg);
        if (!context?.isSenderAdmin || !context?.isBotAdmin) {
            return await sock.sendMessage(jid, { text: "❌ Seuls les administrateurs peuvent utiliser cette commande et le bot doit être admin." }, { quoted: msg });
        }
        const groupMetadata = context.metadata;
        const participants = groupMetadata.participants;
        if (participants.length > 200) {
            return await sock.sendMessage(jid, { text: "❌ Ce groupe contient trop de membres pour une mention massive." }, { quoted: msg });
        }
        const groupName = groupMetadata.subject || "Nom du groupe inconnu";

        // Séparer les admins
        const admins = participants.filter(p => p.admin !== null);
        const members = participants.map(p => p.id);

        // Bloc profil du groupe
        let texte = `> ╭━━━━━━━━━━━━━━━━⬣
> ┃➤  *TAG ALL* ⚡
> ╰━━━━━━━━━━━━━━━━⬣
> ╭━━━━━━━━━━━━━━━━⬣
> ┃➤  group : ${groupName}
> ┃➤  membres: ${participants.length}
> ┃➤  admin : ${admins.length}
> ┃➤  Actif : ${participants.length}
> ┃➤  Message: ${msg.message?.conversation || msg.message?.extendedTextMessage?.text || "—"}
> ┃➤  user : @${msg.key.participant?.split("@")[0] || "—"}
> ╰━━━━━━━━━━━━━━━━⬣
`;

        // Ajouter chaque membre dans son propre bloc
        members.forEach(m => {
            texte += `> ╭━━━━━━━━━━━━━━━━⬣
> ┃➤  @${m.split("@")[0]}
> ╰━━━━━━━━━━━━━━━━⬣
> Powered by ©Mr Marco
`;
        });

        // Envoi du message avec logo et mentions
        await sock.sendMessage(jid, {
            image: { url: config.logo },
            caption: texte,
            mentions: members
        });
    }
};
