# Plateforme de récupération de photos d'événement

Un invité scanne un QR code, prend un selfie, et récupère uniquement les
photos où il apparaît — sans trier des milliers d'images lui-même. Le
photographe gère tout depuis un dashboard admin minimal. Chaque événement vit
30 jours, puis tout est supprimé (photos, empreintes faciales, invités).

## Pile technique

- **Next.js 16** (App Router, TypeScript, Tailwind)
- **Supabase** : Postgres + `pgvector` (recherche de similarité faciale) + Storage (photos)
- **face-api.js** (TensorFlow.js) pour la détection/reconnaissance faciale — auto-hébergé,
  sans clé API. Remplaçable par un service managé (AWS Rekognition, Azure
  Face) en ne touchant qu'à `lib/face-recognition.ts` (et `vector(128)` →
  `vector(512)` dans le schéma SQL si le nouveau modèle a plus de dimensions).

## 1. Créer le projet Supabase

1. Créez un projet sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, exécutez le contenu de
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
   Il active `pgvector`, crée toutes les tables, les fonctions de recherche de
   similarité (`match_faces`, `match_guests`) et active Row Level Security
   (RLS) sans aucune policy publique — seule la clé `service_role`, utilisée
   uniquement côté serveur, peut lire/écrire.
Pour un projet Supabase déjà créé, exécutez aussi les migrations suivantes de
`supabase/migrations/` dans l'ordre.

La migration `0003_guest_engagement_and_covers.sql` ajoute les avis et les
compteurs de téléchargements, puis crée le bucket public `event-covers`
réservé aux images de couverture. Les photos originales restent dans le bucket
privé `event-photos`.

3. Dans **Storage**, créez un bucket **privé** nommé `event-photos` (le nom
   doit correspondre à `SUPABASE_STORAGE_BUCKET` dans `.env.local`).

### Photos sur Cloudflare R2 (recommandé)

1. Créez un bucket R2 **privé** et un jeton d'API « Object Read & Write »
   limité à ce bucket.
2. Dans les réglages du bucket, ajoutez cette politique CORS (avec l'adresse
   de votre site), sans quoi Partager et Télécharger échouent :

```json
[{ "AllowedOrigins": ["https://votre-site.example"], "AllowedMethods": ["GET"] }]
```

3. Renseignez les variables `R2_*` (voir `.env.local.example`).
4. Pour les photos déjà sur Supabase : `npm run migrate-to-r2`.

## 2. Variables d'environnement

```bash
cp .env.local.example .env.local
```

