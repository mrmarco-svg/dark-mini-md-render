const QRCode = require("qrcode");
const { error, progress } = require("../utils/ui");
const { readConfig } = require("../utils/helpers");

const PAIR_CHOICE_TTL_MS = 5 * 60 * 1000;
const QR_SCAN_TTL_MS = 30 * 1000;
const PAIRING_CONNECT_TTL_MS = 5 * 60 * 1000;

async function cleanupSession(sessionId) {
    try {
        const state = global.sessionStates?.get(sessionId);
        if (state && !state.connectedAt) {
            if (state.reconnectTimer) clearTimeout(state.reconnectTimer);
            try { state.socket?.ws?.close(); } catch {}
            global.sessionStates.delete(sessionId);
            if (typeof global.deleteSessionFromPair === "function") {
                await global.deleteSessionFromPair(sessionId).catch(() => {});
            }
        }
    } catch (err) {
        console.warn(`[pair] cleanup failed:`, err.message);
    }
}

async function handleQrMode(sock, msg, jid, state, sessionId) {
    // Attendre que le QR soit prêt (max 10s)
    const start = Date.now();
    while (Date.now() - start < 10000) {
        if (state.qr) break;
        if (state.connectedAt) {
            await sock.sendMessage(jid, { react: { text: "✅", key: msg.key } });
            return;
        }
        await new Promise(r => setTimeout(r, 200));
    }

    if (!state.qr) {
        await cleanupSession(sessionId);
        await sock.sendMessage(jid, { text: error("QR non disponible.") }, { quoted: msg });
        return;
    }

    // Envoyer LE QR (une seule fois)
    try {
        const dataUrl = await QRCode.toDataURL(state.qr, { margin: 1, width: 320 });
        const buffer = Buffer.from(dataUrl.split(",")[1], "base64");

        await sock.sendMessage(jid, {
            image: buffer,
            caption: `📱 *QR Code*\n\n_Session : ${sessionId}_\n\n_Scanne dans WhatsApp → Appareils connectés_`
        }, { quoted: msg });
    } catch (qrErr) {
        console.error(`[pair] QR send failed:`, qrErr);
        await cleanupSession(sessionId);
        await sock.sendMessage(jid, { text: error("Impossible d'envoyer le QR.") }, { quoted: msg });
        return;
    }

    // Attendre le scan (max 30s)
    const scanStart = Date.now();
    while (Date.now() - scanStart < QR_SCAN_TTL_MS) {
        if (state.connectedAt) {
            await sock.sendMessage(jid, { react: { text: "✅", key: msg.key } });
            return;
        }
        await new Promise(r => setTimeout(r, 500));
    }

    await cleanupSession(sessionId);
    await sock.sendMessage(jid, { text: error("QR expiré. Refais .pair.") }, { quoted: msg });
}

async function handlePairingMode(sock, msg, jid, state, sessionId, phoneNumber) {
    // Attendre le code (max 30s)
    const start = Date.now();
    while (Date.now() - start < 30000) {
        if (state.pairingCode) break;
        if (state.pairingError) {
            await cleanupSession(sessionId);
            await sock.sendMessage(jid, { text: error(`Erreur WhatsApp : ${state.pairingError}`) }, { quoted: msg });
            return;
        }
        if (state.connectedAt) {
            await sock.sendMessage(jid, { react: { text: "✅", key: msg.key } });
            return;
        }
        await new Promise(r => setTimeout(r, 300));
    }

    if (!state.pairingCode) {
        await cleanupSession(sessionId);
        await sock.sendMessage(jid, { text: error("Timeout : code de pairing non reçu.") }, { quoted: msg });
        return;
    }

    // Envoyer le code dans un bloc ``` ``` (appui = copie)
    const text =
        "🔐 *Code de pairing*\n\n" +
        "```" + state.pairingCode + "```\n\n" +
        `_Session : ${sessionId}_\n` +
        `_Numéro : +${phoneNumber}_\n\n` +
        "WhatsApp → Appareils connectés → Connecter un appareil → Connecter avec un numéro de téléphone\n\n" +
        "⏱️ Expire dans 5 minutes.";

    await sock.sendMessage(jid, { text }, { quoted: msg });

    // Attendre que l'utilisateur entre le code (max 5 min)
    const connectStart = Date.now();
    while (Date.now() - connectStart < PAIRING_CONNECT_TTL_MS) {
        if (state.connectedAt) {
            await sock.sendMessage(jid, { react: { text: "✅", key: msg.key } });
            return;
        }
        await new Promise(r => setTimeout(r, 500));
    }

    await cleanupSession(sessionId);
    await sock.sendMessage(jid, { text: error("Code non utilisé (5 min). Refais .pair.") }, { quoted: msg });
}

