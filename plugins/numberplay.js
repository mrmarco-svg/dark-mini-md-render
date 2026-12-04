const axios = require("axios");

async function execute(sock, msg) {
    const jid = msg.key.remoteJid;
    const text =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        "";

    const playKey = `${sock.sessionId || "main"}:${jid}`;
    if (!global.tempPlay || !global.tempPlay[playKey]) return;

    const data = global.tempPlay[playKey];

    try {

        // AUDIO
        if (text === "1") {

            await sock.sendMessage(jid, { react: { text: "🎧", key: msg.key } });

            await sock.sendMessage(jid, {
                text: `⏳ _Préparation de l'audio : ${data.title}_`
            });

            const res = await axios.get(
                `https://api.vreden.my.id/api/ytmp3?url=${encodeURIComponent(data.url)}`
            );

            if (res.data && res.data.result) {
                await sock.sendMessage(
                    jid,
                    {
                        audio: { url: res.data.result.downloadUrl },
                        mimetype: "audio/mp4",
                        fileName: `${data.title}.mp3`,
                        ptt: false
                    },
                    { quoted: msg }
                );

                delete global.tempPlay[playKey];
            }
        }

        // VIDEO
        else if (text === "2") {

            await sock.sendMessage(jid, { react: { text: "🎬", key: msg.key } });

            await sock.sendMessage(jid, {
                text: `⏳ _Préparation de la vidéo : ${data.title}_`
            });

            const res = await axios.get(
                `https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(data.url)}`
            );

            if (res.data && res.data.result) {
                await sock.sendMessage(
                    jid,
                    {
                        video: { url: res.data.result.downloadUrl },
                        caption: `🎥 *𝐓𝐢𝐭𝐫𝐞* : ${data.title}\n\nPowered by ©Mr Marco`
                    },
                    { quoted: msg }
                );

                delete global.tempPlay[playKey];
            }
        }

    } catch (e) {

        console.error("Erreur NumberPlay :", e);

        await sock.sendMessage(jid, {
            text: "❌ Erreur API ou lien expiré."
        });

        delete global.tempPlay[playKey];
    }
}

module.exports = {
    name: "numberplay",
    execute
};
