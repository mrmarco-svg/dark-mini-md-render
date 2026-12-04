const { getGroupContext, getTargetJids } = require("../utils/helpers");
module.exports = { name: "demote", alias: ["low", "unadmin", "down"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg); if (!ctx) return;
  const target = getTargetJids(msg)[0];
  if (!target) return sock.sendMessage(ctx.jid, { text: "❌ Réponds à un message ou mentionne l'administrateur." }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Je dois être **admin** pour retirer un administrateur." }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Seuls les **admins** peuvent utiliser cette commande." }, { quoted: msg });
  try { await sock.groupParticipantsUpdate(ctx.jid, [target], "demote"); await sock.sendMessage(ctx.jid, { text: `✅ @${target.split("@")[0]} n'est plus **Administrateur**. \n > Powered by ©Mr Marco`, mentions: [target] }, { quoted: msg }); }
  catch (error) { console.error("Erreur Demote:", error); await sock.sendMessage(ctx.jid, { text: "❌ Impossible de retirer cet administrateur." }, { quoted: msg }); }
} };
