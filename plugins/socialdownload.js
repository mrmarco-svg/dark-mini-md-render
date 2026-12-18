const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");
const { extractText } = require("../utils/helpers");

const URL_PATTERN = /https?:\/\/[^\s<>]+/i;

const HOSTS = {
    tiktok: ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
    facebook: ["facebook.com", "fb.watch", "m.facebook.com"],
    instagram: ["instagram.com"]
};

const LABELS = {
    tiktok: "TikTok",
    facebook: "Facebook",
    instagram: "Instagram"
};

// Détecte le type de réseau depuis le TEXTE de la commande (pas msg.command)
// → indépendant du dispatcher, cohérent avec viewonce.js
function getType(msg) {
    const text = (extractText(msg) || "").trim().toLowerCase();
    const withoutPrefix = text.replace(/^[!./#]+/, "");
    const firstToken = withoutPrefix.split(/\s+/)[0] || "";

    if (firstToken === "tt" || firstToken === "tiktok") return "tiktok";
    if (firstToken === "fb" || firstToken === "facebook") return "facebook";
    return "instagram"; // ig, instagram, socialdownload, défaut
}

function getUrl(args) {
    const text = (args || []).join(" ").trim();
    const match = text.match(URL_PATTERN);
    return match ? match[0].replace(/[),.!?]+$/, "") : "";
}

function matchesHost(url, type) {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
        const allowed = HOSTS[type] || [];
        return allowed.some((h) =>
            hostname === h || hostname.endsWith(`.${h}`)
        );
    } catch {
        return false;
    }
}

module.exports = {
    name: "socialdownload",
    alias: ["ig", "instagram"],
    category: "downloader",
    permission: "public",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const type = getType(msg);
        const network = LABELS[type];
        const url = getUrl(args);
        const shortcut = type === "tiktok" ? "tt" : type === "facebook" ? "fb" : "ig";

        if (!url) {
            return sock.sendMessage(
                jid,
                { text: error(`Envoie un lien ${network} après la commande. Exemple : .${shortcut} https://...`) },
                { quoted: msg }
            );
        }

        if (!matchesHost(url, type)) {
            return sock.sendMessage(
                jid,
                { text: error(`Le lien ne semble pas être un lien ${network} valide.`) },
                { quoted: msg }
            );
        }

        try {
            await sock.sendMessage(jid, { react: { text: "⏳", key: msg.key } });
            await sock.sendMessage(
                jid,
                { text: progress(`Téléchargement ${network} via MARCO-XMD`) },
                { quoted: msg }
            );

            const result = await downloadVideo(url, "mp4");
            if (!result?.downloadUrl) {
                throw new Error("URL de téléchargement absente");
            }

            const title = String(
                result.title || result.video?.title || `${network} vidéo`
            ).slice(0, 120);

            await sock.sendMessage(
                jid,
                {
                    video: { url: result.downloadUrl },
                    mimetype: "video/mp4",
                    caption: panel(
                        "TÉLÉCHARGEMENT TERMINÉ",
                        [`✓ ${title}`, "Format : MP4"],
                        "Source : MARCO-XMD"
                    )
                },
                { quoted: msg }
            );
        } catch (errorObject) {
            console.error(`Erreur téléchargement ${type} MARCO-XMD :`, errorObject.message);
            await sock.sendMessage(
                jid,
                { text: error(`Le téléchargement ${network} a échoué : ${errorObject.message}`) },
                { quoted: msg }
            );
        }
    }
};
