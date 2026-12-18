const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { ROOT } = require("./helpers");

let sharp;
try {
    sharp = require("sharp");
} catch {
    console.warn("⚠️ sharp non installé");
}

function isHttpUrl(value) {
    return /^https?:\/\//i.test(String(value || ""));
}

async function loadImage(source, opts = {}) {
    if (!source) return null;
    const { resize = null, jpegQuality = 75 } = opts;
    let buffer;

    if (isHttpUrl(source)) {
        const res = await axios.get(source, {
            responseType: "arraybuffer",
            timeout: 15000
        });
        buffer = Buffer.from(res.data);
    } else {
        const resolved = path.isAbsolute(source) ? source : path.join(ROOT, source);
        if (!fs.existsSync(resolved)) throw new Error(`Image introuvable : ${resolved}`);
        buffer = fs.readFileSync(resolved);
    }

    if (sharp) {
        let pipeline = sharp(buffer);
        if (resize) {
            pipeline = pipeline.resize(resize, resize, { fit: "cover", position: "center" });
        }
        buffer = await pipeline.jpeg({ quality: jpegQuality, mozjpeg: true }).toBuffer();
    }

    return buffer;
}

module.exports = { loadImage, isHttpUrl };
