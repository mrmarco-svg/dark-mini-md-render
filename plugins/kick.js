const { getGroupContext, getTargetJids, isProtectedParticipant, readConfig } = require("../utils/helpers");
module.exports = { name: "kick", alias: ["remove"], category: "group", async execute(sock, msg) {
  const ctx = await getGroupContext(sock, msg); if (!ctx) return sock.sendMessage(msg.key.remoteJid, { text: "❌𝐎𝐧𝐥𝐲 𝐆𝐫𝐨𝐮𝐩 !" }, { quoted: msg });
  const targets = getTargetJids(msg);
  if (!targets.length) return sock.sendMessage(ctx.jid, { text: "❌Mention or reply to the person you want to delete !" }, { quoted: msg });
  if (!ctx.isBotAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Je dois être admin pour retirer un membre." }, { quoted: msg });
  if (!ctx.isSenderAdmin) return sock.sendMessage(ctx.jid, { text: "❌ Seuls les admins peuvent utiliser cette commande." }, { quoted: msg });
  const state = global.sessionStates?.get(sock.sessionId);
  if (targets.some((target) => isProtectedParticipant(target, state, readConfig(), sock))) {
    return sock.sendMessage(ctx.jid, { text: "❌ Cette identité est protégée et ne peut pas être expulsée." }, { quoted: msg });
  }
  try { await sock.groupParticipantsUpdate(ctx.jid, targets, "remove"); await sock.sendMessage(ctx.jid, { text: `✅ 𝐌𝐞𝐦𝐛𝐞𝐫 𝐫𝐞𝐦𝐨𝐯𝐞 : ${targets.join(", ")} \n >  Powered by ©Mr Marco` }, { quoted: msg }); }
  catch (error) { console.error("Erreur kick :", error); await sock.sendMessage(ctx.jid, { text: "❌𝐄𝐫𝐫𝐨𝐫 𝐫𝐞𝐦𝐨𝐯𝐞." }, { quoted: msg }); }
} };
