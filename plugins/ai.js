const axios = require("axios");
const { panel, error, progress } = require("../utils/ui");
const { stylizedChar } = require("../utils/stylize");

const PROVIDERS = [
    {
        name: "OpenAI",
        key: "OPENAI_API_KEY",
        baseUrl: String(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
        model: process.env.OPENAI_MODEL || "gpt-4o-mini"
    },
    {
        name: "Grok",
        key: "XAI_API_KEY",
        baseUrl: String(process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, ""),
        // ⚠️ "grok-4.7" n'existe pas. Modèles valides : grok-2-1212, grok-3, grok-beta
        model: process.env.XAI_MODEL || "grok-3"
    },
    {
        name: "Groq",
        key: "GROQ_API_KEY",
        baseUrl: String(process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
    }
];

async function askProvider(provider, query) {
    const apiKey = process.env[provider.key];
    if (!apiKey) throw new Error(`${provider.name} non configuré`);

    const response = await axios.post(`${provider.baseUrl}/chat/completions`, {
        model: provider.model,
        messages: [
            {
                role: "system",
                content: "Tu es l’assistant IA de DARK-MINI-MD. Réponds clairement et utilement en français, sauf si l’utilisateur demande une autre langue. Évite les emojis dans les réponses techniques."
            },
            { role: "user", content: query }
        ],
        temperature: 0.7,
        max_tokens: 1200
    }, {
        timeout: 45000,
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
        }
    });

    const text = response.data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`${provider.name} a renvoyé une réponse vide`);
    return { text, provider: provider.name, model: provider.model };
}

async function askWithFallback(query) {
    const errors = [];
    for (const provider of PROVIDERS) {
        const configuredKey = process.env[provider.key];
        if (!configuredKey) continue;

        // Les clés Groq commencent par gsk_. Ne jamais envoyer une telle clé à l’API xAI.
        if (provider.key === "XAI_API_KEY" && /^gsk_/i.test(configuredKey)) {
            console.warn("⚠️ XAI_API_KEY semble être une clé Groq (gsk_...), skip.");
            continue;
        }

        try {
            return await askProvider(provider, query);
        } catch (providerError) {
            errors.push(
                `${provider.name}: ${providerError.response?.data?.error?.message || providerError.message}`
            );
            console.warn(`Provider IA ${provider.name} indisponible :`, providerError.message);
        }
    }
    if (!errors.length) throw new Error("Aucun fournisseur IA configuré");
    throw new Error(errors.join(" | "));
}

module.exports = {
    name: "ai",
    alias: ["gpt", "ia", "bot", "ask"],
    category: "utils",
    async execute(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const query = (args || []).join(" ").trim();

        if (!query) {
            return sock.sendMessage(
                jid,
                { text: error("Pose-moi une question après la commande.") },
                { quoted: msg }
            );
        }

        try {
            await sock.sendMessage(jid, { react: { text: "🧠", key: msg.key } });
            await sock.sendMessage(
                jid,
                { text: progress("Réflexion IA en cours…") },
                { quoted: msg }
            );

            const result = await askWithFallback(query);

            // ✅ Stylise la réponse IA en monospace
            const styledReply = stylizedChar(result.text);

            await sock.sendMessage(jid, {
                text: `${panel("RÉPONSE IA", [`Fournisseur : ${result.provider}`], "DARK-MINI-MD")}\n\n${styledReply}`
            }, { quoted: msg });
        } catch (providerError) {
            console.error("Erreur IA :", providerError.message);
            await sock.sendMessage(jid, {
                text: error("Aucun fournisseur IA n’est disponible. Configure OPENAI_API_KEY, XAI_API_KEY ou GROQ_API_KEY dans Render.")
            }, { quoted: msg });
        }
    }
};
