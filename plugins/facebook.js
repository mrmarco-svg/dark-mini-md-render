const socialdownload = require("./socialdownload");

module.exports = {
    name: "facebook",
    alias: ["fb"],
    category: "downloader",
    permission: "public",

    async execute(sock, msg, args) {
        // socialdownload détecte "facebook" via le texte ".fb ..." ou ".facebook ..."
        return await socialdownload.execute(sock, msg, args);
    }
};
