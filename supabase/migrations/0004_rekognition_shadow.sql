alter table public.events
  add column if not exists rekognition_collection_id text;

alter table public.photo_faces
  alter column embedding drop not null,
  add column if not exists face_id text;

create unique index if not exists idx_photo_faces_rekognition_face_id
  on public.photo_faces (face_id)
  where face_id is not null;

alter table public.guests
  add column if not exists face_id text;

create table if not exists public.rekognition_guest_matches (
  guest_id uuid not null references public.guests (id) on delete cascade,
  photo_id uuid not null references public.photos (id) on delete cascade,
  similarity real not null check (similarity between 0 and 100),
  seen boolean not null default true,
  matched_at timestamptz not null default now(),
  primary key (guest_id, photo_id)
);

create index if not exists idx_rekognition_guest_matches_photo_id
  on public.rekognition_guest_matches (photo_id);

alter table public.rekognition_guest_matches enable row level security;
grant all privileges on public.rekognition_guest_matches to service_role;
