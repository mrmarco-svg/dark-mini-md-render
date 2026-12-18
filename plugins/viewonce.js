let baileys;
const baileysReady = import("@whiskeysockets/baileys").then((mod) => {
    baileys = mod;
});

const { error } = require("../utils/ui");
const { getQuotedContext, getQuotedMessage, extractText } = require("../utils/helpers");
const { getCachedViewOnce } = require("../utils/viewonceCache");

const CAPTION = "> Dark-Mini-MD\n> ©Mr Marco";

function clearViewOnce(obj) {
    if (typeof obj !== "object" || obj === null) return;
    for (const key in obj) {
        if (key === "viewOnce" && typeof obj[key] === "boolean") {
            obj[key] = false;
        } else if (typeof obj[key] === "object") {
            clearViewOnce(obj[key]);
        }
    }
}

function isPrivateMode(msg) {
    if (String(msg.command || "").toLowerCase() === "vvp") return true;
    const text = (extractText(msg) || "").trim().toLowerCase();
    return /\bvvp\b/.test(text);
}

module.exports = {
    name: "viewonce",
    alias: ["vv", "v", "vvp"],
    permission: "public",
    category: "tools",
    desc: "Récupère un média en vue unique",

    async execute(sock, msg) {
        await baileysReady;

        const jid = msg.key.remoteJid;
        const privateMode = isPrivateMode(msg);
        const destination = privateMode
            ? (msg.key.participant || msg.key.remoteJid)
            : jid;
        const destinationOptions = destination === jid ? { quoted: msg } : {};

        const quotedMessage = getQuotedMessage(msg);
        const quotedCtx = getQuotedContext(msg);
        const stanzaId = quotedCtx.stanzaId;

        if (!quotedMessage || !stanzaId) {
            if (!privateMode) {
                await sock.sendMessage(
                    jid,
                    { text: error("Réponds à un message Vue Unique.") },
                    { quoted: msg }
                );
            }
            return;
        }

        // 📦 Récupère depuis le cache 48h
        const cached = getCachedViewOnce(stanzaId);

        if (!cached) {
            if (!privateMode) {
                await sock.sendMessage(
                    jid,
                    {
                        text: error(
                            "Média Vue Unique introuvable.\n\n" +
                            "Causes possibles :\n" +
                            "• Message reçu il y a plus de 48h\n" +
                            "• Bot redémarré depuis l’envoi du message\n" +
                            "• Message envoyé avant le démarrage du bot"
                        )
                    },
                    { quoted: msg }
                );
            }
            return;
        }

        const content = { ...cached.message };
        clearViewOnce(content);

        const wamessage = {
            key: cached.key,
            message: content
        };

        let buffer;
        try {
            buffer = await baileys.downloadMediaMessage(
                wamessage,
                "buffer",
                {},
                { reuploadRequest: sock.updateMediaMessage }
            );
        } catch (err) {
            console.error("Erreur téléchargement ViewOnce :", err);
            if (!privateMode) {
                await sock.sendMessage(
                    jid,
                    { text: error("Impossible de récupérer ce média Vue Unique.") },
                    { quoted: msg }
                );
            }
            return;
        }

        if (!buffer) {
            if (!privateMode) {
                await sock.sendMessage(
                    jid,
                    { text: error("Média Vue Unique vide.") },
                    { quoted: msg }
                );
            }
            return;
        }

        try {
            if (cached.type === "imageMessage") {
                await sock.sendMessage(
                    destination,
                    { image: buffer, caption: CAPTION },
                    destinationOptions
                );
            } else if (cached.type === "videoMessage") {
                await sock.sendMessage(
                    destination,
                    { video: buffer, caption: CAPTION },
                    destinationOptions
                );
            } else {
                const media = cached.message[`${cached.type}`];
                await sock.sendMessage(
                    destination,
                    {
                        audio: buffer,
                        mimetype: media?.mimetype || "audio/mp4",
                        ptt: media?.ptt === true
                    },
                    destinationOptions
                );
            }
        } catch (sendErr) {
            console.error("Erreur envoi ViewOnce :", sendErr);
            if (!privateMode) {
                await sock.sendMessage(
                    jid,
                    { text: error("Erreur lors de l’envoi du média Vue Unique.") },
                    { quoted: msg }
                );
            }
        }
    }
};
