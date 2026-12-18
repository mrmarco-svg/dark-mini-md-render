const { BufferJSON, initAuthCreds } = require("@whiskeysockets/baileys");
const { storageRequest } = require("./supabase-storage");

function encode(value) {
    return JSON.parse(JSON.stringify(value, BufferJSON.replacer));
}

function decode(value) {
    return JSON.parse(JSON.stringify(value), BufferJSON.reviver);
}

async function useSupabaseAuthState(sessionId) {
    const saved = await storageRequest("auth_get", {
        sessionId,
        recordType: "creds",
        recordIds: ["creds"]
    });

    const credsRecord = Array.isArray(saved)
        ? saved.find(item => item.record_id === "creds")
        : null;

    const creds = credsRecord
        ? decode(credsRecord.payload)
        : initAuthCreds();

    async function saveRecords(records) {
        if (!records.length) return;

        for (let i = 0; i < records.length; i += 250) {
            await storageRequest("auth_set", {
                sessionId,
                records: records.slice(i, i + 250)
            });
        }
    }

    const keys = {
        get: async (type, ids) => {
            const result = await storageRequest("auth_get", {
                sessionId,
                recordType: "key",
                recordIds: ids.map(id => `${type}:${id}`)
            });

            const output = {};

            for (const record of result || []) {
                const id = record.record_id.slice(type.length + 1);
                output[id] = decode(record.payload);
            }

            return output;
        },

        set: async data => {
            const records = [];

            for (const [type, entries] of Object.entries(data || {})) {
                for (const [id, value] of Object.entries(entries || {})) {
                    records.push({
                        record_type: "key",
                        record_id: `${type}:${id}`,
                        payload: value == null ? null : encode(value)
                    });
                }
            }

            await saveRecords(records);
        }
    };

    async function saveCreds() {
        await saveRecords([{
            record_type: "creds",
            record_id: "creds",
            payload: encode(creds)
        }]);
    }

    if (!credsRecord) {
        await saveCreds();
    }

    return {
        state: { creds, keys },
        saveCreds
    };
}

module.exports = { useSupabaseAuthState };
