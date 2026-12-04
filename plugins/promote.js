const { getGroupContext, getTargetJids } = require("../utils/helpers");
module.exports = { name: "promote", alias: ["up", "admin", "⬆"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg); if (!ctx) return;
  const target = getTargetJids(msg)[0];
  if (!target) return sock.sendMessage(ctx.jid, { text: "❌ Réponds à un message ou mentionne l'utilisateur." }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Je dois être **admin** pour promouvoir quelqu'un." }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Seuls les **admins** peuvent utiliser cette commande." }, { quoted: msg });
  try { await sock.groupParticipantsUpdate(ctx.jid, [target], "promote"); await sock.sendMessage(ctx.jid, { text: `✅ @${target.split("@")[0]} a été promu **Administrateur**. \n > Powered by ©Mr Marco`, mentions: [target] }, { quoted: msg }); }
  catch (error) { console.error("Erreur Promote:", error); await sock.sendMessage(ctx.jid, { text: "❌ Impossible de promouvoir cet utilisateur." }, { quoted: msg }); }
} };
