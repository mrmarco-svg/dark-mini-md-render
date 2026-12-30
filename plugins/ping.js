const { readConfig } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "ping",
    alias: ["speed"],
    category: "main",
    permission: "public",
    desc: "Vérifie la vitesse du bot",

    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const config = readConfig();
        const delay = (ms) => new Promise(r => setTimeout(r, ms));
        const buildCaption = (lines) => panel("PING", lines);
        const logo = config.logo || null;

        try {
            const startTime = Date.now();
            const initialCaption = buildCaption(["… Mesure de la latence"]);

            // ✅ Envoi initial avec { url: logo } (comme menu) → image propre
            const sent = logo
                ? await sock.sendMessage(jid, { image: { url: logo }, caption: initialCaption })
                : await sock.sendMessage(jid, { text: initialCaption });

            const ping = Date.now() - startTime;
            const isImage = Boolean(sent?.message?.imageMessage);

            const steps = [
                ["… Mesure de la latence", `📡 Latence brute : ${ping} ms`],
                ["… Mesure de la latence", `📡 Latence brute : ${ping} ms`, "⚙️ Vérification de l'état..."],
                [`✓ Latence : ${ping} ms`, "État : opérationnel"]
            ];

            for (let i = 0; i < steps.length; i++) {
                await delay(400);
                try {
                    const caption = buildCaption(steps[i]);
                    if (isImage && logo) {
                        // ✅ Édition d'image : on repasse { url: logo } + caption
                        await sock.sendMessage(jid, {
                            image: { url: logo },
                            caption,
                            edit: sent.key
                        });
                    } else {
                        await sock.sendMessage(jid, { text: caption, edit: sent.key });
                    }
                } catch (editErr) {
                    console.warn(`Ping edit ${i + 1}/3 échoué :`, editErr.message);
                }
            }
        } catch (errorObject) {
            console.error("Erreur ping :", errorObject);
            await sock.sendMessage(
                jid,
                { text: error("Impossible de mesurer la latence.") },
                { quoted: msg }
            ).catch(() => {});
        }
    }
};
