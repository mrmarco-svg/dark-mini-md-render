const axios = require("axios");

module.exports = {
    name: "ai",
    alias: ["gpt", "ia", "bot", "ask"],
    category: "utils",
    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const query = args.join(" ");

        if (!query) {
            return sock.sendMessage(jid, { 
                text: "❌ *𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃* : Pose-moi une question !" 
            });
        }

        try {
            // Réaction réflexion
            await sock.sendMessage(jid, { react: { text: "🧠", key: msg.key } });

            // APPEL IA
            const aiRes = await axios.get(`https://api.vreden.my.id/api/gpt4?text=${encodeURIComponent(query)}`);
            const resText = aiRes.data.result;

            if (!resText) throw new Error("Réponse vide");

            // ENVOI TEXTE
            await sock.sendMessage(jid, {
                text: `> 🤖 *𝐀𝐈-𝐑𝐄𝐏𝐎𝐍𝐒𝐄*\n\n${resText}\n\n_Génération du vocal en cours..._`
            }, { quoted: msg });

            // Génération vocal (TTS)
            const shortText = resText.substring(0, 200);
            const ttsUrl = `https://api.vreden.my.id/api/tts?text=${encodeURIComponent(shortText)}&lang=fr`;

            await sock.sendMessage(jid, {
                audio: { url: ttsUrl },
                mimetype: "audio/mp4",
                ptt: true
            }, { quoted: msg });

        } catch (e) {
            console.error("Erreur IA :", e);
            await sock.sendMessage(jid, { 
                text: "❌ *Désolé*, je rencontre un problème technique." 
            });
        }
    }
};
