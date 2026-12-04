const config = require("../config.json");
const delay = ms => new Promise(res => setTimeout(res, ms));

async function kickAll(sock, msg, args) {
    const jid = msg.key.remoteJid;
    // On nettoie l'ID de celui qui envoie (on enlève les :1, :42 etc)
    const sender = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];

    // 1. Vérification OWNER (On compare juste les chiffres du numéro)
    const isOwner = config.owner.some(num => sender.includes(num.replace(/\D/g, '')));
    
    if (!isOwner) {
        return sock.sendMessage(jid, { text: "❌ *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃* : Seul mon Maître peut purger ce groupe. 👹" }, { quoted: msg });
    }

    if (!jid.endsWith("@g.us")) return;

    try {
        const groupMetadata = await sock.groupMetadata(jid);
        const participants = groupMetadata.participants;
        
        // ID du bot bien propre
        const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';

        // 2. Filtrer les victimes avec une logique plus stricte
        const victims = participants.filter(p => {
            // Nettoyage de l'ID du membre pour comparaison
            const pIdClean = p.id.split('@')[0].split(':')[0];
            
            const isTargetAdmin = p.admin !== null; // Est admin ou superadmin
            const isTargetOwner = config.owner.some(num => pIdClean.includes(num.replace(/\D/g, '')));
            const isTargetBot = p.id.split('@')[0].split(':')[0] === botId.split('@')[0];

            // ON NE TOUCHE PAS : Admins, Owners, et le Bot lui-même
            return !isTargetAdmin && !isTargetOwner && !isTargetBot;
        }).map(p => p.id);

        if (victims.length === 0) {
            return sock.sendMessage(jid, { text: "✨ Le groupe est déjà purifié (Admins & Owners protégés)." }, { quoted: msg });
        }

        await sock.sendMessage(jid, { 
            text: `🛡️ *𝐍𝐄𝐓𝐓𝐎𝐘𝐀𝐆𝐄 𝐀𝐂𝐓𝐈𝐕𝐄́*\n\nCibles : ${victims.length}\n_Protection des Admins & Owners : ACTIVE_` 
        }, { quoted: msg });

        // 3. Kick par paquets
        for (let i = 0; i < victims.length; i += 5) {
            const chunk = victims.slice(i, i + 5);
            await sock.groupParticipantsUpdate(jid, chunk, "remove");
            await delay(2500); // Un peu plus de délai pour la sécurité
        }

        await sock.sendMessage(jid, { text: "✅ *𝐄́𝐏𝐔𝐑𝐀𝐓𝐈𝐎𝐍 𝐓𝐄𝐑𝐌𝐈𝐍𝐄́𝐄* ⚡" });

    } catch (e) {
        console.error(e);
        await sock.sendMessage(jid, { text: "❌ Erreur lors de l'épuration." });
    }
}

module.exports = {
    name: "kickall",
    alias: ["purge", "clean"],
    execute: kickAll
};
