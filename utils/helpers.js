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
    return normalized.endsWith("@s.whatsapp.net")
        ? normalized.split("@")[0].replace(/\D/g, "")
        : "";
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

function numbersMatch(left, right) {
    const a = normalizePhone(left);
    const b = normalizePhone(right);
    return Boolean(a && b && a === b);
}

function identityMatches(jids, candidates) {
    const left = (jids || []).map(normalizeJid).filter(Boolean);
    const right = (candidates || []).map(normalizeJid).filter(Boolean);
    return left.some((jid) =>
        right.some((candidate) =>
            jid === candidate ||
            (jidNumber(jid) && numbersMatch(jidNumber(jid), jidNumber(candidate)))
        )
    );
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
    if (msg?.key?.fromMe === true) return true;
    return identityMatches(getMessageJids(msg), sessionIdentityJids(state));
}

function canUseSession(msg, state) {
    return isSessionOwner(msg, state);
}

function loadSessionSettings(file, defaults = {}) {
    try {
        const stored = JSON.parse(fs.readFileSync(file, "utf8"));
        return stored && typeof stored === "object" && !Array.isArray(stored)
            ? { ...defaults, ...stored }
            : { ...defaults };
    } catch {
        return { ...defaults };
    }
}

function persistSessionSettings(state, updates) {
    if (!state || !updates || typeof updates !== "object" || Array.isArray(updates)) {
        throw new Error("Mise à jour des réglages invalide");
    }
    const settings = { ...(state.settings || {}), ...updates };
    if (typeof state.persistSettings === "function") {
        state.settings = settings;
        Object.assign(state, updates);
        Promise.resolve(state.persistSettings(settings)).catch((error) => {
            console.error(`[${state.id || "session"}] Échec sauvegarde des réglages Supabase :`, error.message);
        });
        return settings;
    }
    if (process.env.NODE_ENV === "production") {
        throw new Error("Stockage Supabase des réglages non initialisé");
    }
    if (!state.settingsPath) throw new Error("Chemin des réglages de session indisponible");
    fs.mkdirSync(path.dirname(state.settingsPath), { recursive: true, mode: 0o700 });
    const temporary = `${state.settingsPath}.${process.pid}.${process.hrtime.bigint()}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temporary, state.settingsPath);
    state.settings = settings;
    Object.assign(state, updates);
    return settings;
}

// ⚠️ tagall retiré : il est désormais "public" (déclaré dans le plugin)
const COMMAND_PERMISSIONS = Object.freeze({
    control: "session-owner",
    sessions: "session-owner",
    kickall: "session-owner",
    close: "admin",
    open: "admin",
    kick: "admin",
    promote: "admin",
    demote: "admin",
    hidetag: "admin"
});

function getCommandPermission(plugin) {
    return plugin?.permission || COMMAND_PERMISSIONS[plugin?.name] || "public";
}

async function authorizeCommand(sock, msg, state, plugin, config = readConfig()) {
    const permission = getCommandPermission(plugin);

    if (permission === "public") {
        return { allowed: true, permission };
    }

    if (permission === "session-owner") {
        return { allowed: canUseSession(msg, state), permission };
    }

    if (permission === "admin") {
        try {
            const context = await getGroupContext(sock, msg);
            return {
                allowed: Boolean(context?.isSenderAdmin && context?.isBotAdmin),
                permission,
                context
            };
        } catch (err) {
            console.error("authorizeCommand (admin) :", err.message);
            return { allowed: false, permission, context: null };
        }
    }

    return { allowed: false, permission };
}

function isProtectedParticipant(jid, state, _config = null, sock = null) {
    const candidate = normalizeJid(jid);
    if (!candidate) return false;

    const protectedIdentities = [
        ...sessionIdentityJids(state),
        sock?.user?.id,
        sock?.user?.lid,
        sock?.user?.phoneNumber,
        sock?.user?.jid
    ].filter(Boolean);

    return identityMatches([candidate], protectedIdentities);
}

function isAdmin(participant) {
    return participant?.admin === "admin" ||
        participant?.admin === "superadmin" ||
        participant?.admin === true;
}

// Extraction large des identifiants d’un participant
function participantJids(participant) {
    return [
        participant?.id,
        participant?.jid,
        participant?.lid,
        participant?.phoneNumber,
        participant?.userJid
    ].filter(Boolean);
}

// Matching renforcé : JID exact, JID normalisé, numéro (gère @lid ↔ @s.whatsapp.net)
function matchParticipant(participants, targets) {
    for (const participant of participants || []) {
        const pJids = participantJids(participant);
        for (const target of targets || []) {
            if (!target) continue;
            for (const pJid of pJids) {
                if (!pJid) continue;

                if (String(target) === String(pJid)) return participant;
                if (normalizeJid(target) === normalizeJid(pJid)) return participant;

                const tNum = jidNumber(target) || normalizePhone(String(target).split("@")[0]);
                const pNum = jidNumber(pJid) || normalizePhone(String(pJid).split("@")[0]);
                if (tNum && pNum && tNum === pNum) return participant;
            }
        }
    }
    return null;
}

async function getGroupContext(sock, msg) {
    const jid = msg?.key?.remoteJid;
    if (!jid?.endsWith("@g.us")) return null;

    const metadata = await sock.groupMetadata(jid);
    const participants = metadata.participants || [];
    const bot = getBotJid(sock);

    const botJids = [
        sock?.user?.id,
        sock?.user?.lid,
        sock?.user?.phoneNumber,
        sock?.user?.jid,
        bot
    ].filter(Boolean);

    const senderJids = [
        ...getMessageJids(msg),
        ...(msg?.key?.fromMe ? botJids : [])
    ];

    const sender = getSenderJid(msg);

    const senderParticipant = matchParticipant(participants, senderJids);
    const botParticipant = matchParticipant(participants, botJids);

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
        const wrapper =
            current?.ephemeralMessage ||
            current?.viewOnceMessage ||
            current?.viewOnceMessageV2 ||
            current?.documentWithCaptionMessage;
        if (!wrapper?.message) break;
        current = wrapper.message;
    }
    return current || {};
}

function extractText(msg) {
    const message = unwrapMessage(msg?.message);
    return (
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        ""
    );
}

function getQuotedContext(msg) {
    const message = unwrapMessage(msg?.message);
    return (
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        message.audioMessage?.contextInfo ||
        {}
    );
}

function getQuotedMessage(msg) {
    const quoted = getQuotedContext(msg).quotedMessage || null;
    return quoted ? unwrapMessage(quoted) : null;
}

function getTargetJids(msg) {
    const context = getQuotedContext(msg);
    const targets = [...(context.mentionedJid || [])];
    if (context.participant && !targets.includes(context.participant)) {
        targets.push(context.participant);
    }
    return targets.map(normalizeJid).filter(Boolean);
}

function persistConfig(config) {
    fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`);
}

function apiUrl(base, pathPart, params = {}) {
    const url = new URL(pathPart, base.endsWith("/") ? base : `${base}/`);
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }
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
    numbersMatch,
    identityMatches,
    isSessionOwner,
    canUseSession,
    loadSessionSettings,
    persistSessionSettings,
    COMMAND_PERMISSIONS,
    getCommandPermission,
    authorizeCommand,
    isProtectedParticipant,
    getGroupContext,
    extractText,
    getQuotedContext,
    getQuotedMessage,
    getTargetJids,
    apiUrl,
    // exposé pour debug
    participantJids,
    matchParticipant,
    isAdmin
};
