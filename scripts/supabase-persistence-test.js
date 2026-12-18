const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.DARKMINI_STORAGE_URL = "https://vxylyraodliughucezqx.supabase.co/functions/v1/darkmini-storage";
process.env.DARKMINI_STORAGE_SECRET = "test-only-secret-value-that-is-not-a-real-secret-000000";

const auth = new Map();
const sessions = new Map();
const settings = new Map();
const users = new Map();
const batchSizes = [];
let forcedResponse = null;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify({ data }), { status, headers: { "content-type": "application/json" } });
}

global.fetch = async (_url, options) => {
  assert.equal(options.headers["x-darkmini-secret"], process.env.DARKMINI_STORAGE_SECRET, "the Edge Function secret header must be sent");
  if (forcedResponse) return forcedResponse();
  const body = JSON.parse(options.body);
  let data;
  switch (body.action) {
    case "auth_get": {
      const prefix = `${body.sessionId}:`;
      data = [...auth.entries()]
        .filter(([key, row]) => key.startsWith(prefix) && row.record_type === body.recordType && (!body.recordIds || body.recordIds.includes(row.record_id)))
        .map(([, row]) => ({ ...row }));
      break;
    }
    case "auth_set": {
      batchSizes.push(body.records.length);
      for (const row of body.records) {
        const key = `${body.sessionId}:${row.record_type}:${row.record_id}`;
        if (row.payload === null) auth.delete(key);
        else auth.set(key, { ...row });
      }
      data = body.records.length;
      break;
    }
    case "sessions_list": data = [...sessions.values()].map((row) => ({ ...row })); break;
    case "sessions_upsert": sessions.set(body.id, { id: body.id, mode: body.mode, phone_number: body.phoneNumber, panel_owner: body.panelOwner }); data = null; break;
    case "sessions_delete": data = sessions.delete(body.id); break;
    case "settings_get": data = settings.get(body.sessionId) || {}; break;
    case "settings_upsert": settings.set(body.sessionId, body.settings); data = null; break;
    case "panel_users_list": data = [...users.values()].map((row) => ({ ...row })); break;
    case "panel_users_upsert": users.set(body.username, { username: body.username, role: body.role, salt: body.salt, password_hash: body.passwordHash }); data = null; break;
    default: return jsonResponse({ error: "unknown_action" }, 400);
  }
  return jsonResponse(data);
};
const mockFetch = global.fetch;

