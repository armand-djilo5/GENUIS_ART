-- Align face matching with face-api.js FaceMatcher, which uses Euclidean distance.
drop index if exists public.idx_photo_faces_embedding_hnsw;

create index if not exists idx_photo_faces_embedding_l2_hnsw
  on public.photo_faces using hnsw (embedding vector_l2_ops);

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
  from public.photo_faces pf
  where pf.event_id = p_event_id
    and pf.embedding <-> p_embedding < p_match_threshold
  group by pf.photo_id
  order by distance asc
  limit p_match_count;
$$;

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
  from public.guests g
  where g.event_id = p_event_id
    and g.embedding <-> p_embedding < p_match_threshold
  order by distance asc;
$$;
