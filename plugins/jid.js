const { readConfig } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

// Détection des liens
const GROUP_LINK_RE = /(?:https?:\/\/)?chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/i;
const CHANNEL_LINK_RE = /(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i;
const NEWSLETTER_LINK_RE = /(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i;

function detectLink(text) {
    let m = text.match(GROUP_LINK_RE);
    if (m) return { type: "group", code: m[1] };

    m = text.match(CHANNEL_LINK_RE);
    if (m) return { type: "channel", code: m[1] };

    return null;
}

module.exports = {
    name: "jid",
    alias: ["getjid"],
    category: "tools",
    permission: "public",
    desc: "Récupère le JID d'un groupe ou d'une chaîne depuis son lien",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const config = readConfig();

        const input = (args || []).join(" ").trim();

        if (!input) {
            return sock.sendMessage(
                jid,
                {
                    text: error(
                        "Envoie un lien WhatsApp.\n\n" +
                        "• Groupe  : https://chat.whatsapp.com/XXXX\n" +
                        "• Chaîne  : https://whatsapp.com/channel/XXXX"
                    )
                },
                { quoted: msg }
            );
        }

        const detected = detectLink(input);
        if (!detected) {
            return sock.sendMessage(
                jid,
                {
                    text: error(
                        "Lien invalide.\n\n" +
                        "Formats acceptés :\n" +
                        "• chat.whatsapp.com/…\n" +
                        "• whatsapp.com/channel/…"
                    )
                },
                { quoted: msg }
            );
        }

        // ─── Lien de groupe ────────────────────────────────────
        if (detected.type === "group") {
            try {
                const info = await sock.groupGetInviteInfo(detected.code);

                if (!info?.id) {
                    return sock.sendMessage(
                        jid,
                        { text: error("Groupe introuvable ou lien expiré.") },
                        { quoted: msg }
                    );
                }

                const lines = [
                    `Nom      : ${info.subject || "—"}`,
                    `JID      : ${info.id}`,
                    `Type     : groupe`,
                    `Code     : ${detected.code}`,
                    `Membres  : ${info.size || "—"}`,
                    `Owner    : ${info.owner || "—"}`
                ];

                if (info.desc) {
                    const desc = String(info.desc).slice(0, 100);
                    lines.push(`Desc     : ${desc}${info.desc.length > 100 ? "…" : ""}`);
                }

                return sock.sendMessage(
                    jid,
                    { text: panel("JID GROUPE", lines, config.dev || "© Mr Marco") },
                    { quoted: msg }
                );
            } catch (err) {
                console.error("Erreur jid groupe :", err);
                return sock.sendMessage(
                    jid,
                    { text: error(`Impossible de récupérer le groupe : ${err.message}`) },
                    { quoted: msg }
                );
            }
        }

        // ─── Lien de chaîne / newsletter ───────────────────────
        try {
            const info = await sock.newsletterMetadata("invite", detected.code);

            if (!info?.id) {
                return sock.sendMessage(
                    jid,
                    { text: error("Chaîne introuvable ou lien invalide.") },
                    { quoted: msg }
                );
            }

            const lines = [
                `Nom      : ${info.name || "—"}`,
                `JID      : ${info.id}`,
                `Type     : chaîne`,
                `Code     : ${detected.code}`
            ];

            if (info.subscribers !== undefined) {
                lines.push(`Abonnés  : ${info.subscribers}`);
            }
            if (info.verification) {
                lines.push(`Vérifié  : ${info.verification}`);
            }
            if (info.description) {
                const desc = String(info.description).slice(0, 100);
                lines.push(`Desc     : ${desc}${info.description.length > 100 ? "…" : ""}`);
            }

            return sock.sendMessage(
                jid,
                { text: panel("JID CHAÎNE", lines, config.dev || "© Mr Marco") },
                { quoted: msg }
            );
        } catch (err) {
            console.error("Erreur jid chaîne :", err);
            return sock.sendMessage(
                jid,
                { text: error(`Impossible de récupérer la chaîne : ${err.message}`) },
                { quoted: msg }
            );
        }
    }
};
