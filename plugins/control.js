const { readConfig, persistConfig, getGroupContext, getSenderJid } = require("../utils/helpers");
module.exports = { name: "control", alias: ["welcome", "autostatus"], async execute(sock, msg) {
  const config = readConfig();
  const sender = getSenderJid(msg);
  const ownerNumbers = (config.owner || []).map((n) => String(n).replace(/\D/g, ""));
  const senderNumber = sender.split("@")[0].replace(/\D/g, "");
  let authorized = ownerNumbers.some((number) => senderNumber === number || senderNumber.endsWith(number));
  if (!authorized) { const ctx = await getGroupContext(sock, msg); authorized = Boolean(ctx?.isSenderAdmin); }
  if (!authorized) return sock.sendMessage(msg.key.remoteJid, { text: "❌ Seul le propriétaire ou un administrateur peut modifier cette configuration." }, { quoted: msg });
  const body = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").toLowerCase();
  if (body.includes("welcome")) { config.welcome = !config.welcome; persistConfig(config); return sock.sendMessage(msg.key.remoteJid, { text: `🎯 *Welcome* est désormais : ${config.welcome ? "ON ✅" : "OFF ❌"}` }); }
  if (body.includes("autostatus")) { config.reactstatus = !config.reactstatus; persistConfig(config); return sock.sendMessage(msg.key.remoteJid, { text: `👀 *Auto-Status* est désormais : ${config.reactstatus ? "ON ✅" : "OFF ❌"}` }); }
} };
