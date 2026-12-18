// utils/fakeStatus.js
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { readConfig, ROOT } = require("./helpers");
const { stylizedChar } = require("./stylize");

let sharp;
try {
    sharp = require("sharp");
} catch {
    console.warn("⚠️ sharp non installé");
}

const DEFAULT_TEXT = "DARK-MINI-MD";
// ✅ Limite réelle WhatsApp : ~8 Ko max (au-delà → rejet silencieux)
const MAX_THUMB_KB = 8;

let cachedThumbnail = null;
let cachedThumbnailUrl = null;
let cachedImageInfo = null;

function isHttpUrl(value) {
    return /^https?:\/\//i.test(String(value || ""));
}

async function processImage(buffer, sourceLabel) {
    const originalKB = Math.round(buffer.length / 1024);

    if (!sharp) {
        if (originalKB > MAX_THUMB_KB * 4) {
            console.warn(`⚠️ fakeStatus : ${originalKB} Ko sans sharp`);
        }
        return { buffer, width: 200, height: 200 };
    }

    const config = readConfig();

    // Dimensions configurées (carré par défaut, WhatsApp recadre en carré)
    const baseW = Number(config.fakestatus_thumb_width) || 220;
    const baseH = Number(config.fakestatus_thumb_height) || 220;

    // Cascade dimensions puis qualité
    const sizeSteps = [
        [baseW, baseH],
        [Math.round(baseW * 0.85), Math.round(baseH * 0.85)],
        [Math.round(baseW * 0.7), Math.round(baseH * 0.7)],
        [180, 180],
        [150, 150]
    ];

    const qualitySteps = [80, 70, 60, 50, 40, 30];

    for (const [w, h] of sizeSteps) {
        for (const q of qualitySteps) {
            try {
                const resized = await sharp(buffer)
                    .resize(w, h, { fit: "cover", position: "center" })
                    .jpeg({ quality: q, mozjpeg: true })
                    .toBuffer();

                if (resized.length <= MAX_THUMB_KB * 1024) {
                    const meta = await sharp(resized).metadata();
                    console.log(
                        `✅ fakeStatus : ${originalKB} Ko → ${Math.round(resized.length / 1024)} Ko ` +
                        `(${w}x${h}/q${q}) depuis ${sourceLabel}`
                    );
                    return {
                        buffer: resized,
                        width: meta.width,
                        height: meta.height
                    };
                }
            } catch (err) {
                // on continue dans la cascade
            }
        }
    }

    // ⚠️ Dernier recours : 100x100/q30 → toujours < 5 Ko
    try {
        const fallback = await sharp(buffer)
            .resize(100, 100, { fit: "cover" })
            .jpeg({ quality: 30, mozjpeg: true })
            .toBuffer();
        const meta = await sharp(fallback).metadata();
        console.log(
            `⚠️ fakeStatus : fallback forcé ${Math.round(fallback.length / 1024)} Ko (100x100/q30)`
        );
        return {
            buffer: fallback,
            width: meta.width,
            height: meta.height
        };
    } catch (err) {
        console.error("❌ fakeStatus fallback :", err.message);
        return { buffer, width: 200, height: 200 };
    }
}

async function loadThumbnail(source) {
    if (!source) return null;
    if (cachedThumbnail && cachedThumbnailUrl === source) return cachedThumbnail;

    try {
        let buffer, sourceLabel;

        if (isHttpUrl(source)) {
            console.log(`📥 fakeStatus : téléchargement depuis URL`);
            const response = await axios.get(source, {
                responseType: "arraybuffer",
                timeout: 15000
            });
            buffer = Buffer.from(response.data);
            sourceLabel = "URL";
        } else {
            const resolved = path.isAbsolute(source) ? source : path.join(ROOT, source);
            console.log(`📂 fakeStatus : lecture locale → ${resolved}`);
            if (!fs.existsSync(resolved)) {
                throw new Error(`Fichier introuvable : ${resolved}`);
            }
            buffer = fs.readFileSync(resolved);
            sourceLabel = "fichier local";
        }

        const processed = await processImage(buffer, sourceLabel);
        cachedThumbnail = processed.buffer;
        cachedImageInfo = {
            width: processed.width,
            height: processed.height
        };
        cachedThumbnailUrl = source;
        return cachedThumbnail;
    } catch (err) {
        console.error("❌ fakeStatus :", err.message);
        return null;
    }
}

