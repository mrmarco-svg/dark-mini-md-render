const config = require("../config.json");

module.exports = async (sock, myJid) => {
    // Plus besoin de sock.ev.on ici, l'index s'en occupe déjà !
    try {
        await sock.sendMessage(myJid, {
            image: { url: config.logoconnect },
            caption: `> ╭━━━━━━━━━━━━━━━━⬣
> ┃➥ 🇭🇹✨ 𝐂𝐨𝐧𝐧𝐞𝐜𝐭𝐢𝐨𝐧 𝐞𝐟𝐟𝐞𝐜𝐭𝐮́𝐞 🇭🇹
> ┣━━━━━━━━━━━━━━━━⬣
> ┃➥ 𝐃𝐀𝐑𝐊-𝐌𝐈𝐍𝐈-𝐌𝐃 𝐞𝐬𝐭 𝐨𝐩𝐞𝐫𝐚𝐭𝐢𝐟 👹⚡
> ┃➥ 𝐔𝐭𝐢𝐥𝐢𝐬𝐞 *.menu* 𝐩𝐨𝐮𝐫 𝐯𝐨𝐢𝐫 𝐥𝐞𝐬 𝐜𝐨𝐦𝐦𝐚𝐧𝐝𝐞𝐬 😉
> ╰━━━━━━━━━━━━━━━━⬣
> Powered by ©Mr Marco`
        });
    } catch (err) {
        console.error("Erreur message connexion :", err);
    }
};
