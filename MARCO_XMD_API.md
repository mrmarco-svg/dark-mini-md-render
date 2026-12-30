# MARCO-XMD Developer API

Base URL : `https://marco-xmd1.onrender.com/api/v1`

Auth : `Authorization: Bearer mrc-ly-...` (clé créée dans API Manager)

## Variables d'environnement

| Variable | Description |
|----------|-------------|
| `MARCO_XMD_API_KEY` | Clé Bearer `mrc-ly-...` (obligatoire) |
| `MARCO_XMD_ORIGIN`  | Origine sans `/api/v1` (défaut : `https://marco-xmd1.onrender.com`) |
| `MARCO_XMD_API_URL` | URL complète `/api/v1` (optionnelle, sinon déduite) |

## Endpoints utilisés par le bot

| Fonction | Endpoint | Permission |
|----------|----------|------------|
| `searchLyrics(q)` | `GET /lyrics/search?q=...` | `lyrics:read` |
| `downloadVideo(url, format)` | `POST /video/download` + `GET /video/status/:jobId` + `GET /video/save/:jobId` | `video:download`, `video:status` |
| `voiceStatus()` | `GET /voice/status` | `voice:read` |
| `generateVoice(...)` | `POST /voice/generate` | `voice:generate` |
| `getServices()` | `GET /services` | (catalogue) |

> ⚠️ Le bot télécharge le **Buffer** lui-même avec le Bearer, puis passe le Buffer à Baileys. Baileys ne sait pas envoyer de `Authorization` sur un `{ video: { url } }`.

## Quotas

- 100 requêtes/jour par clé (configurable dans API Manager)
- 60 requêtes/minute par clé

## Erreurs

```json
{"error":{"code":"insufficient_permissions","message":"La permission video:download est requise."}}