Remplissez avec les valeurs de **Project Settings → API** de votre projet
Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`), et choisissez un `ADMIN_JWT_SECRET` aléatoire
(ex. `openssl rand -hex 32`).
Les scripts `create-admin` et `close-expired-events` chargent automatiquement
`.env.local` (ou `.env` si `.env.local` est absent).

`SUPABASE_SERVICE_ROLE_KEY` ne doit **jamais** être exposée au navigateur :
elle n'est utilisée que dans `lib/supabase-admin.ts`, importé uniquement côté
serveur (routes `app/api/**`, scripts).

## 3. Installer et créer le compte admin

```bash
npm install
npm run create-admin -- votre@email.com "mot-de-passe-solide"
```

Un seul compte admin est prévu (accès réservé au photographe), conformément
au périmètre validé. Relancer la commande avec le même email met à jour le
mot de passe.

## 4. Lancer en développement

```bash
npm run dev
```

- `/admin/login` → connexion avec le compte créé à l'étape 3
- `/admin` → créer un événement (nom + slug), ce qui donne son URL publique
  `/e/<slug>`
- Depuis la page de l'événement : import des photos (glisser-déposer,
  un fichier à la fois avec reprise individuelle en cas d'échec), suivi de
  l'analyse des visages, suppression, téléchargement du QR code
- `/e/<slug>` → parcours invité : consentement → selfie (caméra en direct
  uniquement, pas d'import depuis la galerie; 2 à 3 prises) → résultats →
  enregistrement dans la galerie du téléphone

## 5. Modèles de reconnaissance faciale

Les poids de `face-api.js` (~12 Mo) sont déjà inclus dans
`models/face-api/`. Si vous les régénérez ou changez de modèle, ils doivent
rester accessibles au serveur au chemin `models/face-api/` (lu via
`loadFromDisk`, donc pas besoin de les committer dans un bucket).

Pour calibrer le seuil avec les deux ou trois prises d'une personne dont vous
pouvez identifier les photos, lancez :

```bash
npm run debug-distances -- <slug-evenement> ./selfie-1.jpg ./selfie-2.jpg [./selfie-3.jpg]
```

Le script calcule, pour chaque photo, la distance euclidienne minimale sur
l'ensemble des prises, comme le parcours invité en production. Les fichiers
selfie sont lus localement; le script ne les envoie ni ne les enregistre.
Comparez les distances des vrais résultats et des faux résultats avant de
modifier `FACE_MATCH_THRESHOLD`. Les migrations utilisent `vector_l2_ops` et
l'opérateur `<->` : ici, la métrique est euclidienne, pas cosinus. Le script
accepte deux ou trois captures.
Il crée aussi à la racine du projet une planche HTML des 50 photos les plus
proches (ou moins si l'événement en contient moins), avec des liens temporaires
vers les vignettes, valides une heure. Ouvrez le chemin affiché par le script
dans votre navigateur pour associer les distances aux photos. Ce fichier est
ignoré par Git.

## 6. Fermeture automatique des événements (J+30)

```bash
npm run close-expired-events
```

Supprime le dossier Storage puis les lignes SQL (cascade sur photos, visages,
invités) de tout événement dont `expires_at` est dépassé. À planifier une
fois par jour :

- **Vercel** : [Vercel Cron](https://vercel.com/docs/cron-jobs) appelant une
  route qui exécute cette logique (ou `vercel.json` + une route `app/api/cron/...`
  protégée par un secret), ou
- **Serveur dédié** : une entrée crontab `0 3 * * * cd /app && npm run close-expired-events`, ou
- **Supabase** : `pg_cron` + une Edge Function.

## 7. Déploiement

- **Vercel** fonctionne directement (Next.js natif). Ajoutez les mêmes
  variables d'environnement dans les réglages du projet.
- `canvas` (dépendance de `face-api.js` côté Node) nécessite des librairies
  système sur certains environnements (Cairo, Pango, etc.) — c'est préinstallé
  sur Vercel ; pour un VPS/Docker, voir la
  [doc du package `canvas`](https://github.com/Automattic/node-canvas#compiling).

## Lancer avec Docker

Prérequis : Docker (avec Compose) et un fichier `.env.local` rempli. La base,
les photos et la reconnaissance restent sur Supabase, R2 et AWS.

```bash
# Comme en ligne
docker compose --env-file .env.local up --build app

# Développement (modifications visibles en direct)
docker compose --env-file .env.local up --build dev

# Commandes du projet
docker compose --env-file .env.local run --rm --build dev npm run create-admin -- email 'mot-de-passe'
```

Ouvrez http://localhost:3000. Arrêt : `docker compose --env-file .env.local down`.
Après un changement de dépendances en mode développement, ajoutez `-V` à `up`.

Pour Partager et Télécharger en local, ajoutez `http://localhost:3000` aux
origines CORS du bucket R2. Attention : cette installation utilise les vraies
données ; supprimer un événement en local le supprime aussi en ligne.

## Points volontairement hors périmètre (MVP)

- **Traitement synchrone** : chaque photo est analysée au moment de l'import
  (un appel = une photo). Pour un très gros volume en rafale, ajouter une
  file de tâches (BullMQ + Redis, ou Supabase Edge Function + webhook
  Storage) qui appelle `lib/photo-processing.ts#importPhoto` en arrière-plan.
- **Seuil de correspondance** (`FACE_MATCH_THRESHOLD`, 0.6 par défaut) :
  distance euclidienne utilisée par `face-api.js`; une valeur plus basse est
  plus stricte et peut exclure des photos qui correspondent.
- **Téléchargement groupé en ZIP** : non inclus (le choix a été de privilégier
  l'enregistrement direct dans la galerie du téléphone, plus fiable sur
  mobile). Facile à ajouter côté invité si besoin.
