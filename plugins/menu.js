const os = require("os");
const { readConfig } = require("../utils/helpers");
const { stylizedChar } = require("../utils/stylize");

function stylizeLines(text) {
    return text
        .split("\n")
        .map((line) => stylizedChar(line))
        .join("\n");
}

function duration(ms) {
    const total = Math.floor(ms / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return `${hours}h ${minutes}m ${seconds}s`;
}

function section(title, icon, commands, prefix) {
    const rows = commands.map((command) => `┃ ${icon} ${prefix}${command}`);
    return [`╭─〔 ${title} 〕`, ...rows, "╰────────────────────"].join("\n");
}

module.exports = {
    name: "menu",
    alias: ["help"],
    category: "main",
    permission: "public",
    desc: "Affiche le menu complet",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;

        const currentConfig = readConfig();
        const prefix = currentConfig.prefixes?.[0] || "!";
        const dev = currentConfig.dev || "©Mr Marco";
        const version = currentConfig.version || "1.0.0";
        const logo = currentConfig.logo || null;

        const state = global.sessionStates?.get(sock.sessionId);
        const mode = state?.publicmode === true ? "public" : "privé";
        const pluginsCount = Object.keys(global.plugins || {}).length;
        const sessions = global.sessionStates ? global.sessionStates.size : 0;
        const uptime = duration(Date.now() - (global.startTime || Date.now()));
        const platform = `${os.platform()} · Node ${process.versions.node}`;

        const rawCaption = `
╭━━━━━━━━━━━━━━━━━━━━╮
┃   DARK-MINI-MD     ┃
┃  Centre de commandes ┃
╰━━━━━━━━━━━━━━━━━━━━╯

┌─ INFORMATIONS
│ • Propriétaire : ${dev}
│ • Version      : ${version}
│ • Mode         : ${mode}
│ • Sessions     : ${sessions}
│ • Plugins      : ${pluginsCount}
│ • Uptime       : ${uptime}
│ • Plateforme   : ${platform}
│ • Préfixe      : ${prefix}
└────────────────────

${section("COMMANDES PRINCIPALES", "◈", ["ping", "menu", "owner", "sessions"], prefix)}

${section("INFO", "▸", ["info", "info me", "info group"], prefix)}

${section("MUSIQUE ET VIDÉOS", "♫", ["play", "song", "lyrics", "tt", "fb", "ig", "youtub", "video"], prefix)}

${section("GROUPES", "◆", ["tagall", "hidetag", "kick", "kickall", "promote", "demote", "close", "open"], prefix)}

${section("OUTILS IA", "✦", ["ai", "gpt", "ask", "bot"], prefix)}

${section("CONFIGURATION", "⚙", ["public on", "public off", "private on", "private off", "reactstatus on", "reactstatus off"], prefix)}

${section("AUTRES OUTILS", "◇", ["sticker", "info", "viewonce", "vv", "vvp"], prefix)}

Tape ${prefix}menu pour afficher ce panneau.
© Mr Marco`;

        const caption = stylizeLines(rawCaption);

        if (logo) {
            try {
                await sock.sendMessage(jid, {
                    image: { url: logo },
                    caption
                }, { quoted: msg });
            } catch (mediaError) {
                console.warn("Logo menu indisponible, fallback texte :", mediaError.message);
                await sock.sendMessage(jid, { text: caption }, { quoted: msg });
            }
        } else {
            await sock.sendMessage(jid, { text: caption }, { quoted: msg });
        }
    }
};
