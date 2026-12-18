const DEFAULT_STORAGE_URL = "https://vxylyraodliughucezqx.supabase.co/functions/v1/darkmini-storage";
const STORAGE_URL = process.env.DARKMINI_STORAGE_URL || DEFAULT_STORAGE_URL;
const STORAGE_SECRET = process.env.DARKMINI_STORAGE_SECRET || "";

const ALLOWED_ACTIONS = new Set([
    "auth_get", "auth_set", "sessions_list", "sessions_upsert", "sessions_delete",
    "settings_get", "settings_upsert", "panel_users_list", "panel_users_upsert"
]);

function assertConfiguration() {
    if (STORAGE_SECRET.length < 40) {
        throw new Error("DARKMINI_STORAGE_SECRET absent ou invalide");
    }
    let parsed;
    try { parsed = new URL(STORAGE_URL); } catch { throw new Error("DARKMINI_STORAGE_URL invalide"); }
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co")) {
        throw new Error("DARKMINI_STORAGE_URL doit être une URL HTTPS Supabase");
    }
}

async function storageRequest(action, payload = {}) {
    if (!ALLOWED_ACTIONS.has(action)) throw new Error("Action Supabase non autorisée");
    assertConfiguration();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Payload Supabase invalide");
    }

    const controller = new AbortController();
    const timeoutMs = Number(process.env.DARKMINI_STORAGE_TIMEOUT_MS || 20000);
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(STORAGE_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-darkmini-secret": STORAGE_SECRET
            },
            body: JSON.stringify({ action, ...payload }),
            signal: controller.signal
        });

        let result;
        try {
            result = await response.json();
        } catch {
            throw new Error(`Réponse JSON Supabase invalide (HTTP ${response.status})`);
        }

        if (!response.ok) {
            const safeError = typeof result?.error === "string" ? result.error :
                typeof result?.message === "string" ? result.message : `HTTP ${response.status}`;
            throw new Error(`Supabase ${action}: ${safeError}`);
        }
        if (!result || typeof result !== "object" || Array.isArray(result) || !Object.prototype.hasOwnProperty.call(result, "data")) {
            throw new Error(`Réponse Supabase malformée pour ${action}`);
        }
        return result.data;
    } catch (error) {
        if (error?.name === "AbortError") throw new Error(`Délai Supabase dépassé (${timeoutMs} ms)`);
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

function isSupabaseConfigured() {
    try { assertConfiguration(); return true; } catch { return false; }
}

module.exports = { storageRequest, isSupabaseConfigured, DEFAULT_STORAGE_URL };
