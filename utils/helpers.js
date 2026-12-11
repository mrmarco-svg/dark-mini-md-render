const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(ROOT, "config.json");

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch (error) {
    console.error("Impossible de lire config.json :", error.message);
    return {};
  }
}

function normalizeJid(jid) {
  if (!jid) return "";
  const [user, server] = String(jid).split("@");
  return `${user.split(":")[0]}@${server || "s.whatsapp.net"}`;
}

function jidNumber(jid) {
  const normalized = normalizeJid(jid);
  return normalized.endsWith("@s.whatsapp.net") ? normalized.split("@")[0].replace(/\D/g, "") : "";
}

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function getSenderJid(msg) {
  return normalizeJid(msg?.key?.participant || msg?.key?.remoteJid);
}

function getBotJid(sock) {
  return normalizeJid(sock?.user?.id);
}

function getMessageJids(msg) {
  return [...new Set([
    getSenderJid(msg),
    normalizeJid(msg?.key?.participant),
    normalizeJid(msg?.key?.remoteJid)
  ].filter(Boolean))];
}

function configuredOwnerNumbers(config = readConfig()) {
  return (config.owner || []).map(normalizePhone).filter(Boolean);
}

function numbersMatch(left, right) {
  const a = normalizePhone(left);
  const b = normalizePhone(right);
  if (!a || !b) return false;
  return a === b || (a.length >= 7 && b.length >= 7 && (a.endsWith(b) || b.endsWith(a)));
}

function identityMatches(jids, candidates) {
  const left = (jids || []).map(normalizeJid).filter(Boolean);
  const right = (candidates || []).map(normalizeJid).filter(Boolean);
  return left.some((jid) => right.some((candidate) => jid === candidate || (jidNumber(jid) && numbersMatch(jidNumber(jid), jidNumber(candidate)))));
}

function isGlobalOwner(msg, config = readConfig()) {
  const jids = getMessageJids(msg);
  const owners = configuredOwnerNumbers(config);
  return jids.some((jid) => owners.some((owner) => numbersMatch(jidNumber(jid), owner)));
}

function sessionIdentityJids(state) {
  return [
    ...(state?.whatsappJids || []),
    state?.whatsappJid,
    state?.whatsappLid
  ].filter(Boolean);
}

function isSessionOwner(msg, state) {
  if (!state) return false;
  if (msg?.key?.fromMe) return true;
  return identityMatches(getMessageJids(msg), sessionIdentityJids(state));
}

function canUseSession(msg, state, config = readConfig()) {
  return isGlobalOwner(msg, config) || isSessionOwner(msg, state);
}

function isAdmin(participant) {
  return Boolean(participant?.admin);
}

async function getGroupContext(sock, msg) {
  const jid = msg?.key?.remoteJid;
  if (!jid?.endsWith("@g.us")) return null;
  const metadata = await sock.groupMetadata(jid);
  const participants = metadata.participants || [];
  const sender = getSenderJid(msg);
  const bot = getBotJid(sock);
  const find = (target) => participants.find((p) => normalizeJid(p.id) === target);
  return {
    jid,
    metadata,
    participants,
    sender,
    bot,
    senderParticipant: find(sender),
    botParticipant: find(bot),
    isSenderAdmin: isAdmin(find(sender)),
    isBotAdmin: isAdmin(find(bot))
  };
}

function extractText(msg) {
  const message = msg?.message || {};
  return message.conversation || message.extendedTextMessage?.text ||
    message.imageMessage?.caption || message.videoMessage?.caption || "";
}

function getQuotedContext(msg) {
  return msg?.message?.extendedTextMessage?.contextInfo || {};
}

function getTargetJids(msg) {
  const context = getQuotedContext(msg);
  const targets = [...(context.mentionedJid || [])];
  if (context.participant && !targets.includes(context.participant)) targets.push(context.participant);
  return targets.map(normalizeJid).filter(Boolean);
}

function persistConfig(config) {
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`);
}

function apiUrl(base, pathPart, params = {}) {
  const url = new URL(pathPart, base.endsWith("/") ? base : `${base}/`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

module.exports = {
  ROOT,
  CONFIG_PATH,
  readConfig,
  persistConfig,
  normalizeJid,
  normalizePhone,
  jidNumber,
  getSenderJid,
  getMessageJids,
  getBotJid,
  configuredOwnerNumbers,
  numbersMatch,
  identityMatches,
  isGlobalOwner,
  isSessionOwner,
  canUseSession,
  getGroupContext,
  extractText,
  getQuotedContext,
  getTargetJids,
  apiUrl
};
