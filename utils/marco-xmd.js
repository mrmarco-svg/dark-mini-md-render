const axios = require("axios");

const BASE_URL = String(process.env.MARCO_XMD_URL || "https://marco-xmd1.onrender.com").replace(/\/$/, "");
const client = axios.create({ baseURL: BASE_URL, timeout: 30000, headers: { Accept: "application/json" } });

async function searchLyrics(query) {
  const { data } = await client.get("/api/lyrics/search", { params: { q: query } });
  if (!data?.ok) throw new Error(data?.error || "Recherche MARCO-XMD impossible");
  return data;
}

async function downloadVideo(url, format) {
  const { data: job } = await client.post("/api/video/download", { url, format }, { timeout: 30000 });
  if (!job?.jobId) throw new Error(job?.error || "MARCO-XMD n'a pas créé de tâche");
  const deadline = Date.now() + 300000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const { data } = await client.get(`/api/video/status/${encodeURIComponent(job.jobId)}`, { timeout: 20000 });
    const rawDownloadUrl = data?.downloadUrl || data?.saveUrl || data?.url;
    const downloadUrl = rawDownloadUrl ? new URL(rawDownloadUrl, BASE_URL).toString() : null;
    if (["done", "completed", "complete", "finished"].includes(String(data?.status).toLowerCase()) && downloadUrl) {
      return { ...data, downloadUrl };
    }
    if (["error", "failed", "failure"].includes(String(data?.status).toLowerCase())) {
      throw new Error(data.error || data.message || "Téléchargement MARCO-XMD échoué");
    }
  }
  throw new Error("Le téléchargement MARCO-XMD a dépassé le délai autorisé");
}

module.exports = { BASE_URL, searchLyrics, downloadVideo };
