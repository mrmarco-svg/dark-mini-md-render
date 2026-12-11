const socialdownload = require("./socialdownload");

async function execute(sock, msg, args) {
    const previous = msg.command;
    msg.command = "facebook";
    try {
        return await socialdownload.execute(sock, msg, args);
    } finally {
        msg.command = previous;
    }
}

module.exports = {
    name: "facebook",
    alias: ["fb"],
    category: "downloader",
    execute
};
