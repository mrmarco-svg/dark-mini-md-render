// utils/viewonceCache.js
// Cache mémoire pour les médias ViewOnce
// → garde le message ORIGINAL (avec url/directPath) pendant 48h
// → suppression automatique toutes les heures

const TTL_MS = 48 * 60 * 60 * 1000;          // 48 heures
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;  // 1 heure
const MAX_ENTRIES = 500;                      // sécurité mémoire

const cache = new Map(); // stanzaId → { key, message, type, jid, expiresAt }

// Déballe les wrappers viewOnce
function unwrapViewOnce(raw) {
    if (!raw) return null;
    let current = raw;
    let isViewOnce = false;

    const wrappers = [
        "viewOnceMessageV2",
        "viewOnceMessageV2Extension",
        "viewOnceMessage",
        "ephemeralMessage",
        "documentWithCaptionMessage"
    ];

    for (let i = 0; i < 5; i++) {
        let found = false;
        for (const w of wrappers) {
            if (current?.[w]?.message) {
                if (w.startsWith("viewOnce")) isViewOnce = true;
                current = current[w].message;
                found = true;
                break;
            }
        }
        if (!found) break;
    }

    const type = Object.keys(current || {}).find((k) =>
        ["imageMessage", "videoMessage", "audioMessage"].includes(k)
    );
    if (!type) return null;

    const media = current[type];
    if (!media) return null;
    if (media.viewOnce === true) isViewOnce = true;
    if (!isViewOnce) return null;

    return { content: current, type, media };
}

// Appelé à CHAQUE message reçu (dans index.js messages.upsert)
function cacheViewOnce(msg) {
    if (!msg?.message || !msg.key?.id) return;
    const found = unwrapViewOnce(msg.message);
    if (!found) return;

    // Si déjà présent, on ne remplace pas
    if (cache.has(msg.key.id)) return;

    // Éviction si trop d'entrées (supprime la plus ancienne)
    if (cache.size >= MAX_ENTRIES) {
        const oldest = cache.keys().next().value;
        cache.delete(oldest);
    }

    cache.set(msg.key.id, {
        key: msg.key,
        message: found.content,
        type: found.type,
        jid: msg.key.remoteJid,
        expiresAt: Date.now() + TTL_MS
    });

    console.log(`📦 ViewOnce mis en cache : ${msg.key.id}`);
}

// Récupération par stanzaId
function getCachedViewOnce(stanzaId) {
    const entry = cache.get(stanzaId);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
        cache.delete(stanzaId);
        return null;
    }
    return entry;
}

// Nettoyage périodique (toutes les heures)
const cleanupTimer = setInterval(() => {
    const now = Date.now();
    let removed = 0;
    for (const [id, entry] of cache) {
        if (entry.expiresAt < now) {
            cache.delete(id);
            removed++;
        }
    }
    if (removed > 0) {
        console.log(
            `🧹 viewonce cache : ${removed} entrée(s) expirée(s) supprimée(s) ` +
            `(reste: ${cache.size})`
        );
    }
}, CLEANUP_INTERVAL_MS);

// Ne bloque pas la sortie de Node
if (cleanupTimer.unref) cleanupTimer.unref();

function stats() {
    const now = Date.now();
    let valid = 0;
    for (const entry of cache.values()) {
        if (entry.expiresAt > now) valid++;
    }
    return {
        total: cache.size,
        valid,
        ttlHours: TTL_MS / 3600000
    };
}

module.exports = {
    cacheViewOnce,
    getCachedViewOnce,
    unwrapViewOnce,
    stats,
    TTL_MS
};
