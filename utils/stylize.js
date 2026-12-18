// utils/stylize.js
// Transforme un texte en caractères Unicode stylisés (pour titres / panneaux)

const STYLES = {
    bold:          { upper: 0x1D400, lower: 0x1D41A, digits: 0x1D7CE },
    italic:        { upper: 0x1D434, lower: 0x1D44E },
    boldItalic:    { upper: 0x1D468, lower: 0x1D482 },
    fraktur:       { upper: 0x1D504, lower: 0x1D51E },
    monospace:     { upper: 0x1D670, lower: 0x1D68A, digits: 0x1D7F6 },
    fullwidth:     { upper: 0xFF21,  lower: 0xFF41,  digits: 0xFF10  },
    circled:       { upper: 0x24B6,  lower: 0x24D0  }
};

function toStyled(text, style) {
    const map = STYLES[style];
    if (!map) return text;

    let out = "";
    for (const ch of String(text)) {
        const code = ch.codePointAt(0);
        let mapped = ch;

        if (code >= 65 && code <= 90 && map.upper) {
            mapped = String.fromCodePoint(map.upper + (code - 65));
        } else if (code >= 97 && code <= 122 && map.lower) {
            mapped = String.fromCodePoint(map.lower + (code - 97));
        } else if (code >= 48 && code <= 57 && map.digits) {
            mapped = String.fromCodePoint(map.digits + (code - 48));
        }
        out += mapped;
    }
    return out;
}

// 🎯 Style par défaut : MONOSPACE (toutes les réponses du bot)
function stylizedChar(text) {
    return toStyled(text, "monospace");
}

module.exports = { stylizedChar, toStyled, STYLES };
