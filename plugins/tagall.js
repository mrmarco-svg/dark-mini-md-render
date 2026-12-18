const { getGroupContext, readConfig } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "tagall",
    alias: ["tag"],
    category: "group",
    permission: "public",
    desc: "Mentionne tous les membres du groupe",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        if (!jid?.endsWith("@g.us")) {
            return sock.sendMessage(
                jid,
                { text: error("Cette commande fonctionne uniquement dans un groupe.") },
                { quoted: msg }
            );
        }

        const context = await getGroupContext(sock, msg);
        if (!context) {
            return sock.sendMessage(
                jid,
                { text: error("Impossible de récupérer les informations du groupe.") },
                { quoted: msg }
            );
        }

        const participants = context.metadata.participants || [];
        if (participants.length > 200) {
            return sock.sendMessage(
                jid,
                { text: error("Ce groupe contient trop de membres pour une mention massive.") },
                { quoted: msg }
            );
        }

        const members = participants.map((p) => p.id).filter(Boolean);

        const admins = participants.filter((p) =>
            p.admin === "admin" ||
            p.admin === "superadmin" ||
            p.admin === true
        ).length;

        const groupName = context.metadata.subject || "Groupe";

        const caption = panel("MENTION DU GROUPE", [
            `Groupe : ${groupName}`,
            `Membres : ${participants.length}`,
            `Administrateurs : ${admins}`,
            "",
            "Tous les membres sont mentionnés ci-dessous."
        ]);

        const config = readConfig();

        // Tentative avec image de logo
        if (config.logo) {
            try {
                await sock.sendMessage(
                    jid,
                    { image: { url: config.logo }, caption, mentions: members },
                    { quoted: msg }
                );
                return;
            } catch (mediaError) {
                console.warn("Logo tagall indisponible :", mediaError.message);
            }
        } else {
            console.warn("⚠️ config.logo manquant, envoi en texte simple.");
        }

        // Fallback texte avec mentions visibles
        await sock.sendMessage(
            jid,
            {
                text: `${caption}\n\n${members.map((m) => `@${m.split("@")[0]}`).join(" ")}`,
                mentions: members
            },
            { quoted: msg }
        );
    }
};
