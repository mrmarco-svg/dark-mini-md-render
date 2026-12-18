const socialdownload = require("./socialdownload");

module.exports = {
    name: "tiktok",
    alias: ["tt"],
    category: "downloader",
    permission: "public",

    async execute(sock, msg, args) {
        // socialdownload détecte "tiktok" via le texte ".tt ..." ou ".tiktok ..."
        return await socialdownload.execute(sock, msg, args);
    }
};
