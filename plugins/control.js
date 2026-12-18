const { persistSessionSettings } = require("../utils/helpers");
const { panel, error } = require("../utils/ui");

module.exports = {
    name: "control",
    alias: ["welcome", "autostatus", "reactstatus", "public", "private"],
    permission: "session-owner",
    async execute(sock, msg) {
        const jid = msg.key.remoteJid;
        const state = global.sessionStates?.get(sock.sessionId);
        if (!state) {
            return sock.sendMessage(jid, { text: error("Session introuvable.") }, { quoted: msg });
        }

        const body = (
            msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            ""
        ).trim().toLowerCase();

        // ✅ FIX : /\b(on|off)\b/ au lieu de /\\b(on|off)\\b/
        const value = body.match(/\b(on|off)\b/)?.[1];

        // ─── Welcome / Goodbye ──────────────────────────────────
        if (body.includes("welcome")) {
            const next = value ? value === "on" : !state.welcome;
            persistSessionSettings(state, { welcome: next });
            return sock.sendMessage(
                jid,
                { text: panel("CONFIGURATION", [`Welcome : ${next ? "ON" : "OFF"}`]) },
                { quoted: msg }
            );
        }

        // ─── Réactions auto aux statuts ─────────────────────────
        if (body.includes("autostatus") || body.includes("reactstatus")) {
            const next = value ? value === "on" : !state.reactstatus;
            persistSessionSettings(state, { reactstatus: next });
            return sock.sendMessage(
                jid,
                {
                    text: panel("RÉACTIONS STATUT", [
                        `Auto-status : ${next ? "ON" : "OFF"}`,
                        next
                            ? "Le bot réagira aux statuts récents."
                            : "Les réactions automatiques sont désactivées."
                    ])
                },
                { quoted: msg }
            );
        }

        // ─── Mode public / privé ────────────────────────────────
        if (body.includes("public") || body.includes("private")) {
            const isPrivateCommand = /\bprivate\b/.test(body) && !/\bpublic\b/.test(body);
            let nextPublic;
            if (value) {
                nextPublic = isPrivateCommand ? value === "off" : value === "on";
            } else {
                nextPublic = !state.publicmode;
            }
            persistSessionSettings(state, { publicmode: nextPublic });
            return sock.sendMessage(
                jid,
                {
                    text: panel("MODE D’ACCÈS", [
                        `Public : ${nextPublic ? "ON" : "OFF"}`,
                        nextPublic
                            ? "Les autres utilisateurs peuvent utiliser les commandes publiques."
                            : "Seul le numéro connecté à cette session peut utiliser le bot."
                    ])
                },
                { quoted: msg }
            );
        }

        // ─── Aide ───────────────────────────────────────────────
        return sock.sendMessage(
            jid,
            {
                text: panel("CONFIGURATION", [
                    ".public on|off",
                    ".private on|off",
                    ".reactstatus on|off",
                    ".welcome on|off"
                ])
            },
            { quoted: msg }
        );
    }
};
