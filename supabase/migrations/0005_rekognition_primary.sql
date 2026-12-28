-- ============================================================================
-- Migration Rekognition primaire : supprime pgvector et les empreintes
-- face-api.js (descripteurs 128 dimensions). Amazon Rekognition gère
-- désormais l'indexation et la recherche des visages (Collections +
-- FaceId). À appliquer après 0004_rekognition_shadow.sql.
-- ============================================================================

drop index if exists public.idx_photo_faces_embedding_l2_hnsw;

alter table public.photo_faces drop column if exists embedding;
alter table public.guests drop column if exists embedding;

drop function if exists public.match_faces(uuid, vector, float, int);
drop function if exists public.match_guests(uuid, vector, float);

drop extension if exists vector;

-- ----------------------------------------------------------------------------
-- Row Level Security : les nouvelles colonnes face_id sont déjà couvertes par
-- le RLS activé sur photo_faces et guests dans 0001_init.sql. Aucun changement
-- de policy n'est nécessaire (tout passe par la clé service_role côté serveur).
-- ----------------------------------------------------------------------------
