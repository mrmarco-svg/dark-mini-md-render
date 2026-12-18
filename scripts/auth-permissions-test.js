const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  isSessionOwner, canUseSession, isProtectedParticipant,
  getCommandPermission, getGroupContext,
  loadSessionSettings, persistSessionSettings
} = require("../utils/helpers");

(async () => {
  const sessionA = {
    id: "alpha",
    whatsappJids: ["111111@s.whatsapp.net", "111111111111@lid"],
    whatsappJid: "111111@s.whatsapp.net"
  };
  const sessionB = {
    id: "beta",
    whatsappJids: ["222222@s.whatsapp.net", "222222222222@lid"],
    whatsappJid: "222222@s.whatsapp.net"
  };

  const ownDirect = { key: { remoteJid: "111111@s.whatsapp.net", fromMe: false } };
  const ownGroupFromMe = { key: { remoteJid: "12345@g.us", fromMe: true } };
  const otherNumber = { key: { remoteJid: "333333@s.whatsapp.net", fromMe: false } };
  const formerGlobalOwner = { key: { remoteJid: "50958243482@s.whatsapp.net", fromMe: false } };

  assert(isSessionOwner(ownDirect, sessionA), "le numéro connecté doit être reconnu");
  assert(isSessionOwner(ownGroupFromMe, sessionA), "fromMe doit reconnaître le compte connecté dans un groupe");
  assert(!isSessionOwner(otherNumber, sessionA), "un autre numéro ne doit pas devenir maître de la session");
  assert(!canUseSession(formerGlobalOwner, sessionA), "aucun propriétaire global ne doit exister");
  assert(canUseSession(ownDirect, sessionA), "l'accès à la session doit être accordé à son numéro");
  assert(!canUseSession(ownDirect, sessionB), "le propriétaire d'une session ne doit pas accéder à une autre");

  assert(getCommandPermission({ name: "control" }) === "session-owner", "control doit être réservé au propriétaire de la session");
  assert(getCommandPermission({ name: "sessions" }) === "session-owner", "sessions doit être limité à la session");
  assert(getCommandPermission({ name: "kickall" }) === "session-owner", "kickall doit être limité au propriétaire de la session");
  assert(getCommandPermission({ name: "kick" }) === "admin", "kick doit dépendre des droits admin du groupe");

  assert(isProtectedParticipant("111111@s.whatsapp.net", sessionA), "le numéro de la session doit être protégé");
  assert(isProtectedParticipant("111111111111@lid", sessionA), "le LID de la session doit être protégé");
  assert(!isProtectedParticipant("50958243482@s.whatsapp.net", sessionA), "l'ancien owner global ne doit pas être protégé dans toutes les sessions");

  const groupSock = {
    user: { id: "111111@s.whatsapp.net", lid: "111111111111@lid" },
    groupMetadata: async () => ({
      participants: [
        { id: "111111@s.whatsapp.net", admin: "admin" },
        { id: "333333@s.whatsapp.net", admin: "admin" },
        { id: "444444@s.whatsapp.net", admin: null }
      ]
    })
  };
  const ownerCommand = await getGroupContext(groupSock, ownGroupFromMe);
  assert(ownerCommand.isSenderAdmin && ownerCommand.isBotAdmin, "le numéro connecté et le bot doivent être reconnus comme un seul compte admin");
  const otherAdminCommand = await getGroupContext(groupSock, {
    key: { remoteJid: "12345@g.us", participant: "333333@s.whatsapp.net" }
  });
  assert(otherAdminCommand.isSenderAdmin && otherAdminCommand.isBotAdmin, "un autre admin doit être détecté séparément en mode public");
  const nonAdminCommand = await getGroupContext(groupSock, {
    key: { remoteJid: "12345@g.us", participant: "444444@s.whatsapp.net" }
  });
  assert(!nonAdminCommand.isSenderAdmin && nonAdminCommand.isBotAdmin, "un membre ordinaire ne doit pas être considéré admin");

  const control = require("../plugins/control");
  const controlTemp = fs.mkdtempSync(path.join(os.tmpdir(), "dark-mini-control-"));
  const controlState = {
    id: "control-test",
    settingsPath: path.join(controlTemp, "settings.json"),
    settings: { publicmode: false, welcome: true, reactstatus: true },
    publicmode: false,
    welcome: true,
    reactstatus: true
  };
  const otherState = { id: "untouched", publicmode: false, welcome: true, reactstatus: true };
  global.sessionStates = new Map([[controlState.id, controlState], [otherState.id, otherState]]);
  const replies = [];
  const controlSock = {
    sessionId: controlState.id,
    sendMessage: async (_jid, content) => replies.push(content.text)
  };
  try {
    await control.execute(controlSock, {
      key: { remoteJid: "111111@s.whatsapp.net" },
      message: { conversation: ".public on" }
    });
    assert.strictEqual(controlState.publicmode, true, ".public on doit activer le mode public");
    await control.execute(controlSock, {
      key: { remoteJid: "111111@s.whatsapp.net" },
      message: { conversation: ".private on" }
    });
    assert.strictEqual(controlState.publicmode, false, ".private on doit activer le mode privé");
    await control.execute(controlSock, {
      key: { remoteJid: "111111@s.whatsapp.net" },
      message: { conversation: ".welcome off" }
    });
    assert.strictEqual(controlState.welcome, false, ".welcome off doit être appliqué à la session");
    await control.execute(controlSock, {
      key: { remoteJid: "111111@s.whatsapp.net" },
      message: { conversation: ".reactstatus off" }
    });
    assert.strictEqual(controlState.reactstatus, false, ".reactstatus off doit être appliqué à la session");
    assert.deepStrictEqual(
      { publicmode: otherState.publicmode, welcome: otherState.welcome, reactstatus: otherState.reactstatus },
      { publicmode: false, welcome: true, reactstatus: true },
      "modifier une session ne doit pas modifier les autres"
    );
    assert.strictEqual(replies.length, 4, "chaque réglage doit confirmer son changement");
  } finally {
    global.sessionStates = undefined;
    fs.rmSync(controlTemp, { recursive: true, force: true });
  }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "dark-mini-settings-"));
  try {
    const settingsPath = path.join(temp, "alpha", "settings.json");
    const state = { settingsPath, settings: { publicmode: false } };
    persistSessionSettings(state, { publicmode: true, welcome: false });
    const reloaded = loadSessionSettings(settingsPath, { publicmode: false, welcome: true });
    assert.deepStrictEqual(reloaded, { publicmode: true, welcome: false }, "les réglages doivent persister");
    const otherSettings = loadSessionSettings(path.join(temp, "beta", "settings.json"), { publicmode: false });
    assert.deepStrictEqual(otherSettings, { publicmode: false }, "les réglages doivent rester isolés entre sessions");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }

  console.log("Auth permission tests passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