async function execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const config = readConfig();
    const dev = config.dev || "© Mr Marco";
    const argsList = args || [];
    const first = String(argsList[0] || "").trim();

    // ─── .pair sans args → liste ────────────────────────────
    if (!first) {
        if (!global.sessionStates) {
            return sock.sendMessage(jid, {
                text: error("Erreur interne : sessionStates non initialisé. Redémarre le bot.")
            }, { quoted: msg });
        }
        if (global.sessionStates.size === 0) {
            return sock.sendMessage(jid, {
                text: error("Aucune session active.")
            }, { quoted: msg });
        }

        const lines = [];
        for (const [id, state] of global.sessionStates) {
            let status;
            if (state.socket && state.connectedAt) status = "✅ connectée";
            else if (state.pairingCode) status = `🔐 code: ${state.pairingCode}`;
            else if (state.qr) status = "📱 QR en attente";
            else if (state.starting) status = "🚀 démarrage";
            else status = "❌ hors ligne";
            lines.push(`• ${id} — ${status}`);
        }
        lines.push("");
        lines.push("Usage : .pair <numéro>");

        return sock.sendMessage(jid, { text: `📋 *SESSIONS*\n\n${lines.join("\n")}` }, { quoted: msg });
    }

    // ─── .pair <numéro> → demande le choix ──────────────────
    const phoneNumber = first.replace(/\D/g, "");
    if (phoneNumber.length < 7 || phoneNumber.length > 15) {
        return sock.sendMessage(jid, {
            text: error("Numéro invalide (7-15 chiffres attendus).\n\nUsage : .pair 50958243482")
        }, { quoted: msg });
    }

    const customId = String(argsList[1] || "").trim().toLowerCase() || null;

    if (!global.tempPair) global.tempPair = {};
    const pairKey = `${sock.sessionId || "main"}:${jid}`;
    global.tempPair[pairKey] = {
        phoneNumber,
        customId,
        createdAt: Date.now()
    };

    const text =
        `🔐 *Nouvelle session*\n\n` +
        `Numéro : +${phoneNumber}\n\n` +
        `Choisis le mode :\n\n` +
        `1 → QR code\n` +
        `2 → Code de pairing`;

    return sock.sendMessage(jid, { text }, { quoted: msg });
}

async function handleChoice(sock, msg, pending, mode) {
    const jid = msg.key.remoteJid;

    if (pending.createdAt && Date.now() - pending.createdAt > PAIR_CHOICE_TTL_MS) {
        return sock.sendMessage(jid, { text: error("Session expirée. Refais .pair.") }, { quoted: msg });
    }

    if (typeof global.createSessionFromPair !== "function") {
        return sock.sendMessage(jid, { text: error("Fonction pairing indisponible. Redémarre.") }, { quoted: msg });
    }

    const sessionId = pending.customId || `pair-${Date.now().toString(36)}`;

    try {
        await global.createSessionFromPair({
            id: sessionId,
            phoneNumber: pending.phoneNumber,
            mode
        });
    } catch (err) {
        console.error(`[pair] createSession failed:`, err.message);
        return sock.sendMessage(jid, { text: error(`Impossible de créer la session : ${err.message}`) }, { quoted: msg });
    }

    const state = global.sessionStates?.get(sessionId);
    if (!state) {
        return sock.sendMessage(jid, { text: error("Session non trouvée après création.") }, { quoted: msg });
    }

    if (mode === "pairing") {
        await handlePairingMode(sock, msg, jid, state, sessionId, pending.phoneNumber);
    } else {
        await handleQrMode(sock, msg, jid, state, sessionId);
    }
}

module.exports = {
    name: "pair",
    alias: ["pairing", "appairer"],
    category: "tools",
    permission: "session-owner",
    desc: "Ajoute un nouvel appareil WhatsApp (QR ou pairing)",
    execute,
    handleChoice
};
