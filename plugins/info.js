const os = require("os");
const {
    readConfig,
    getGroupContext,
    getSenderJid,
    jidNumber,
    isSessionOwner,
    isAdmin
} = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

// ─── Formatage ────────────────────────────────────────────────
function formatDuration(ms) {
    if (!ms || ms < 0) return "—";
    const total = Math.floor(ms / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const parts = [];
    if (days) parts.push(`${days}j`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (seconds || !parts.length) parts.push(`${seconds}s`);
    return parts.join(" ");
}

function formatBytes(bytes) {
    if (!bytes) return "—";
    const units = ["o", "Ko", "Mo", "Go"];
    let value = bytes;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${value.toFixed(1)} ${units[i]}`;
}

function formatDate(timestampSeconds) {
    if (!timestampSeconds) return "—";
    const d = new Date(Number(timestampSeconds) * 1000);
    if (Number.isNaN(d.getTime())) return "—";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
}

function prettyPhone(value) {
    const digits = String(value || "").replace(/\D/g, "");
    if (!digits) return "—";
    if (digits.length === 11) {
        return `+${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)} ${digits.slice(9)}`;
    }
    return `+${digits}`;
}

// ─── Info BOT ─────────────────────────────────────────────────
function botInfo(sock, state, config) {
    const name = config.botName || "DARK-MINI-MD";
    const version = config.version || "—";
    const ownerNum = Array.isArray(config.owner) ? config.owner[0] : config.owner;
    const ownerLabel = config.dev || "—";
    const ownerLine = ownerNum
        ? `${ownerLabel} (${prettyPhone(ownerNum)})`
        : ownerLabel;
    const prefixes = (config.prefixes || []).join(" ");
    const modeLabel = state?.publicmode === true ? "public" : "privé";
    const connectionMode = String(state?.mode || config.connectionMode || "qr").toUpperCase();

    let status = "hors ligne";
    if (state?.connectedAt) status = "connecté";
    else if (state?.starting) status = "démarrage";
    else if (state?.socket) status = "connexion…";

    const uptime = formatDuration(Date.now() - (global.startTime || Date.now()));
    const pluginsCount = Object.keys(global.plugins || {}).length;
    const sessionsCount = global.sessionStates ? global.sessionStates.size : 0;

    const mem = process.memoryUsage();
    const ramLine = `${formatBytes(mem.heapUsed)} / ${formatBytes(mem.heapTotal)} (heap)`;

    const platform = `${os.platform()} ${os.arch()} · Node ${process.version}`;
    const cpus = os.cpus()?.length || 1;
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    const lines = [
        `🤖 Nom        : ${name}`,
        `📦 Version    : ${version}`,
        `👤 Owner      : ${ownerLine}`,
        `⚡ Préfixes   : ${prefixes || "—"}`,
        `🌍 Mode       : ${modeLabel}`,
        `🔗 Connexion  : ${connectionMode}`,
        `🟢 Statut     : ${status}`,
        `🕐 Uptime     : ${uptime}`,
        `🧩 Plugins    : ${pluginsCount}`,
        `📁 Sessions   : ${sessionsCount}`,
        `💾 RAM bot    : ${ramLine}`,
        `🖥️ Système    : ${platform}`,
        `⚙️ CPU/RAM    : ${cpus} cœur(s) · ${formatBytes(usedMem)} / ${formatBytes(totalMem)}`
    ];

    return panel("INFO BOT", lines, config.dev || "© Mr Marco");
}

// ─── Info GROUPE ──────────────────────────────────────────────
async function groupInfo(sock, msg, state, config) {
    const ctx = await getGroupContext(sock, msg);
    if (!ctx) return null;

    const meta = ctx.metadata || {};
    const participants = meta.participants || [];
    const admins = participants.filter((p) => isAdmin(p)).length;

    const name = meta.subject || "—";
    const creation = formatDate(meta.creation);
    const desc = String(meta.desc || "").trim();
    const descLine = desc
        ? (desc.length > 80 ? desc.slice(0, 80) + "…" : desc)
        : "—";
    const writeMode = meta.announce === true ? "admins uniquement" : "tous les membres";
    const infoMode = meta.restrict === true ? "admins uniquement" : "tous les membres";
    const senderRole = ctx.isSenderAdmin ? "🛡️ admin" : "👤 membre";
    const botRole = ctx.isBotAdmin ? "🛡️ admin" : "👤 membre";

    const lines = [
        `📛 Nom        : ${name}`,
        `🆔 JID        : ${ctx.jid}`,
        `👥 Membres    : ${participants.length}`,
        `🛡️ Admins     : ${admins}`,
        `📅 Créé       : ${creation}`,
        `✏️ Écriture   : ${writeMode}`,
        `📝 Infos      : ${infoMode}`,
        `📄 Desc       : ${descLine}`,
        `—`,
        `👤 Toi        : ${senderRole}`,
        `🤖 Bot        : ${botRole}`
    ];

    return panel("INFO GROUPE", lines, config.dev || "© Mr Marco");
}

// ─── Info TOI ─────────────────────────────────────────────────
async function userInfo(sock, msg, state, config) {
    const sender = getSenderJid(msg);
    const number = jidNumber(sender);
    const name = msg.pushName || (number ? `+${number}` : "—");
    const owner = isSessionOwner(msg, state);

    let adminLine = "";
    try {
        const ctx = await getGroupContext(sock, msg);
        if (ctx) {
            adminLine = `🛡️ Admin      : ${ctx.isSenderAdmin ? "oui" : "non"}`;
        }
    } catch {
        // ignore
    }

    const lines = [
        `👤 Nom        : ${name}`,
        `🆔 JID        : ${sender || "—"}`,
        `📱 Numéro     : ${number ? prettyPhone(number) : "—"}`,
        `👑 Owner bot  : ${owner ? "oui" : "non"}`
    ];
    if (adminLine) lines.push(adminLine);

    return panel("INFO TOI", lines, config.dev || "© Mr Marco");
}

// ─── Plugin ───────────────────────────────────────────────────
module.exports = {
    name: "info",
    alias: ["i", "infos"],
    category: "main",
    permission: "public",
    desc: "Affiche les informations du bot, du groupe ou de l'utilisateur",

    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const state = global.sessionStates?.get(sock.sessionId);
        const config = readConfig();
        const arg = String((args || [])[0] || "").toLowerCase();

        try {
            // .info group | .info groupe | .info g
            if (arg === "group" || arg === "groupe" || arg === "g") {
                const text = await groupInfo(sock, msg, state, config);
                if (!text) {
                    return sock.sendMessage(
                        jid,
                        { text: error("Cette commande fonctionne uniquement dans un groupe.") },
                        { quoted: msg }
                    );
                }
                return sock.sendMessage(jid, { text }, { quoted: msg });
            }

            // .info me | .info moi | .info user
            if (arg === "me" || arg === "moi" || arg === "user") {
                const text = await userInfo(sock, msg, state, config);
                return sock.sendMessage(jid, { text }, { quoted: msg });
            }

            // .info  →  infos du bot uniquement (défaut)
            return sock.sendMessage(
                jid,
                { text: botInfo(sock, state, config) },
                { quoted: msg }
            );
        } catch (err) {
            console.error("Erreur info :", err);
            return sock.sendMessage(
                jid,
                { text: error("Impossible de récupérer les informations.") },
                { quoted: msg }
            );
        }
    }
};