(async () => {
  const { storageRequest } = require("../utils/supabase-storage");
  const persistence = require("../utils/supabase-persistence");
  const { useSupabaseAuthState } = require("../utils/supabase-auth-state");
  const baileys = await import("@whiskeysockets/baileys");

  await assert.rejects(() => storageRequest("not-an-action"), /non autorisée/);
  forcedResponse = async () => new Response("not-json", { status: 200 });
  await assert.rejects(() => storageRequest("sessions_list"), /JSON Supabase invalide/);
  forcedResponse = async () => jsonResponse({}, 503);
  await assert.rejects(() => storageRequest("sessions_list"), /Supabase sessions_list/);
  forcedResponse = async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 });
  await assert.rejects(() => storageRequest("sessions_list"), /malformée/);
  forcedResponse = null;
  process.env.DARKMINI_STORAGE_TIMEOUT_MS = "5";
  global.fetch = (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      reject(error);
    }, { once: true });
  });
  await assert.rejects(() => storageRequest("sessions_list"), /Délai Supabase dépassé/);
  global.fetch = mockFetch;
  delete process.env.DARKMINI_STORAGE_TIMEOUT_MS;

  const first = await useSupabaseAuthState("session-a", { baileys });
  assert.ok(first.state.creds && typeof first.saveCreds === "function", "new credentials should initialize");
  await first.saveCreds();
  await first.state.keys.set({
    "app-state-sync-key": {
      key1: {
        keyData: Buffer.from([1, 2, 3]),
        fingerprint: { rawId: 7, currentIndex: 0, deviceIndexes: [1] }
      },
      key2: { keyData: Buffer.from([4, 5, 6]), fingerprint: { rawId: 8, currentIndex: 0, deviceIndexes: [] } }
    }
  });
  const restored = await useSupabaseAuthState("session-a", { baileys });
  const gotKeys = await restored.state.keys.get("app-state-sync-key", ["key1", "key2"]);
  assert.ok(gotKeys.key1 instanceof baileys.proto.Message.AppStateSyncKeyData, "app-state-sync-key must be reconstructed as Baileys protobuf");
  assert.deepStrictEqual(Buffer.from(gotKeys.key1.keyData), Buffer.from([1, 2, 3]), "protobuf buffer data must round-trip");
  await restored.state.keys.set({ "app-state-sync-key": { key1: null } });
  const afterDelete = await restored.state.keys.get("app-state-sync-key", ["key1"]);
  assert.deepStrictEqual(afterDelete, {}, "null key must delete persisted record");

  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), "darkmini-legacy-auth-"));
  try {
    const legacyState = await baileys.useMultiFileAuthState(legacyDir);
    legacyState.state.creds.account = { testMarker: "legacy-creds" };
    await legacyState.saveCreds();
    await legacyState.state.keys.set({ "pre-key": { "1": { key: Buffer.from([9, 8, 7]) } } });
    process.env.DARKMINI_IMPORT_LOCAL_DATA = "true";
    const imported = await useSupabaseAuthState("legacy-session", { baileys, legacyAuthDir: legacyDir });
    assert.equal(imported.state.creds.account.testMarker, "legacy-creds", "explicit legacy import must restore old credentials");
    const importedKeys = await imported.state.keys.get("pre-key", ["1"]);
    assert.deepStrictEqual(Buffer.from(importedKeys["1"].key), Buffer.from([9, 8, 7]), "explicit legacy import must restore Signal keys");
  } finally {
    delete process.env.DARKMINI_IMPORT_LOCAL_DATA;
    fs.rmSync(legacyDir, { recursive: true, force: true });
  }

  auth.set("partial-session:key:pre-key:1", { session_id: "partial-session", record_type: "key", record_id: "pre-key:1", payload: { key: { type: "Buffer", data: [1] } } });
  await assert.rejects(() => useSupabaseAuthState("partial-session", { baileys }), /clés présentes sans credentials/);

  await restored.state.keys.set({ prekey: Object.fromEntries(Array.from({ length: 251 }, (_, i) => [`k${i}`, { key: Buffer.from([i % 255]) }])) });
  await persistence.flushStorageWrites();
  assert.ok(batchSizes.includes(250) && batchSizes.includes(1), "writes must be chunked to 250 records max");
  assert.ok(batchSizes.every((size) => size <= 250), "no RPC batch may exceed 250 records");

  await Promise.all([
    persistence.upsertSession({ id: "session-a", mode: "qr", phoneNumber: "", owner: "owner" }),
    persistence.upsertSession({ id: "session-b", mode: "pairing", phoneNumber: "50912345678", owner: "operator" })
  ]);
  const listed = await persistence.listSessions();
  assert.deepStrictEqual(listed.map((row) => row.id).sort(), ["session-a", "session-b"]);
  assert.equal(listed.find((row) => row.id === "session-b").mode, "pairing");
  await persistence.upsertSessionSettings("session-a", { welcome: false, publicmode: true });
  assert.deepStrictEqual(await persistence.getSessionSettings("session-a"), { welcome: false, publicmode: true });
  await persistence.upsertPanelUser({ username: "owner", role: "owner", salt: "0123456789abcdef", hash: "a".repeat(128) });
  assert.equal((await persistence.listPanelUsers())[0].username, "owner");
  assert.equal(await persistence.deleteSession("session-b"), true);
  assert.deepStrictEqual((await persistence.listSessions()).map((row) => row.id), ["session-a"]);

  await persistence.flushStorageWrites();
  console.log("Supabase persistence tests passed (mock Edge Function; no live credentials used).");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
