const { readConfig, extractText, isGlobalOwner, isSessionOwner, authorizeCommand } = require("../utils/helpers");

module.exports = (sock) => {
  sock.ev.on("messages.upsert", async ({ messages }) => {
    try {
      for (const msg of messages || []) {
        if (!msg?.message) continue;
        const config = readConfig();
        const state = global.sessionStates?.get(sock.sessionId);
        const isOwner = isGlobalOwner(msg, config) || isSessionOwner(msg, state);
        if (msg.key.fromMe && !isOwner) continue;
        const privateMode = config.publicmode === false;
        if (privateMode && !isOwner) continue;

        const texte = extractText(msg).trim();
        if (!texte) continue;

        const usedPrefix = (config.prefixes || []).find(p => texte.startsWith(p));
        if (!usedPrefix) continue;
        const tokens = texte.slice(usedPrefix.length).trim().split(/\s+/).filter(Boolean);
        const requested = (tokens.shift() || "").toLowerCase();
        const plugins = global.plugins || {};
        const command = plugins[requested]
          ? requested
          : Object.entries(plugins).find(([, plugin]) => plugin?.alias?.map(alias => alias.toLowerCase()).includes(requested))?.[0];
        const plugin = command ? plugins[command] : null;
        if (!plugin) continue;
        const authorization = await authorizeCommand(sock, msg, state, plugin, config);
        if (!authorization.allowed) continue;

      const reactions = ["⚡", "💯", "❤️", "✨"];
      const reaction = reactions[Math.floor(Math.random() * reactions.length)];

      await sock.sendMessage(msg.key.remoteJid, {
        react: { text: reaction, key: msg.key }
      });

      console.log(`Réaction envoyée pour message : ${texte}`);
      }
    } catch (err) {
      console.error("Erreur reactMessage:", err);
    }
  });
};
