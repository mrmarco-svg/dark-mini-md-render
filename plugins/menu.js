const config = require("../config.json");
const os = require("os");
const { readConfig } = require("../utils/helpers");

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
    desc: "Affiche le menu complet",
    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const currentConfig = readConfig();
        const prefix = currentConfig.prefixes?.[0] || "!";
        const dev = config.dev || "©Mr Marco";
        const version = config.version || "1.0.0";
        const mode = currentConfig.publicmode === false ? "privé" : "public";
        const pluginsCount = Object.keys(global.plugins || {}).length;
        const sessions = global.sessionStates ? global.sessionStates.size : 0;
        const uptime = duration(Date.now() - (global.startTime || Date.now()));
        const platform = `${os.platform()} · Node ${process.versions.node}`;

        const caption = `
╭━━━━━━━━━━━━━━━━━━━━╮
┃   DARK-MINI-MD     ┃
┃  Centre de commandes┃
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

${section("MUSIQUE ET VIDÉOS", "♫", ["play", "song", "lyrics", "tt", "fb", "ig"], prefix)}

${section("GROUPES", "◆", ["tagall", "hidetag", "antilink", "kick", "promote", "demote", "mute", "unmute"], prefix)}

        ${section("OUTILS IA", "✦", ["ai", "gpt", "ask", "bot"], prefix)}

${section("CONFIGURATION", "⚙", ["public on", "public off", "private on", "private off", "reactstatus on", "reactstatus off"], prefix)}

${section("AUTRES OUTILS", "◇", ["sticker", "info", "viewonce"], prefix)}

Tape ${prefix}menu pour afficher ce panneau.
© Mr Marco`;

        try {
            await sock.sendMessage(jid, { image: { url: config.logo }, caption }, { quoted: msg });
        } catch (mediaError) {
            console.warn("Logo menu indisponible, fallback texte :", mediaError.message);
            await sock.sendMessage(jid, { text: caption }, { quoted: msg });
        }

        try {
            await require("../event/boutons")(sock, jid, msg);
        } catch (error) {
            console.warn("Bouton Owner indisponible :", error.message);
        }
    }
};
