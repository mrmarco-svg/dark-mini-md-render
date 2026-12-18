const { getGroupContext } = require("./utils/helpers");

module.exports = (sock) => {
    sock.ev.on("messages.upsert", async ({ messages }) => {
        for (const msg of messages || []) {
            const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
            if (text !== "!debugadmin") continue;
            if (!msg.key.remoteJid?.endsWith("@g.us")) continue;

            const ctx = await getGroupContext(sock, msg);
            if (!ctx) return console.log("❌ Pas un groupe");

            console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
            console.log("sock.user.id        :", sock.user?.id);
            console.log("sock.user.lid       :", sock.user?.lid);
            console.log("msg.key.participant :", msg.key?.participant);
            console.log("msg.key.remoteJid   :", msg.key?.remoteJid);
            console.log("msg.key.fromMe      :", msg.key?.fromMe);
            console.log("───");
            console.log("ctx.isSenderAdmin   :", ctx.isSenderAdmin);
            console.log("ctx.isBotAdmin      :", ctx.isBotAdmin);
            console.log("───");
            console.log("senderParticipant   :", JSON.stringify(ctx.senderParticipant, null, 2));
            console.log("botParticipant      :", JSON.stringify(ctx.botParticipant, null, 2));
            console.log("───");
            console.log("3 premiers participants :");
            (ctx.participants || []).slice(0, 3).forEach((p, i) => {
                console.log(`  [${i}]`, JSON.stringify(p));
            });
            console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        }
    });
};
