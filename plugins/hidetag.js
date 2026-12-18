const { getGroupContext, getQuotedContext, getQuotedMessage } = require("../utils/helpers");
const { error } = require("../utils/ui");

// Caractère invisible (zero-width space) pour cacher le texte
const INVISIBLE = "\u200B";

module.exports = {
    name: "hidetag",
    alias: ["ht"],
    category: "admin",
    permission: "admin",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        if (!jid?.endsWith("@g.us")) {
            return sock.sendMessage(
                jid,
                { text: error("Cette commande fonctionne uniquement dans un groupe.") },
                { quoted: msg }
            );
        }

        const context = await getGroupContext(sock, msg);
        if (!context?.isSenderAdmin || !context?.isBotAdmin) {
            return sock.sendMessage(
                jid,
                { text: error("Il faut être administrateur et le bot doit être administrateur.") },
                { quoted: msg }
            );
        }

        if (context.participants.length > 200) {
            return sock.sendMessage(
                jid,
                { text: error("Ce groupe contient trop de membres pour une mention massive.") },
                { quoted: msg }
            );
        }

        const participants = context.metadata.participants
            .map((p) => p.id)
            .filter(Boolean);

        const quoted = getQuotedMessage(msg);

        // ─── Cas 1 : message cité → forward silencieux avec mentions ────
        if (quoted) {
            const ctx = getQuotedContext(msg);

            const forwardKey = {
                remoteJid: ctx.remoteJid || jid,
                fromMe: Boolean(ctx.fromMe),
                id: ctx.stanzaId,
                participant: ctx.participant || undefined
            };

            try {
                await sock.sendMessage(jid, {
                    forward: { key: forwardKey, message: quoted },
                    contextInfo: {
                        mentionedJid: participants,
                        forwardingScore: 1,
                        isForwarded: true
                    }
                });
            } catch (forwardErr) {
                console.error("Erreur hidetag forward :", forwardErr.message);
                await sock.sendMessage(
                    jid,
                    { text: error("Impossible de transférer le message cité.") },
                    { quoted: msg }
                );
            }
            return;
        }

        // ─── Cas 2 : pas de message cité → texte invisible + mentions ────
        // Le texte envoyé est composé d'un caractère invisible (zero-width)
        // suivi éventuellement du texte fourni par l'utilisateur.
        // → Aucun contenu visible, mais tous les membres sont notifiés.
        const userText = (args || []).join(" ").trim();
        const hiddenText = INVISIBLE + userText;

        try {
            await sock.sendMessage(
                jid,
                {
                    text: hiddenText,
                    mentions: participants
                },
                { quoted: msg }
            );
        } catch (sendErr) {
            console.error("Erreur hidetag send :", sendErr.message);
            await sock.sendMessage(
                jid,
                { text: error("Impossible d’envoyer l’annonce.") },
                { quoted: msg }
            );
        }
    }
};
