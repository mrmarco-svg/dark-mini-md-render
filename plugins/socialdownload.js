const { downloadVideo } = require("../utils/marco-xmd");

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
    const url = getUrl(args);

    if (!url) {
        return sock.sendMessage(jid, { text: `❌ Envoie un lien ${type === "tiktok" ? "TikTok" : type === "facebook" ? "Facebook" : "Instagram"} après la commande.\nExemple : .${type === "tiktok" ? "tt" : type === "facebook" ? "fb" : "ig"} https://...` }, { quoted: msg });
    }
    if (!matchesHost(url, type)) {
        return sock.sendMessage(jid, { text: `❌ Le lien ne semble pas être un lien ${type === "tiktok" ? "TikTok" : type === "facebook" ? "Facebook" : "Instagram"} valide.` }, { quoted: msg });
    }

    try {
        await sock.sendMessage(jid, { react: { text: "⏳", key: msg.key } });
        await sock.sendMessage(jid, { text: "⏳ Téléchargement vidéo en cours via MARCO-XMD..." }, { quoted: msg });
        const result = await downloadVideo(url, "mp4");
        const title = String(result.title || result.video?.title || "Vidéo").slice(0, 120);
        if (!result.downloadUrl) throw new Error("URL vidéo absente de la réponse MARCO-XMD");
        await sock.sendMessage(jid, {
            video: { url: result.downloadUrl },
            caption: `🎥 *${title}*\n\nTéléchargé via MARCO-XMD • ©Mr Marco`
        }, { quoted: msg });
    } catch (error) {
        console.error(`Erreur téléchargement ${type} MARCO-XMD :`, error.message);
        await sock.sendMessage(jid, { text: "❌ Le téléchargement a échoué. Vérifie que le lien est public, puis réessaie." }, { quoted: msg });
    }
}

module.exports = {
    name: "socialdownload",
    alias: ["tt", "tiktok", "fb", "facebook", "ig", "instagram"],
    execute
};
