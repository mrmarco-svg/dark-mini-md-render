# Déployer DARK-MINI-MD sur Render

## Architecture livrée

Le service est un **Web Service Node.js** qui écoute `0.0.0.0` sur `process.env.PORT`. L’URL Render affiche un portail de connexion et non les QR directement. Les comptes sont persistés dans `DATA_DIR/users.json`, les sessions WhatsApp dans `DATA_DIR/sessions/<id>/` et le registre dans `DATA_DIR/sessions.json`.

Chaque utilisateur créé avec le code d’invitation ne voit que ses sessions. Le compte défini par `PANEL_USER` est propriétaire et peut voir toutes les sessions. Les QR et codes de pairing ne sont renvoyés qu’après authentification et restent temporaires.

## Déploiement recommandé

1. Poussez le projet dans un dépôt Git privé.
2. Dans Render, créez un **Web Service** avec `npm install --ignore-scripts` comme commande de build et `npm start` comme commande de démarrage. Le manifeste utilise le plan `0.5c-512mb`, car le plan gratuit ne prend pas en charge les disques persistants.
3. Ajoutez un **Persistent Disk** nommé `dark-mini-data`, monté sur `/data`. Sans ce disque, un redéploiement ou un redémarrage peut perdre les credentials WhatsApp et les comptes locaux.
4. Configurez les variables suivantes dans Render :

```text
NODE_ENV=production
DATA_DIR=/data
PANEL_USER=owner
PANEL_PASSWORD=<mot-de-passe-fort>
PANEL_SECRET=<secret-aleatoire-long>
INVITE_CODE=<code-a-partager-aux-utilisateurs-autorises>
ONLY_USER_SESSIONS=true
```

`PANEL_SECRET` doit rester stable après chaque redémarrage. `PANEL_PASSWORD`, `PANEL_SECRET` et `INVITE_CODE` ne doivent jamais être commités dans Git ni ajoutés à une URL.

5. Ouvrez l’URL HTTPS Render. Connectez-vous avec `PANEL_USER` et `PANEL_PASSWORD`, puis créez une session en mode QR ou pairing.

## QR et pairing

En mode QR, ouvrez WhatsApp > Appareils connectés > Connecter un appareil et scannez le QR affiché par la carte de session. En mode pairing, fournissez le numéro international sans `+`, espace ou tiret, puis saisissez le code temporaire dans WhatsApp. Le code est retiré après quelques minutes et ne doit pas être copié dans un ticket ou un log public.

## Persistance et limites Render

Un disque persistant est indispensable pour Baileys avec `useMultiFileAuthState`. Le stockage JSON fourni ici est adapté à un déploiement mono-instance. Le manifeste attache donc un disque à une seule instance. N’exécutez pas plusieurs instances web partageant le même dossier de sessions. Pour une plateforme multi-région ou une forte charge, migrez le registre utilisateurs vers PostgreSQL et les credentials vers un stockage chiffré transactionnel, tout en gardant un verrou par session WhatsApp.

Le plan gratuit Render peut ne pas proposer de disque persistant selon les règles actuelles de Render. Dans ce cas, utilisez un plan compatible ou acceptez que les sessions devront être réappairées après perte du disque. La disponibilité de WhatsApp dépend aussi du réseau, des limites de la plateforme et de la politique WhatsApp ; aucun mécanisme de diffusion massive ou de contournement n’est ajouté.

## Invitations

Si `INVITE_CODE` est défini, le bouton « Créer un accès invité » permet de créer un compte opérateur avec un mot de passe d’au moins 10 caractères. Ne partagez le code d’invitation qu’avec les personnes autorisées. Si aucune invitation n’est souhaitée, omettez `INVITE_CODE` : seul le compte propriétaire pourra se connecter.

## Vérification locale avant publication

```bash
npm install --ignore-scripts
npm test
NODE_ENV=production DATA_DIR=/tmp/dark-mini-data PORT=3000 \
PANEL_USER=owner PANEL_PASSWORD='un-mot-de-passe-local-long' \
PANEL_SECRET='un-secret-local-long' npm start
```

Puis ouvrez `http://127.0.0.1:3000`. Pour Termux, conservez l’installation `npm install --cpu=wasm32 --ignore-scripts` indiquée dans `TERMUX_SETUP.md`.

`ONLY_USER_SESSIONS=true` empêche le chargement d’une ancienne session `main` et laisse le panneau vide jusqu’à la création d’une session par un utilisateur. Une session QR n’affiche que le QR ; une session pairing n’affiche que le code de pairing.
