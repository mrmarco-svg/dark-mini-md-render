const { getGroupContext, getTargetJids, isProtectedParticipant, readConfig } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = { name: "kick", alias: ["remove"], category: "group", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg);
  if (!ctx) return sock.sendMessage(msg.key.remoteJid, { text: error("Cette commande fonctionne uniquement dans un groupe.") }, { quoted: msg });
  const targets = getTargetJids(msg);
  if (!targets.length) return sock.sendMessage(ctx.jid, { text: error("Réponds à un message ou mentionne la personne à retirer.") }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: error("Je dois être administrateur pour retirer un membre.") }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: error("Seuls les administrateurs peuvent utiliser cette commande.") }, { quoted: msg });
  const state = global.sessionStates?.get(sock.sessionId);
  if (targets.some((target) => isProtectedParticipant(target, state, readConfig(), sock))) return sock.sendMessage(ctx.jid, { text: error("Cette identité est protégée et ne peut pas être expulsée.") }, { quoted: msg });
  try {
    await sock.groupParticipantsUpdate(ctx.jid, targets, "remove");
    await sock.sendMessage(ctx.jid, { text: panel("MEMBRE RETIRÉ", [`✓ Cible(s) : ${targets.map((target) => `@${target.split("@")[0]}`).join(", ")}`]), mentions: targets }, { quoted: msg });
  } catch (errorObject) {
    console.error("Erreur kick :", errorObject);
    await sock.sendMessage(ctx.jid, { text: error("Impossible de retirer le membre.") }, { quoted: msg });
  }
} };
