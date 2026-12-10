const config = require("../config.json");
const os = require("os");
const { readConfig } = require("../utils/helpers");
const platform = `${os.platform()} / Node.js ${process.version}`;
module.exports = {
    name: "menu",
    alias: ["help"],
    category: "main",
    desc: "Affiche le menu complet",
    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;

// --- Lecture de la config pour les boutons ON/OFF ---
        const currentConfig = readConfig();
        const etatWelcome = currentConfig.welcome ? "🟢 ON" : "🔴 OFF";
        const etatStatus = currentConfig.reactstatus ? "🟢 ON" : "🔴 OFF";

        // --- Infos dynamiques ---
        const dev = config.dev //|| "©Mr Marco";
        const prefix = config.prefixes[0] // || "!";
        const version = config.version //|| "1.0.0";
        const mode = config.mode //|| "public";

        const startTime = global.startTime || Date.now();
        const uptime = Date.now() - startTime;
        const hours = Math.floor(uptime / 3600000);
        const minutes = Math.floor((uptime % 3600000) / 60000);
        const seconds = Math.floor((uptime % 60000) / 1000);

        const pluginsCount = Object.keys(global.plugins || {}).length;
        const sessionCount = Array.isArray(currentConfig.sessions) ? currentConfig.sessions.length : 1;
        const sessionId = msg.sessionId || "main";
        const connectionMode = currentConfig.connectionMode || "qr";

        // --- Sections du menu ---
        const utils = ["Ai", "Ping", "Menu", "Info", "Sessions", "Marco", "owner"];
        const downloads = ["Tiktok", "Youtub", "Play", "Song", "lyrics", "Facebook"];
        const groupMenu = ["Tag", "Hidetag", "Tagall", "Antilink", "kick", "kickall", "purge", "Mute", "Unmute", "Promote", "Demote", "stickers", "viewonce"];
        const aiMenu = ["gpt", "ai", "bot","ask"]

          function buildMenuSection(arr) {
              return arr.map(cmd => `> ┃ ➪ 🇭🇹!${cmd}`).join("\n") + "\n";
}

        const caption =
`> ╭━━〔🇭🇹 𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 🇭🇹〕━━⬣
> ┃➪🇭🇹  🤖 Owner: ${dev}
> ┃ ➪🇭🇹 📜 Plugins: ${pluginsCount}
> ┃➪ 🇭🇹 ⏱️ Uptime: ${hours}h ${minutes}m ${seconds}s
> ┃➪ 🇭🇹 📡 Baileys: Multi-Device
> ┃➪ 🇭🇹 ☁️ Platform: ${os.platform()} / Node.js
> ┃ ➪🇭🇹 📦 Prefix: [ ${prefix} ]
> ┃ ➪🇭🇹 ⚙️ Mode: ${mode}
> ┃ ➪🇭🇹 🏷️ Version: ${version}
> ╰━━━━━━━━━━━━━━━━━━━━━⬣
> ╭━━━━━━━〔 *𝐔𝐓𝐈𝐋𝐒* 〕━━━━━━⬣
${buildMenuSection(utils)}> ╰━━━━━━━━━━━━━━━━━━━⬣
> ╭━━━━━━━━━━━━━━━━⬣
> ┃ ⚙️ *𝐂𝐎𝐍𝐅𝐈𝐆𝐔𝐑𝐀𝐓𝐈𝐎𝐍*
> ┣━━━━━━━━━━━━━━━━⬣
> ┃ 📢 *Welcome* : ${etatWelcome}
> ┃ 👀 *Auto-Status* : ${etatStatus}
> ╰━━━━━━━━━━━━━━━━⬣
> ╭━━━〔*𝐃𝐎𝐖𝐍𝐋𝐎𝐀𝐃𝐒*〕━━━⬣
${buildMenuSection(downloads)}> ╰━━━━━━━━━━━━━━━━━━━⬣
> ╭━━━〔*𝐆𝐑𝐎𝐔𝐏 𝐌𝐄𝐍𝐔*〕━━━⬣
${buildMenuSection(groupMenu)}> ╰━━━━━━━━━━━━━━━━━━━⬣
> ╭━━━〔 *𝐀𝐈 𝐌𝐄𝐍𝐔* 〕━━━⬣
${buildMenuSection(aiMenu)}> ╰━━━━━━━━━━━━━━━━━━━⬣

> 𝐁𝐲 ©Mr Marco`;

        try {
            await sock.sendMessage(jid, {
                image: { url: config.logo },
                caption: caption
            });
        } catch (mediaError) {
            console.warn("Logo menu indisponible, fallback texte :", mediaError.message);
            await sock.sendMessage(jid, { text: caption });
        }
// Appel automatique du bouton Owner (si présent)
        try {
            await require("../event/boutons")(sock, jid, msg);
        } catch (e) {}
    }
};
