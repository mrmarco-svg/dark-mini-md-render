const axios = require("axios");

const BASE_URL = String(process.env.MARCO_XMD_URL || "https://marco-xmd1.onrender.com").replace(/\/$/, "");

const client = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: { Accept: "application/json" }
});

const ALLOWED_FORMATS = new Set(["mp3", "mp4", "audio", "video", "wav", "m4a"]);

const DONE_STATUSES = new Set(["done", "completed", "complete", "finished", "success"]);
const FAIL_STATUSES = new Set(["error", "failed", "failure", "cancelled", "canceled"]);

// 🔁 Retry avec backoff pour les erreurs réseau transitoires (cold start Render, etc.)
async function withRetry(fn, { retries = 2, baseDelayMs = 1500 } = {}) {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
            return await fn(attempt);
        } catch (err) {
            lastError = err;
            // Ne retry que sur les erreurs réseau / 5xx / timeout
            const status = err?.response?.status;
            const isRetryable =
                !status || // erreur réseau
                status >= 500 ||
                err?.code === "ECONNABORTED" ||
                err?.code === "ECONNRESET";
            if (!isRetryable || attempt === retries) throw err;
            const wait = baseDelayMs * Math.pow(2, attempt);
            console.warn(`⚠️ Retry ${attempt + 1}/${retries} dans ${wait}ms :`, err.message);
            await new Promise((r) => setTimeout(r, wait));
        }
    }
    throw lastError;
}

async function searchLyrics(query) {
    if (!query || !String(query).trim()) {
        throw new Error("Recherche MARCO-XMD : requête vide");
    }
    const { data } = await withRetry(() =>
        client.get("/api/lyrics/search", { params: { q: query } })
    );
    if (!data?.ok) {
        throw new Error(data?.error || "Recherche MARCO-XMD impossible");
    }
    return data;
}

async function downloadVideo(url, format) {
    if (!url) throw new Error("MARCO-XMD : URL manquante");
    const fmt = String(format || "").toLowerCase();
    if (fmt && !ALLOWED_FORMATS.has(fmt)) {
        throw new Error(`MARCO-XMD : format non autorisé (${fmt})`);
    }

    const { data: job } = await withRetry(() =>
        client.post("/api/video/download", { url, format: fmt || undefined }, { timeout: 30000 })
    );

    if (job?.ok === false) {
        throw new Error(job?.error || "MARCO-XMD a refusé la tâche");
    }
    if (!job?.jobId) {
        throw new Error(job?.error || "MARCO-XMD n'a pas créé de tâche");
    }

    const deadline = Date.now() + 300000; // 5 min
    const startTime = Date.now();
    let attempt = 0;

    while (Date.now() < deadline) {
        // Backoff progressif : 2s, 3s, 4s, 5s max
        const wait = Math.min(2000 + attempt * 500, 5000);
        await new Promise((resolve) => setTimeout(resolve, wait));
        attempt += 1;

        const { data } = await client.get(
            `/api/video/status/${encodeURIComponent(job.jobId)}`,
            { timeout: 20000 }
        );

        const rawDownloadUrl = data?.downloadUrl || data?.saveUrl || data?.url;
        const downloadUrl = rawDownloadUrl
            ? new URL(rawDownloadUrl, BASE_URL).toString()
            : null;

        const status = String(data?.status || "").toLowerCase();

        if (DONE_STATUSES.has(status) && downloadUrl) {
            return { ...data, downloadUrl };
        }

        if (FAIL_STATUSES.has(status)) {
            throw new Error(
                data?.error ||
                data?.message ||
                `Téléchargement MARCO-XMD échoué (status: ${status})`
            );
        }

        // Log toutes les 5 tentatives
        if (attempt % 5 === 0) {
            const elapsed = Math.round((Date.now() - startTime) / 1000);
            console.log(`⏳ MARCO-XMD polling ${attempt}… (${elapsed}s, status: ${status || "?"})`);
        }
    }

    throw new Error(
        `Le téléchargement MARCO-XMD a dépassé le délai autorisé (300s, ${attempt} tentatives)`
    );
}

module.exports = { BASE_URL, searchLyrics, downloadVideo };
