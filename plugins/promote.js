const { getGroupContext, getTargetJids } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");
module.exports = { name: "promote", alias: ["up", "admin", "⬆"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg); if (!ctx) return sock.sendMessage(msg.key.remoteJid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
  const target = getTargetJids(msg)[0];
  if (!target) return sock.sendMessage(ctx.jid, { text: error("Réponds à un message ou mentionne l’utilisateur.") }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: error("Je dois être administrateur pour promouvoir quelqu’un.") }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: error("Seuls les administrateurs peuvent utiliser cette commande.") }, { quoted: msg });
  try { await sock.groupParticipantsUpdate(ctx.jid, [target], "promote"); await sock.sendMessage(ctx.jid, { text: panel("ADMINISTRATEUR", [`✓ @${target.split("@")[0]} a été promu.`]), mentions: [target] }, { quoted: msg }); }
  catch (errorObject) { console.error("Erreur Promote:", errorObject); await sock.sendMessage(ctx.jid, { text: error("Impossible de promouvoir cet utilisateur.") }, { quoted: msg }); }
} };
