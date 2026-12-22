-- ============================================================================
-- Plateforme de récupération de photos d'événement
-- Schéma initial : événements, photos, visages (pgvector), invités, jetons
-- ============================================================================

create extension if not exists vector;
create extension if not exists pgcrypto; -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- events : une ligne par événement couvert. expires_at pilote la fermeture
-- automatique à J+30 (ou la durée choisie à la création).
-- ----------------------------------------------------------------------------
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,                 -- utilisé dans l'URL publique /e/<slug>
  name text not null,
  cover_image_url text,
  brand_color text default '#111827',
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,           -- date de suppression automatique
  closed_at timestamptz
);

create index if not exists idx_events_slug on events (slug);
create index if not exists idx_events_expires_at on events (expires_at) where status = 'active';

-- ----------------------------------------------------------------------------
-- photos : une ligne par photo importée par l'admin.
-- storage_path pointe vers Supabase Storage (bucket "event-photos").
-- processed indique si la détection de visages est terminée.
-- ----------------------------------------------------------------------------
create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  storage_path text not null,                -- original/<event_id>/<uuid>.jpg
  preview_path text,                         -- preview/<event_id>/<uuid>.webp (léger)
  thumb_path text,                           -- thumb/<event_id>/<uuid>.webp
  width int,
  height int,
  processed boolean not null default false,
  processing_error text,
  face_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_photos_event_id on photos (event_id);
create index if not exists idx_photos_processed on photos (event_id, processed);

-- ----------------------------------------------------------------------------
-- photo_faces : chaque visage détecté dans une photo, avec son empreinte
-- (descripteur 128 dimensions pour face-api.js ; passer à 512 pour un modèle
-- type InsightFace/ArcFace si le moteur de reconnaissance change plus tard).
-- ----------------------------------------------------------------------------
create table if not exists photo_faces (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references photos (id) on delete cascade,
  event_id uuid not null references events (id) on delete cascade, -- dénormalisé pour filtrer/indexer par événement
  embedding vector(128) not null,
  bbox jsonb,                                -- {x, y, width, height} pour debug/affichage
  created_at timestamptz not null default now()
);

create index if not exists idx_photo_faces_event_id on photo_faces (event_id);

-- Index HNSW pour la recherche de similarité (distance euclidienne).
-- Construit par événement via le filtre dans la fonction de recherche ci-dessous ;
-- un index global HNSW reste performant car la recherche filtre d'abord sur event_id.
create index if not exists idx_photo_faces_embedding_l2_hnsw
  on photo_faces using hnsw (embedding vector_l2_ops);

-- ----------------------------------------------------------------------------
-- guests : un invité anonyme identifié par un jeton (cookie/localStorage).
-- On ne conserve PAS le selfie, seulement l'empreinte moyenne de l'invité.
-- ----------------------------------------------------------------------------
create table if not exists guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  token text unique not null,                -- jeton opaque stocké côté client
  embedding vector(128) not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_guests_token on guests (token);
create index if not exists idx_guests_event_id on guests (event_id);

-- ----------------------------------------------------------------------------
-- guest_matches : cache des correspondances déjà vues par un invité, pour
-- détecter les "nouvelles photos" lors d'un retour sur la plateforme.
-- ----------------------------------------------------------------------------
create table if not exists guest_matches (
  guest_id uuid not null references guests (id) on delete cascade,
  photo_id uuid not null references photos (id) on delete cascade,
  distance real not null,
  seen boolean not null default false,
  matched_at timestamptz not null default now(),
  primary key (guest_id, photo_id)
);

-- ----------------------------------------------------------------------------
-- admin_users : accès unique réservé au photographe (pas de multi-comptes
-- pour l'instant, conformément au périmètre validé).
-- ----------------------------------------------------------------------------
create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Fonction de recherche de similarité : renvoie les photos dont au moins un
-- visage est "proche" de l'empreinte du selfie, pour un événement donné.
-- match_threshold : distance euclidienne maximale, comme FaceMatcher de face-api.js.
-- ============================================================================
create or replace function match_faces(
  p_event_id uuid,
  p_embedding vector(128),
  p_match_threshold float default 0.6,
  p_match_count int default 500
)
returns table (
  photo_id uuid,
  distance float
)
language sql stable
as $$
  select
    pf.photo_id,
    min(pf.embedding <-> p_embedding) as distance
  from photo_faces pf
  where pf.event_id = p_event_id
    and pf.embedding <-> p_embedding < p_match_threshold
  group by pf.photo_id
  order by distance asc
  limit p_match_count;
$$;

-- ============================================================================
-- Fonction symétrique : pour l'empreinte d'un visage nouvellement importé,
-- trouve les invités déjà inscrits qui lui ressemblent (pour signaler les
-- "nouvelles photos" à un invité qui revient sans refaire de selfie).
-- ============================================================================
create or replace function match_guests(
  p_event_id uuid,
  p_embedding vector(128),
  p_match_threshold float default 0.6
)
returns table (
  guest_id uuid,
  distance float
)
language sql stable
as $$
  select
    g.id as guest_id,
    g.embedding <-> p_embedding as distance
  from guests g
  where g.event_id = p_event_id
    and g.embedding <-> p_embedding < p_match_threshold
  order by distance asc;
$$;

-- ============================================================================
-- Suppression en cascade : effacer une photo efface automatiquement ses
-- visages (on delete cascade). La fonction ci-dessous gère la fermeture
-- complète d'un événement à J+30 (appelée par un cron / Edge Function).
-- ============================================================================
create or replace function close_expired_events()
returns void
language plpgsql
as $$
begin
  -- Les lignes sont supprimées (cascade) ; le ménage des fichiers Storage
  -- se fait côté application avant d'appeler cette fonction (voir
  -- scripts/close-expired-events.ts), car Storage n'est pas relationnel.
  delete from events
  where status = 'active'
    and expires_at < now();
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security : tout passe par le backend (clé service_role), aucun
-- accès direct depuis le navigateur n'est autorisé sur ces tables.
-- ----------------------------------------------------------------------------
alter table events enable row level security;
alter table photos enable row level security;
alter table photo_faces enable row level security;
alter table guests enable row level security;
alter table guest_matches enable row level security;
alter table admin_users enable row level security;

grant all privileges on all tables in schema public to service_role;

-- Aucune policy n'est créée : par défaut, RLS bloque tout accès via la clé
-- anon/publique. Seule la clé service_role (utilisée uniquement côté
-- serveur, jamais exposée au client) peut lire/écrire.
