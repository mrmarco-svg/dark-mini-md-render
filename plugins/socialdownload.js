const { downloadVideo } = require("../utils/marco-xmd");
const { panel, error, progress } = require("../utils/ui");

const URL_PATTERN = /https?:\/\/[^\s<>]+/i;
const HOSTS = {
    tiktok: ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
    facebook: ["facebook.com", "fb.watch", "m.facebook.com", "www.facebook.com"],
    instagram: ["instagram.com", "www.instagram.com"]
};

function getUrl(args) {
    const match = args.join(" ").match(URL_PATTERN);
    return match ? match[0].replace(/[),.!?]+$/, "") : "";
}

function label(type) {
    return type === "tiktok" ? "TikTok" : type === "facebook" ? "Facebook" : "Instagram";
}

function matchesHost(url, type) {
    try {
        const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
        return HOSTS[type].some((allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`));
    } catch {
        return false;
    }
}

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const command = String(msg.command || "").toLowerCase();
    const type = command === "tt" || command === "tiktok" ? "tiktok" : command === "fb" || command === "facebook" ? "facebook" : "instagram";
    const network = label(type);
    const url = getUrl(args);
    const shortcut = type === "tiktok" ? "tt" : type === "facebook" ? "fb" : "ig";

    if (!url) return sock.sendMessage(jid, { text: error(`Envoie un lien ${network} après la commande. Exemple : .${shortcut} https://...`) }, { quoted: msg });
    if (!matchesHost(url, type)) return sock.sendMessage(jid, { text: error(`Le lien ne semble pas être un lien ${network} valide.`) }, { quoted: msg });

    try {
        await sock.sendMessage(jid, { react: { text: "⏳", key: msg.key } });
        await sock.sendMessage(jid, { text: progress(`Téléchargement ${network} via MARCO-XMD`) }, { quoted: msg });
        const result = await downloadVideo(url, "mp4");
        const title = String(result.title || result.video?.title || `${network} vidéo`).slice(0, 120);
        await sock.sendMessage(jid, { video: { url: result.downloadUrl }, mimetype: "video/mp4", caption: panel("TÉLÉCHARGEMENT TERMINÉ", [`✓ ${title}`, "Format : MP4"], "Source : MARCO-XMD") }, { quoted: msg });
    } catch (errorObject) {
        console.error(`Erreur téléchargement ${type} MARCO-XMD :`, errorObject.message);
        await sock.sendMessage(jid, { text: error(`Le téléchargement ${network} a échoué : ${errorObject.message}`) }, { quoted: msg });
    }
}

module.exports = { name: "socialdownload", alias: ["tt", "tiktok", "fb", "facebook", "ig", "instagram"], execute };
