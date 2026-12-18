# DARK-MINI-MD

Bot WhatsApp multi-session basé sur Baileys v7, avec panneau web et commandes par plugins.

## Installation locale

```bash
npm install --ignore-scripts
npm start
```

Pour lancer les vérifications :

```bash
npm run test:auth
npm test
npm run test:admin
npm run test:storage
```

`npm run test:auth` vérifie les règles d'identité et d'isolation des sessions sans démarrer WhatsApp. Les tests `npm test` et `npm run test:admin` nécessitent les dépendances installées.

## Règles d'identité WhatsApp

- Chaque socket Baileys représente une session WhatsApp indépendante.
- Le numéro/LID connecté à un socket est maître de cette session uniquement.
- Les messages `fromMe` reçus par un socket sont identifiés comme envoyés depuis le compte WhatsApp lié à ce socket, y compris dans les groupes lorsque Baileys ne fournit pas `participant`.
- Aucun numéro configuré dans `config.owner` ne reçoit de droits WhatsApp globaux.
- `.owner` reste une commande d'affichage du contact statique du créateur ; elle n'accorde aucune permission.
- En mode privé, seul le compte connecté à la session peut déclencher les commandes.
- En mode public, les commandes publiques sont accessibles aux utilisateurs ; les commandes de gestion de session restent réservées au compte connecté.
- Les commandes d'administration de groupe vérifient les rôles dans les métadonnées WhatsApp : le compte qui envoie la commande doit être administrateur et le compte du bot doit également être administrateur.
- `.kickall` reste réservé au compte connecté à la session et vérifie aussi les droits administrateur du groupe avant toute suppression.

## Réglages propres à chaque session

Les commandes `.public`, `.private`, `.welcome` et `.reactstatus` modifient les réglages de la session courante. Ils sont enregistrés dans :

```text
Supabase / darkmini_session_settings
```

Ils ne modifient pas les réglages d'une autre session. Les valeurs historiques de `config.json` servent uniquement de valeurs initiales lorsqu'une session n'a pas encore de réglages dans Supabase.

Exemples :

```text
.public on
.public off
.private on
.private off
.welcome on
.welcome off
.reactstatus on
.reactstatus off
```

## Panneau web

Le compte du panneau web et l'identité WhatsApp sont deux systèmes distincts :
- le compte web contrôle l'accès à l'interface et aux sessions qui lui sont attribuées ;
- le numéro WhatsApp connecté contrôle les commandes de sa propre session.

Les variables du panneau et les instructions de déploiement restent documentées dans `.env.example`, `TERMUX_SETUP.md` et `RENDER_DEPLOY.md`.

### Persistance Supabase

En production, Supabase est obligatoire pour les credentials Baileys, le registre des sessions, leurs réglages et les comptes du panneau. Configurer `DARKMINI_STORAGE_URL` avec l’URL `darkmini-storage` et `DARKMINI_STORAGE_SECRET` dans les variables privées de Render. Le secret RPC ne doit jamais être ajouté au dépôt, aux journaux ou à une variable publique; aucune clé `service_role` n’est utilisée par le bot.

Pour une migration unique d’un ancien disque Render, vérifier d’abord que les données Supabase concernées sont vides, puis activer temporairement `DARKMINI_IMPORT_LOCAL_DATA=true` dans Render. Le démarrage importe les anciens registres/réglages/comptes uniquement si la collection correspondante est vide, et l’adaptateur Baileys importe credentials/clés uniquement si cet ID de session ne possède encore aucun état cloud. Les données cloud existantes ne sont pas remplacées; un état cloud incomplet (clés sans credentials) bloque le démarrage plutôt que de créer une session vide. Après vérification, remettre la variable à `false`. Sans cette option, les fichiers locaux ne servent pas de fallback en production. En développement, le stockage local reste disponible si les variables Supabase ne sont pas configurées.

## Données sensibles

Ne publiez jamais les credentials Baileys, les QR codes, les codes de pairing, les mots de passe ou les secrets du panneau. Les dossiers `sessions/`, `data/` et les fichiers `.env` ne doivent pas être ajoutés au dépôt.
