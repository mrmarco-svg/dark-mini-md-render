const STORAGE_URL = process.env.DARKMINI_STORAGE_URL ||
  "https://vxylyraodliughucezqx.supabase.co/functions/v1/darkmini-storage";

const STORAGE_SECRET = process.env.DARKMINI_STORAGE_SECRET || "";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";

async function storageRequest(action, payload = {}) {
    if (STORAGE_SECRET.length < 40) {
        throw new Error("DARKMINI_STORAGE_SECRET absent ou invalide");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const headers = {
        "Content-Type": "application/json",
        "x-darkmini-secret": STORAGE_SECRET
    };

    if (SUPABASE_ANON_KEY) {
        headers["Authorization"] = `Bearer ${SUPABASE_ANON_KEY}`;
    }

    try {
        const response = await fetch(STORAGE_URL, {
            method: "POST",
            headers,
            body: JSON.stringify({ action, ...payload }),
            signal: controller.signal
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                result.error ||
                result.message ||
                `Supabase HTTP ${response.status}`
            );
        }

        return result.data;
    } finally {
        clearTimeout(timeout);
    }
}

module.exports = { storageRequest };
