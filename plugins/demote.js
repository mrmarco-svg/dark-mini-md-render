const { getGroupContext, getTargetJids } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");
module.exports = { name: "demote", alias: ["low", "unadmin", "down"], category: "admin", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg); if (!ctx) return sock.sendMessage(msg.key.remoteJid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
  const target = getTargetJids(msg)[0];
  if (!target) return sock.sendMessage(ctx.jid, { text: error("Réponds à un message ou mentionne l’administrateur.") }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: error("Je dois être administrateur pour retirer un administrateur.") }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: error("Seuls les administrateurs peuvent utiliser cette commande.") }, { quoted: msg });
  try { await sock.groupParticipantsUpdate(ctx.jid, [target], "demote"); await sock.sendMessage(ctx.jid, { text: panel("ADMINISTRATEUR RETIRÉ", [`✓ @${target.split("@")[0]} n’est plus administrateur.`]), mentions: [target] }, { quoted: msg }); }
  catch (errorObject) { console.error("Erreur Demote:", errorObject); await sock.sendMessage(ctx.jid, { text: error("Impossible de retirer cet administrateur.") }, { quoted: msg }); }
} };
