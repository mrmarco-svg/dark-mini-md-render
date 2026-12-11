const socialdownload = require("./socialdownload");

async function execute(sock, msg, args) {
    const previous = msg.command;
    msg.command = "tiktok";
    try {
        return await socialdownload.execute(sock, msg, args);
    } finally {
        msg.command = previous;
    }
}

module.exports = {
    name: "tiktok",
    alias: ["tt"],
    category: "downloader",
    execute
};
