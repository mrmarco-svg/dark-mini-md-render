const axios = require("axios");

// ORIGIN = sans /api/v1 (pour reconstruire les URLs absolues depuis les chemins relatifs)
const ORIGIN = String(process.env.MARCO_XMD_ORIGIN || "https://marco-xmd1.onrender.com").replace(/\/$/, "");
const BASE_URL = String(process.env.MARCO_XMD_API_URL || `${ORIGIN}/api/v1`).replace(/\/$/, "");
const API_KEY = process.env.MARCO_XMD_API_KEY || "";

const client = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: { Accept: "application/json" }
});

// Bearer ajouté dynamiquement (l'env peut changer si on recharge)
client.interceptors.request.use((config) => {
    if (API_KEY) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${API_KEY}`;
    }
    return config;
});

function ensureApiKey() {
    if (!API_KEY || API_KEY.length < 10) {
        throw new Error("MARCO_XMD_API_KEY manquant ou invalide (requis pour l'API v1)");
    }
}

// Parse les erreurs { error: { code, message } }
function parseError(err) {
    const apiErr = err?.response?.data?.error;
    if (apiErr && typeof apiErr === "object") {
        const e = new Error(apiErr.message || apiErr.code || "Erreur API MARCO-XMD");
        e.code = apiErr.code;
        e.status = err?.response?.status;
        return e;
    }
    if (typeof err?.response?.data?.error === "string") {
        return new Error(err.response.data.error);
    }
    return err;
}

async function withRetry(fn, { retries = 2, baseDelayMs = 1500 } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fn(attempt);
        } catch (err) {
            lastErr = err;
            const status = err?.response?.status;
            const code = err?.response?.data?.error?.code;
            const retryable =
                !status ||
                status >= 500 ||
                code === "rate_limited" ||
                err?.code === "ECONNABORTED" ||
                err?.code === "ECONNRESET";
            if (!retryable || attempt === retries) throw parseError(err);
            const wait = baseDelayMs * Math.pow(2, attempt);
            console.warn(`⚠️ MARCO-XMD retry ${attempt + 1}/${retries} (${wait}ms) :`, err.message);
            await new Promise((r) => setTimeout(r, wait));
        }
    }
    throw parseError(lastErr);
}

// ─── Catalogue ──────────────────────────────────────────
async function getServices() {
    ensureApiKey();
    const { data } = await withRetry(() => client.get("/services"));
    return data;
}

// ─── Lyrics ─────────────────────────────────────────────
// 🔄 Fallback : anciennes routes /api/lyrics/* (sans Bearer) si v1 pas configurée
async function searchLyricsOld(query) {
    const axios_raw = require("axios");
    const { data } = await axios_raw.get(`${ORIGIN}/api/lyrics/search`, {
        params: { q: query },
        timeout: 30000
    });
    if (!data?.ok) {
        throw new Error(data?.error || "Recherche (old) impossible");
    }
    return data;
}

// 🔄 Fallback lrclib direct (source utilisée par marco-xmd)
async function searchLyricsLrclib(query) {
    const axios_raw = require("axios");
    const { data } = await axios_raw.get("https://lrclib.net/api/search", {
        params: { q: query },
        timeout: 30000,
        headers: { "User-Agent": "Dark-Mini-MD/1.0" }
    });
    if (!Array.isArray(data) || data.length === 0) {
        throw new Error("Aucun résultat lrclib");
    }
    const best = data[0];
    return {
        ok: true,
        query,
        lyrics: best.plainLyrics || best.syncedLyrics || "",
        source: "lrclib-direct",
        video: null,
        alternatives: data.slice(0, 5).map(d => ({
            title: d.trackName,
            artist: d.artistName,
            album: d.albumName
        }))
    };
}

async function searchLyrics(query) {
    ensureApiKey();
    if (!query || !String(query).trim()) {
        throw new Error("Recherche MARCO-XMD : requête vide");
    }

    // 1️⃣ Essai v1 (API officielle)
    try {
        const { data } = await withRetry(() =>
            client.get("/lyrics/search", { params: { q: query } })
        );
        if (data?.ok) return data;
        throw new Error(data?.error?.message || "Recherche impossible");
    } catch (v1Err) {
        const code = v1Err?.code || v1Err?.response?.data?.error?.code;
        const isNotConfigured = code === "api_not_configured" || v1Err?.status === 503 || /not configured|503/i.test(v1Err.message);

        if (!isNotConfigured) {
            throw v1Err;
        }

        console.warn(`⚠️ v1 indisponible (${code || "503"}) → fallback`);

        // 2️⃣ Fallback anciennes routes
        try {
            console.log("🔄 Fallback : /api/lyrics/search (old)");
            const r = await searchLyricsOld(query);
            console.log("✅ Fallback old OK");
            return r;
        } catch (oldErr) {
            console.warn("⚠️ Old routes KO :", oldErr.message);
        }

        // 3️⃣ Fallback lrclib direct
        try {
            console.log("🔄 Fallback : lrclib.net direct");
            const r = await searchLyricsLrclib(query);
            console.log("✅ Fallback lrclib OK");
            return r;
        } catch (lrclibErr) {
            console.warn("⚠️ lrclib KO :", lrclibErr.message);
        }

        // Tout a échoué → remonter l'erreur v1
        throw v1Err;
    }
}

// ─── Video / Audio download ─────────────────────────────
// Normalise les anciens formats ("mp4" → "720", "mp3" → "mp3")
function normalizeFormat(format) {
    const f = String(format || "auto").toLowerCase();
    if (f === "mp4" || f === "video") return "720";
    if (f === "mp3" || f === "audio") return "mp3";
    if (["auto", "1080", "720", "480", "360", "mp3"].includes(f)) return f;
    return "auto";
}

async function downloadVideo(url, format = "auto") {
    ensureApiKey();
    if (!url) throw new Error("MARCO-XMD : URL manquante");

    const fmt = normalizeFormat(format);
    const { data: job } = await withRetry(() =>
        client.post("/video/download", { url, format: fmt }, { timeout: 30000 })
    );
    if (!job?.ok) throw new Error(job?.error?.message || "MARCO-XMD a refusé la tâche");
    if (!job?.jobId) throw new Error("MARCO-XMD n'a pas créé de tâche");

    const deadline = Date.now() + 300000;
    const start = Date.now();
    let attempt = 0;

    while (Date.now() < deadline) {
        const wait = Math.min(2000 + attempt * 500, 5000);
        await new Promise((r) => setTimeout(r, wait));
        attempt++;

        const { data } = await client.get(
            `/video/status/${encodeURIComponent(job.jobId)}`,
            { timeout: 20000 }
        );
        const status = String(data?.status || "").toLowerCase();

        if (["done", "completed", "complete", "finished", "success"].includes(status)) {
            const rawUrl = data?.downloadUrl || data?.saveUrl || data?.url;
            if (!rawUrl) throw new Error("MARCO-XMD : URL de téléchargement absente");

            // ⚠️ Baileys ne peut pas passer le Bearer → on télécharge nous-mêmes
            const absUrl = new URL(rawUrl, ORIGIN).toString();
            console.log(`📥 Téléchargement du média (${Math.round((data.size || 0) / 1024 / 1024)} Mo)...`);

            const res = await axios.get(absUrl, {
                responseType: "arraybuffer",
                headers: { Authorization: `Bearer ${API_KEY}` },
                timeout: 120000
            });
            const buffer = Buffer.from(res.data);

            return {
                ...data,
                downloadUrl: absUrl,  // garde pour debug/compat
                buffer,               // ✅ à utiliser dans les plugins
                size: buffer.length
            };
        }

        if (["error", "failed", "failure", "cancelled", "canceled"].includes(status)) {
            throw new Error(data?.error?.message || data?.message || `Échec (status: ${status})`);
        }

        if (attempt % 5 === 0) {
            const elapsed = Math.round((Date.now() - start) / 1000);
            console.log(`⏳ MARCO-XMD job ${job.jobId} (${elapsed}s, status: ${status || "?"})`);
        }
    }

    throw new Error("Timeout MARCO-XMD (300s)");
}

// ─── Voice Studio (bonus) ───────────────────────────────
async function voiceStatus() {
    ensureApiKey();
    const { data } = await withRetry(() => client.get("/voice/status"));
    return data;
}

async function generateVoice({ text, voice, rate, pitch, volume }) {
    ensureApiKey();
    if (!text || !voice) throw new Error("text et voice requis");
    const { data } = await withRetry(() =>
        client.post("/voice/generate", { text, voice, rate, pitch, volume })
    );
    if (data?.downloadUrl) {
        const absUrl = new URL(data.downloadUrl, ORIGIN).toString();
        const res = await axios.get(absUrl, { responseType: "arraybuffer", timeout: 60000 });
        data.buffer = Buffer.from(res.data);
        data.downloadUrl = absUrl;
    }
    return data;
}

module.exports = {
    BASE_URL,
    ORIGIN,
    getServices,
    searchLyrics,
    downloadVideo,
    voiceStatus,
    generateVoice
};
