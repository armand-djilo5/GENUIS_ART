alter table public.photos
  add column if not exists download_count bigint not null default 0
  check (download_count >= 0);

create table if not exists public.guest_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  guest_id uuid not null unique references public.guests (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_guest_feedback_event_id
  on public.guest_feedback (event_id);

alter table public.guest_feedback enable row level security;
grant all privileges on public.guest_feedback to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 10485760, array['image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 10485760,
      allowed_mime_types = array['image/webp'];

create or replace function public.increment_photo_download_count(p_photo_id uuid)
returns void
language sql
as $$
  update public.photos
  set download_count = download_count + 1
  where id = p_photo_id;
$$;

revoke all on function public.increment_photo_download_count(uuid)
  from public, anon, authenticated;
grant execute on function public.increment_photo_download_count(uuid)
  to service_role;

create or replace function public.get_event_engagement_stats(p_event_id uuid)
returns table (
  guest_count bigint,
  matched_guest_count bigint,
  download_count bigint,
  average_rating numeric,
  feedback_count bigint
)
language sql stable
as $$
  select
    (select count(*) from public.guests g where g.event_id = p_event_id),
    (
      select count(distinct gm.guest_id)
      from public.guest_matches gm
      join public.guests g on g.id = gm.guest_id
      where g.event_id = p_event_id
    ),
    coalesce(
      (select sum(p.download_count)::bigint from public.photos p where p.event_id = p_event_id),
      0
    ),
    (select avg(f.rating)::numeric from public.guest_feedback f where f.event_id = p_event_id),
    (select count(*) from public.guest_feedback f where f.event_id = p_event_id);
$$;

revoke all on function public.get_event_engagement_stats(uuid)
  from public, anon, authenticated;
grant execute on function public.get_event_engagement_stats(uuid)
  to service_role;
