# Déployer DARK-MINI-MD sur Render

## Architecture livrée

Le service est un **Web Service Node.js** qui écoute `0.0.0.0` sur `process.env.PORT`. L’URL Render affiche un portail de connexion et non les QR directement. En production, Supabase conserve les comptes, réglages, registre de sessions et credentials Baileys via l’Edge Function `darkmini-storage`.

Chaque utilisateur créé avec le code d’invitation ne voit que ses sessions. Le compte défini par `PANEL_USER` est propriétaire et peut voir toutes les sessions. Les QR et codes de pairing ne sont renvoyés qu’après authentification et restent temporaires.

## Déploiement recommandé

1. Poussez le projet dans un dépôt Git privé.
2. Dans Render, utilisez le service existant avec `npm install --ignore-scripts` comme commande de build et `npm start` comme commande de démarrage. La persistance applicative ne dépend pas d’un disque Render.
3. Configurez les variables suivantes dans Render :

```text
NODE_ENV=production
DATA_DIR=/data
PANEL_USER=owner
PANEL_PASSWORD=<mot-de-passe-fort>
PANEL_SECRET=<secret-aleatoire-long>
INVITE_CODE=<code-a-partager-aux-utilisateurs-autorises>
ONLY_USER_SESSIONS=true
DARKMINI_STORAGE_URL=https://vxylyraodliughucezqx.supabase.co/functions/v1/darkmini-storage
DARKMINI_STORAGE_SECRET=<secret-rpc-configure-dans-render-seulement>
DARKMINI_IMPORT_LOCAL_DATA=false
```

`PANEL_SECRET` doit rester stable après chaque redémarrage. `PANEL_PASSWORD`, `PANEL_SECRET` et `INVITE_CODE` ne doivent jamais être commités dans Git ni ajoutés à une URL.

`DARKMINI_STORAGE_SECRET` doit correspondre au secret configuré pour l’Edge Function; ne l’imprimez jamais dans les logs. Le bot n’utilise pas de clé `service_role`. Pour importer une seule fois d’anciens fichiers du disque, vérifiez d’abord que les tables Supabase sont vides, activez temporairement `DARKMINI_IMPORT_LOCAL_DATA=true`, puis remettez-la à `false` après validation. En production, une panne Supabase empêche le démarrage au lieu de basculer vers des fichiers locaux.

4. Ouvrez l’URL HTTPS Render. Connectez-vous avec `PANEL_USER` et `PANEL_PASSWORD`, puis créez une session en mode QR ou pairing.

## QR et pairing

En mode QR, ouvrez WhatsApp > Appareils connectés > Connecter un appareil et scannez le QR affiché par la carte de session. En mode pairing, fournissez le numéro international sans `+`, espace ou tiret, puis saisissez le code temporaire dans WhatsApp. Le code est retiré après quelques minutes et ne doit pas être copié dans un ticket ou un log public.

## Persistance et limites Render

Les données essentielles sont conservées dans Supabase; aucun disque Render additionnel n’est requis pour les sessions WhatsApp ou les comptes. En développement seulement, si Supabase n’est pas configuré, le bot utilise les fichiers locaux. Les requêtes concurrentes vers les tables d’état Baileys et les réglages sont sérialisées par clé dans le processus.

La disponibilité du bot dépend aussi du réseau et de la disponibilité de Supabase, de Render et de WhatsApp; aucun mécanisme de diffusion massive ou de contournement n’est ajouté.

## Invitations

Si `INVITE_CODE` est défini, le bouton « Créer un accès invité » permet de créer un compte opérateur avec un mot de passe d’au moins 10 caractères. Ne partagez le code d’invitation qu’avec les personnes autorisées. Si aucune invitation n’est souhaitée, omettez `INVITE_CODE` : seul le compte propriétaire pourra se connecter.

## Vérification locale avant publication

```bash
npm install --ignore-scripts
npm test
npm run test:admin
npm run test:auth
npm run test:storage
npm start
```

Avec les variables locales requises configurées, ouvrez ensuite `http://127.0.0.1:3000`. Pour Termux, conservez l’installation `npm install --cpu=wasm32 --ignore-scripts` indiquée dans `TERMUX_SETUP.md`.

`ONLY_USER_SESSIONS=true` empêche le chargement d’une ancienne session `main` et laisse le panneau vide jusqu’à la création d’une session par un utilisateur. Une session QR n’affiche que le QR ; une session pairing n’affiche que le code de pairing.
