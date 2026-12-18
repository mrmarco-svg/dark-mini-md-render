const { stylizedChar } = require("./stylize");

// Stylise une chaîne en monospace (emojis/accents restent intacts)
function s(value) {
    if (value === null || value === undefined) return "";
    return stylizedChar(String(value));
}

function panel(title, lines = [], footer = "© Mr Marco") {
    const safeLines = Array.isArray(lines) ? lines : [lines];

    return [
        `╭─〔 ${s(title)} 〕`,
        ...safeLines
            .filter((l) => l !== null && l !== undefined && String(l).length > 0)
            .map((line) => `│ ${s(line)}`),
        "╰────────────────────",
        s(footer)
    ].join("\n");
}

// ✅ Ici on NE stylise PAS : panel() s'en charge
function error(message) {
    return panel("ERREUR", [`× ${message}`]);
}

function info(message) {
    return panel("INFORMATION", [`· ${message}`]);
}

function progress(message) {
    return panel("TRAITEMENT", [`… ${message}`]);
}

function success(message) {
    return panel("TERMINÉ", [`✓ ${message}`]);
}

module.exports = { panel, error, info, progress, success };
