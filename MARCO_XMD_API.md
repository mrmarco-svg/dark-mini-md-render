# Intégration MARCO-XMD

Source configurée : `https://marco-xmd1.onrender.com`.

Endpoints utilisés par le bot :

- `GET /api/lyrics/search?q=<recherche>` : recherche musicale et paroles; renvoie `video.title`, `video.artist`, `video.url`, `video.thumbnail`, `video.duration` et `lyrics`.
- `POST /api/video/download` avec `{ "url": "...", "format": "mp3|mp4" }` : crée une tâche et renvoie `jobId`.
- `GET /api/video/status/<jobId>` : polling jusqu’à `status=done`, puis utilisation de `downloadUrl`.

Commandes reliées : `!play`, `!song`, `!musique`, `!yt`, `!lyrics`, `!lyric`, `!paroles`, `!tt`, `!tiktok`, `!fb`, `!facebook`, `!ig`, `!instagram`. Les trois familles sociales utilisent le téléchargement `format: "mp4"` et exigent une URL publique du réseau concerné. La variable `MARCO_XMD_URL` permet de remplacer le serveur sans modifier les plugins.
