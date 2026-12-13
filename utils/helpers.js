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
  return `${user.split(":")[0]}@${String(server || "s.whatsapp.net").toLowerCase()}`;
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
    normalizeJid(msg?.key?.remoteJid),
    normalizeJid(msg?.key?.participantAlt),
    normalizeJid(msg?.key?.remoteJidAlt),
    normalizeJid(msg?.key?.senderPn)
  ].filter(Boolean))];
}

function configuredOwnerNumbers(config = readConfig()) {
  return (config.owner || []).map(normalizePhone).filter(Boolean);
}

function numbersMatch(left, right) {
  const a = normalizePhone(left);
  const b = normalizePhone(right);
  return Boolean(a && b && a === b);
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
  return identityMatches(getMessageJids(msg), sessionIdentityJids(state));
}

function canUseSession(msg, state, config = readConfig()) {
  return isGlobalOwner(msg, config) || isSessionOwner(msg, state);
}

const COMMAND_PERMISSIONS = Object.freeze({
  control: "global-owner",
  sessions: "session-owner",
  kickall: "session-owner",
  close: "admin",
  open: "admin",
  kick: "admin",
  promote: "admin",
  demote: "admin",
  tagall: "admin",
  hidetag: "admin"
});

function getCommandPermission(plugin) {
  return plugin?.permission || COMMAND_PERMISSIONS[plugin?.name] || "public";
}

async function authorizeCommand(sock, msg, state, plugin, config = readConfig()) {
  const permission = getCommandPermission(plugin);
  if (permission === "public") return { allowed: true, permission };
  if (permission === "global-owner") {
    return { allowed: isGlobalOwner(msg, config), permission };
  }
  if (permission === "session-owner") {
    return { allowed: canUseSession(msg, state, config), permission };
  }
  if (permission === "admin") {
    const context = await getGroupContext(sock, msg);
    return { allowed: Boolean(context?.isSenderAdmin && context?.isBotAdmin), permission, context };
  }
  return { allowed: false, permission };
}

function isProtectedParticipant(jid, state, config = readConfig(), sock = null) {
  const candidate = normalizeJid(jid);
  if (!candidate) return false;
  if (configuredOwnerNumbers(config).some((owner) => numbersMatch(jidNumber(candidate), owner))) return true;
  const sessionIdentities = sessionIdentityJids(state).map(normalizeJid);
  if (sessionIdentities.includes(candidate)) return true;
  const botJid = normalizeJid(sock?.user?.id || state?.whatsappJid);
  return Boolean(botJid && botJid === candidate);
}

function isAdmin(participant) {
  return participant?.admin === "admin" || participant?.admin === "superadmin" || participant?.admin === true;
}

async function getGroupContext(sock, msg) {
  const jid = msg?.key?.remoteJid;
  if (!jid?.endsWith("@g.us")) return null;
  const metadata = await sock.groupMetadata(jid);
  const participants = metadata.participants || [];
  const bot = getBotJid(sock);
  const botJids = [sock?.user?.id, sock?.user?.lid, sock?.user?.phoneNumber, sock?.user?.jid].filter(Boolean);
  const senderJids = [...getMessageJids(msg), ...(msg?.key?.fromMe ? botJids : [])];
  const sender = getSenderJid(msg);
  const participantJids = (participant) => [participant?.id, participant?.jid, participant?.lid, participant?.phoneNumber].filter(Boolean);
  const find = (targets) => participants.find((participant) => identityMatches(Array.isArray(targets) ? targets : [targets], participantJids(participant)));
  const senderParticipant = find(senderJids);
  const botParticipant = find(botJids);
  return {
    jid,
    metadata,
    participants,
    sender,
    bot,
    senderParticipant,
    botParticipant,
    isSenderAdmin: isAdmin(senderParticipant),
    isBotAdmin: isAdmin(botParticipant)
  };
}

function unwrapMessage(message = {}) {
  let current = message;
  for (let index = 0; index < 5; index += 1) {
    const wrapper = current?.ephemeralMessage || current?.viewOnceMessage || current?.viewOnceMessageV2 || current?.documentWithCaptionMessage;
    if (!wrapper?.message) break;
    current = wrapper.message;
  }
  return current || {};
}

function extractText(msg) {
  const message = unwrapMessage(msg?.message);
  return message.conversation || message.extendedTextMessage?.text ||
    message.imageMessage?.caption || message.videoMessage?.caption || "";
}

function getQuotedContext(msg) {
  const message = unwrapMessage(msg?.message);
  return message.extendedTextMessage?.contextInfo || message.imageMessage?.contextInfo || message.videoMessage?.contextInfo || message.audioMessage?.contextInfo || {};
}

function getQuotedMessage(msg) {
  return getQuotedContext(msg).quotedMessage || null;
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
  COMMAND_PERMISSIONS,
  getCommandPermission,
  authorizeCommand,
  isProtectedParticipant,
  getGroupContext,
  extractText,
  getQuotedContext,
  getQuotedMessage,
  getTargetJids,
  apiUrl
};
