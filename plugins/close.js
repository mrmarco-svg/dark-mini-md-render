const { getGroupContext } = require("../utils/helpers");
module.exports = { name: "close", alias: ["mute", "lock", "fermer"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg);
  if (!ctx) return;
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Erreur : Je dois être **admin** du groupe pour modifier les paramètres." }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Seuls les **administrateurs** peuvent utiliser cette commande." }, { quoted: msg });
  try {
    await sock.groupSettingUpdate(ctx.jid, "announcement");
    await sock.sendMessage(ctx.jid, { text: "🔒 **GROUPE FERMÉ**\nSeuls les administrateurs peuvent désormais envoyer des messages.\n > Powered by ©Mr Marco" }, { quoted: msg });
  } catch (error) { console.error("Erreur Close Group:", error); await sock.sendMessage(ctx.jid, { text: "❌ Impossible de fermer le groupe. Vérifiez mes permissions." }, { quoted: msg }); }
} };
