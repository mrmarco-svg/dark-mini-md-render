const { readConfig, extractText, isSessionOwner } = require("../utils/helpers");

// 🎯 Map des commandes → réaction spécifique
// Ajoute/modifie librement ici
const COMMAND_REACTIONS = {
    menu: "📋",
    help: "❓",
    ping: "🏓",
    owner: "👤",
    support: "🆘",
    sticker: "🖼️",
    image: "🖼️",
    video: "🎬",
    audio: "🎵",
    song: "🎵",
    play: "▶️",
    download: "📥",
    dl: "📥",
    instagram: "📸",
    tiktok: "🎵",
    facebook: "📘",
    ai: "🤖",
    gpt: "🤖",
    chat: "💬",
    groupe: "👥",
    group: "👥",
    tagall: "📢",
    kick: "🚫",
    add: "➕",
    promote: "⬆️",
    demote: "⬇️",
    welcome: "👋",
    goodbye: "👋",
    admin: "🛡️",
    settings: "⚙️",
    config: "⚙️",
    restart: "🔄",
    reload: "🔄",
    info: "ℹ️",
    about: "ℹ️",
    time: "🕐",
    meteo: "🌤️"
};

const DEFAULT_REACTION = "✨"; // réaction si commande inconnue

module.exports = (sock) => {
    sock.ev.on("messages.upsert", async ({ messages }) => {
        try {
            for (const msg of messages || []) {
                if (!msg?.message) continue;

                const config = readConfig();
                const state = global.sessionStates?.get(sock.sessionId);
                const isOwner = isSessionOwner(msg, state);

                // Ignore les messages du bot sauf ceux de l'owner
                if (msg.key.fromMe && !isOwner) continue;

                // Mode privé : seul l'owner déclenche
                const privateMode = state?.publicmode !== true;
                if (privateMode && !isOwner) continue;

                // Désactivation possible via state.reactmessage
                if (state?.reactmessage === false) continue;

                const texte = (extractText(msg) || "").trim();
                if (!texte) continue;

                // Vérifie qu'il commence par un préfixe configuré
                const prefixes = Array.isArray(config.prefixes) ? config.prefixes : [];
                const usedPrefix = prefixes.find((p) => p && texte.startsWith(p));
                if (!usedPrefix) continue;

                // Extrait le nom de la commande (1er mot après le préfixe)
                const tokens = texte
                    .slice(usedPrefix.length)
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean);

                const requested = (tokens.shift() || "").toLowerCase();
                if (!requested) continue; // préfixe seul, sans commande → skip

                // Choisit la réaction (spécifique si connue, sinon défaut)
                const reaction = COMMAND_REACTIONS[requested] || DEFAULT_REACTION;
                const isKnown = Object.hasOwn(COMMAND_REACTIONS, requested);

                try {
                    await sock.sendMessage(msg.key.remoteJid, {
                        react: { text: reaction, key: msg.key }
                    });
                    console.log(
                        `${isKnown ? "🎯" : "✨"} Réaction ${reaction} → ${requested} | ${texte}`
                    );
                } catch (reactErr) {
                    console.error("❌ Erreur envoi réaction :", reactErr.message);
                }
            }
        } catch (err) {
            console.error("❌ Erreur reactMessage :", err.message);
        }
    });
};