function buildCaption(options = {}) {
    const config = readConfig();

    const name = options.text || config.fakestatus_text || config.botName || DEFAULT_TEXT;
    const details = options.details !== undefined
        ? options.details
        : config.fakestatus_details !== false;
    const showTime = options.timestamp !== undefined
        ? options.timestamp
        : config.fakestatus_timestamp !== false;

    const lines = [];
    lines.push(stylizedChar(name));

    if (details) {
        const parts = [];
        if (config.version) parts.push(`v${config.version}`);
        if (config.dev) parts.push(config.dev);
        if (parts.length) lines.push(parts.join(" · "));
    }

    if (showTime) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, "0");
        const mm = String(now.getMinutes()).padStart(2, "0");
        lines.push(`🕒 ${hh}:${mm}`);
    }

    return lines.join("\n");
}

function fakeStatus(options = {}) {
    const config = readConfig();

    const {
        participant = config.ownerNumber || "0@s.whatsapp.net",
        remoteJid = "status@broadcast",
        style = "conversation",
        thumbnailBuffer = null,
        caption = null,
        viewOnce = false
    } = options;

    const key = { fromMe: false, participant, remoteJid };
    const finalCaption = caption || buildCaption(options);

    if (thumbnailBuffer || cachedThumbnail) {
        const thumb = thumbnailBuffer || cachedThumbnail;
        const imageMessage = {
            jpegThumbnail: thumb,
            mimetype: "image/jpeg",
            caption: finalCaption,
            width: cachedImageInfo?.width || 200,
            height: cachedImageInfo?.height || 200,
            fileLength: thumb.length
        };
        if (viewOnce === true) imageMessage.viewOnce = true;
        return { key, message: { imageMessage } };
    }

    if (style === "extended") {
        return {
            key,
            message: {
                extendedTextMessage: {
                    text: finalCaption,
                    backgroundArgb: 0xFF000000,
                    textArgb: 0xFFFFFFFF,
                    font: 1
                }
            }
        };
    }

    return { key, message: { conversation: finalCaption } };
}

async function wrapSendWithFakeStatus(sock, options = {}) {
    if (sock.__fakeStatusWrapped) return sock;

    const config = readConfig();

    const style = options.style || "conversation";
    const imageSource = options.imageUrl !== undefined
        ? options.imageUrl
        : config.logostatus || null;
    const force = options.force === true;
    const details = options.details !== undefined
        ? options.details
        : config.fakestatus_details !== false;
    const timestamp = options.timestamp !== undefined
        ? options.timestamp
        : config.fakestatus_timestamp !== false;
    const viewOnce = options.viewOnce === true || config.fakestatus_viewonce === true;

    if (imageSource) await loadThumbnail(imageSource);

    const originalSendMessage = sock.sendMessage.bind(sock);

    sock.sendMessage = async (jid, content, opts = {}) => {
        if (jid === "status@broadcast") return originalSendMessage(jid, content, opts);
        if (content?.react) return originalSendMessage(jid, content, opts);
        if (content?.edit) return originalSendMessage(jid, content, opts);
        if (content?.delete) return originalSendMessage(jid, content, opts);
        if (content?.sticker) return originalSendMessage(jid, content, opts);

        if (opts.quoted && !force) {
            return originalSendMessage(jid, content, opts);
        }

        const fake = fakeStatus({ style, details, timestamp, viewOnce });
        return originalSendMessage(jid, content, { ...opts, quoted: fake });
    };

    sock.__fakeStatusWrapped = true;
    console.log(
        "✅ fakeStatus wrapper activé" +
        (cachedThumbnail ? ` (image ${Math.round(cachedThumbnail.length / 1024)} Ko)` : " (texte seul)") +
        (force ? " — FORCE" : "") +
        (details ? " — détails" : "") +
        (viewOnce ? " — viewOnce" : "")
    );
    return sock;
}

async function reloadFakeStatusImage() {
    const config = readConfig();
    const source = config.logostatus;
    if (!source) {
        cachedThumbnail = null;
        cachedThumbnailUrl = null;
        cachedImageInfo = null;
        return null;
    }
    if (cachedThumbnailUrl === source && cachedThumbnail) return cachedThumbnail;
    return await loadThumbnail(source);
}

module.exports = {
    fakeStatus,
    wrapSendWithFakeStatus,
    loadThumbnail,
    reloadFakeStatusImage,
    buildCaption
};
