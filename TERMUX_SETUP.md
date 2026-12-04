# DARK-MINI-MD — QR, pairing et multi-session

## Installation Termux

Utilisez un seul canal d’installation Termux (F-Droid, GitHub ou Google Play) et ne mélangez pas les signatures. Dans le dossier du projet :

```bash
pkg update && pkg upgrade
pkg install nodejs-lts unzip git
npm install --cpu=wasm32 --ignore-scripts
npm test
```

L’option `--cpu=wasm32` est nécessaire sur Android/Termux pour que Sharp utilise son moteur WebAssembly au lieu de chercher un binaire natif `android-arm64`.

## Connexion QR

Dans `config.json` :

```json
"connectionMode": "qr",
"sessions": [
  { "id": "main", "mode": "qr", "phoneNumber": "" }
]
```

Lancez ensuite :

```bash
npm start
```

Le QR est affiché dans le terminal avec l’étiquette de la session. Scannez-le dans WhatsApp > Appareils connectés. Les credentials sont enregistrés dans `sessions/main/`. Le même QR et les mêmes statuts sont également accessibles depuis le panneau web authentifié sur le port `PORT` (par défaut 3000).

## Connexion par code de pairing

Le numéro doit être au format international, chiffres uniquement, sans `+`, espace, tiret ou parenthèses :

```json
"connectionMode": "pairing",
"sessions": [
  { "id": "main", "mode": "pairing", "phoneNumber": "509XXXXXXXX" }
]
```

Relancez :

```bash
npm start
```

Le code à 8 caractères apparaît uniquement dans le terminal. Dans WhatsApp, ouvrez Appareils connectés > Connecter un appareil > Connecter avec un numéro de téléphone. Ne partagez jamais ce code et ne le publiez pas dans un log ou une capture d’écran.

## Plusieurs sessions

Chaque session doit avoir un identifiant différent et son propre mode :

```json
"sessions": [
  { "id": "principal", "mode": "qr", "phoneNumber": "" },
  { "id": "support", "mode": "pairing", "phoneNumber": "509XXXXXXXX" }
]
```

Les credentials sont isolés dans `sessions/principal/` et `sessions/support/`. Chaque session possède son socket, son cycle de reconnexion et son statut. La commande `!sessions` est réservée au propriétaire et affiche l’état sans exposer les QR ou codes.

## Réappairage

Pour déconnecter une seule session, arrêtez le bot puis supprimez uniquement son dossier :

```bash
rm -rf sessions/support
npm start
```

Ne supprimez pas tous les dossiers `sessions/` si vous souhaitez conserver les autres appareils liés.

## Panneau web et comptes

Pour une interface web locale ou distante, définissez des identifiants avant `npm start` :

```bash
export PANEL_USER=owner
export PANEL_PASSWORD='un-mot-de-passe-long'
export PANEL_SECRET='un-secret-long-et-aleatoire'
export DATA_DIR="$PWD/data"
npm start
```

Ouvrez `http://127.0.0.1:3000`. Le compte propriétaire peut créer des sessions QR ou pairing depuis l’interface. Pour autoriser d’autres utilisateurs, définissez aussi `INVITE_CODE`; ils pourront créer leur propre compte avec le bouton d’invitation et ne verront pas les sessions des autres. Sur Render, utilisez obligatoirement un disque persistant monté dans `DATA_DIR`; consultez `RENDER_DEPLOY.md`.
