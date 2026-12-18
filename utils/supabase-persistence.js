const { storageRequest } = require("./supabase-storage");

const pendingWrites = new Map();

function enqueueStorageWrite(key, operation) {
    const previous = pendingWrites.get(key) || Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    pendingWrites.set(key, current);
    current.finally(() => {
        if (pendingWrites.get(key) === current) pendingWrites.delete(key);
    }).catch(() => {});
    return current;
}

async function flushStorageWrites() {
    while (pendingWrites.size) await Promise.allSettled([...pendingWrites.values()]);
}

function requireArray(value, action) {
    if (!Array.isArray(value)) throw new Error(`Réponse Supabase invalide pour ${action}`);
    return value;
}

function safeId(value) {
    const id = String(value || "");
    if (!/^[a-z0-9_-]{1,40}$/.test(id)) throw new Error("Identifiant de session invalide");
    return id;
}

async function listSessions() {
    const rows = requireArray(await storageRequest("sessions_list"), "sessions_list");
    return rows.map(row => ({
        id: safeId(row.id),
        mode: row.mode === "pairing" ? "pairing" : row.mode === "qr" ? "qr" : (() => { throw new Error("Mode de session invalide dans Supabase"); })(),
        phoneNumber: String(row.phone_number || ""),
        owner: String(row.panel_owner || "")
    }));
}

async function upsertSession(definition) {
    const id = safeId(definition.id);
    const mode = String(definition.mode || "qr").toLowerCase();
    const owner = String(definition.owner || "").trim().toLowerCase();
    const phoneNumber = String(definition.phoneNumber || "").replace(/\D/g, "");
    if (!new Set(["qr", "pairing"]).has(mode) || owner.length < 1 || owner.length > 64 || phoneNumber.length > 20) {
        throw new Error("Définition de session invalide");
    }
    return enqueueStorageWrite(`session:${id}`, () => storageRequest("sessions_upsert", {
        id, mode, phoneNumber, panelOwner: owner
    }));
}

async function deleteSession(id) {
    return enqueueStorageWrite(`session:${safeId(id)}`, () => storageRequest("sessions_delete", { id: safeId(id) }));
}

async function getSessionSettings(sessionId) {
    const result = await storageRequest("settings_get", { sessionId: safeId(sessionId) });
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Réglages Supabase malformés");
    return result;
}

async function upsertSessionSettings(sessionId, settings) {
    const id = safeId(sessionId);
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("Réglages invalides");
    return enqueueStorageWrite(`settings:${id}`, () => storageRequest("settings_upsert", { sessionId: id, settings }));
}

function normalizeUser(row) {
    const username = String(row.username || "").trim().toLowerCase();
    const role = String(row.role || "");
    const salt = String(row.salt || "");
    const hash = String(row.password_hash || row.hash || "");
    if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(username) || !["owner", "operator"].includes(role) || salt.length < 16 || salt.length > 128 || hash.length < 64 || hash.length > 256) {
        throw new Error("Enregistrement utilisateur Supabase invalide");
    }
    return { username, role, salt, hash, createdAt: row.created_at || null };
}

async function listPanelUsers() {
    return requireArray(await storageRequest("panel_users_list"), "panel_users_list").map(normalizeUser);
}

async function upsertPanelUser(user) {
    const normalized = normalizeUser(user);
    return enqueueStorageWrite(`panel-user:${normalized.username}`, () => storageRequest("panel_users_upsert", {
        username: normalized.username,
        role: normalized.role,
        salt: normalized.salt,
        passwordHash: normalized.hash
    }));
}

module.exports = {
    enqueueStorageWrite, flushStorageWrites, listSessions, upsertSession, deleteSession,
    getSessionSettings, upsertSessionSettings, listPanelUsers, upsertPanelUser
};
