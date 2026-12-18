const fs = require("fs");
const { BufferJSON, initAuthCreds } = require("@whiskeysockets/baileys");
const { storageRequest } = require("./supabase-storage");
const { enqueueStorageWrite } = require("./supabase-persistence");

const AUTH_KEY_TYPES = ["pre-key", "session", "sender-key", "sender-key-memory", "app-state-sync-key", "app-state-sync-version", "lid-mapping", "device-list", "tctoken", "identity-key", "message-secret"];

function encode(value) {
    return JSON.parse(JSON.stringify(value, BufferJSON.replacer));
}

function decode(value) {
    return JSON.parse(JSON.stringify(value), BufferJSON.reviver);
}

function recordMap(records, expectedType) {
    if (!Array.isArray(records)) throw new Error("Réponse auth_get invalide");
    const map = new Map();
    for (const record of records) {
        if (record?.record_type !== expectedType || typeof record.record_id !== "string") continue;
        map.set(record.record_id, record.payload);
    }
    return map;
}

function decodeLegacyId(type, encodedId) {
    if (type === "sender-key") return encodedId.replace(/--/g, "::");
    if (type === "app-state-sync-key") return encodedId.replace(/__/g, "/");
    return encodedId;
}

async function readLegacyAuthState(folder, baileys) {
    const legacy = await baileys.useMultiFileAuthState(folder);
    const filenames = await fs.promises.readdir(folder);
    const records = [];
    for (const type of AUTH_KEY_TYPES) {
        const prefix = `${type.replace(/\//g, "__").replace(/:/g, "-")}-`;
        const longerPrefixes = AUTH_KEY_TYPES.filter(other => other !== type && other.startsWith(`${type}-`))
            .map(other => `${other.replace(/\//g, "__").replace(/:/g, "-")}-`);
        const ids = filenames.filter(filename => filename.startsWith(prefix) && filename.endsWith(".json") && !longerPrefixes.some(p => filename.startsWith(p)))
            .map(filename => decodeLegacyId(type, filename.slice(prefix.length, -5)));
        if (!ids.length) continue;
        const values = await legacy.state.keys.get(type, ids);
        for (const [id, value] of Object.entries(values || {})) {
            if (value != null) records.push({ record_type: "key", record_id: `${type}:${id}`, payload: encode(value) });
        }
    }
    return { creds: legacy.state.creds, records };
}

async function useSupabaseAuthState(sessionId, options = {}) {
    const id = String(sessionId || "");
    if (!/^[a-z0-9_-]{1,40}$/.test(id)) throw new Error("Identifiant de session invalide");
    const baileys = options.baileys || await import("@whiskeysockets/baileys");
    const saved = recordMap(await storageRequest("auth_get", {
        sessionId: id, recordType: "creds", recordIds: ["creds"]
    }), "creds");
    const savedKeys = recordMap(await storageRequest("auth_get", {
        sessionId: id, recordType: "key"
    }), "key");
    const credsPayload = saved.get("creds");
    if (!credsPayload && savedKeys.size) {
        throw new Error(`État Supabase incomplet pour ${id}: clés présentes sans credentials; refus de démarrer une session vide.`);
    }
    let creds;
    let importedRecords = [];
    if (!credsPayload && process.env.DARKMINI_IMPORT_LOCAL_DATA === "true" && options.legacyAuthDir && fs.existsSync(options.legacyAuthDir)) {
        const legacy = await readLegacyAuthState(options.legacyAuthDir, baileys);
        creds = legacy.creds;
        importedRecords = legacy.records;
        await enqueueStorageWrite(`auth:${id}`, async () => {
            for (let offset = 0; offset < importedRecords.length; offset += 250) {
                await storageRequest("auth_set", { sessionId: id, records: importedRecords.slice(offset, offset + 250) });
            }
            await storageRequest("auth_set", { sessionId: id, records: [{ record_type: "creds", record_id: "creds", payload: encode(creds) }] });
        });
    } else {
        creds = credsPayload ? decode(credsPayload) : initAuthCreds();
    }

    async function saveRecords(records) {
        for (let offset = 0; offset < records.length; offset += 250) {
            await storageRequest("auth_set", {
                sessionId: id,
                records: records.slice(offset, offset + 250)
            });
        }
    }

    const keys = {
        get: async (type, ids) => {
            if (!Array.isArray(ids)) throw new Error("Liste de clés invalide");
            const recordIds = ids.map(keyId => `${type}:${keyId}`);
            const records = recordMap(await storageRequest("auth_get", {
                sessionId: id, recordType: "key", recordIds
            }), "key");
            const output = {};
            for (const recordId of recordIds) {
                if (!records.has(recordId)) continue;
                const keyId = recordId.slice(String(type).length + 1);
                let value = decode(records.get(recordId));
                if (type === "app-state-sync-key" && value != null) {
                    const AppStateSyncKeyData = baileys.proto?.Message?.AppStateSyncKeyData;
                    if (!AppStateSyncKeyData?.fromObject) throw new Error("Baileys AppStateSyncKeyData indisponible");
                    value = AppStateSyncKeyData.fromObject(value);
                }
                output[keyId] = value;
            }
            return output;
        },
        set: async data => {
            const records = [];
            for (const [type, entries] of Object.entries(data || {})) {
                if (!entries || typeof entries !== "object" || Array.isArray(entries)) continue;
                for (const [keyId, value] of Object.entries(entries)) {
                    records.push({
                        record_type: "key",
                        record_id: `${type}:${keyId}`,
                        payload: value == null ? null : encode(value)
                    });
                }
            }
            if (records.length) await enqueueStorageWrite(`auth:${id}`, () => saveRecords(records));
        }
    };

    async function saveCreds() {
        await enqueueStorageWrite(`auth:${id}`, () => saveRecords([{
            record_type: "creds", record_id: "creds", payload: encode(creds)
        }]));
    }

    if (!credsPayload && !importedRecords.length && !savedKeys.size) await saveCreds();
    return { state: { creds, keys }, saveCreds };
}

module.exports = { useSupabaseAuthState, encode, decode, readLegacyAuthState };
