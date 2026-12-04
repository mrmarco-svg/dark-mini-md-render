const { getGroupContext } = require("../utils/helpers");
module.exports = { name: "open", alias: ["unmute", "ouvrir", "unlock"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg);
  if (!ctx) return;
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Je dois être **admin** pour réouvrir le groupe." }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Seuls les **admins** peuvent ouvrir le groupe." }, { quoted: msg });
  try { await sock.groupSettingUpdate(ctx.jid, "not_announcement"); await sock.sendMessage(ctx.jid, { text: "🔓 **GROUPE OUVERT**\nTous les membres peuvent maintenant envoyer des messages.\n> Powered by ©Mr Marco" }, { quoted: msg }); }
  catch (error) { console.error("Erreur Open Group:", error); await sock.sendMessage(ctx.jid, { text: "❌ Une erreur est survenue lors de l'ouverture." }, { quoted: msg }); }
} };
