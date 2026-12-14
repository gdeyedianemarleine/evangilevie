-- Activer après déploiement de la fonction community-review et de son secret.
-- Les publications passent exclusivement par le contrôle serveur.
revoke execute on function public.publish_prayer(uuid,text,text) from authenticated,anon,public;
alter table public.community_prayers add column if not exists reviewed_at timestamptz;
create table if not exists public.community_media(
 id bigint generated always as identity primary key,
 author_id uuid not null references auth.users on delete cascade, request_id uuid not null,
 kind text not null check(kind in ('Foi','Fortification','Exhortation','Prière vocale','Culte','Concert','Film chrétien')),
 subject text not null check(length(subject) between 3 and 100),
 body text not null check(length(body) between 1 and 5000),
 video text check(video ~ '^[A-Za-z0-9_-]{11}$'),
 audio text check(length(audio)<=400000),
 created_at timestamptz not null default now(),
 unique(author_id,request_id),
 check((kind='Prière vocale')=(audio is not null)),
 check((kind in ('Culte','Concert','Film chrétien'))=(video is not null))
);
create table if not exists public.review_quota(
 actor uuid primary key references auth.users on delete cascade,
 since timestamptz not null default now(), calls int not null default 1
);
alter table public.community_media enable row level security;
alter table public.review_quota enable row level security;
revoke all on public.community_media,public.review_quota from public,anon,authenticated;
grant select,insert,delete on public.community_media,public.community_prayers to service_role;
grant usage on sequence public.community_media_id_seq,public.community_prayers_id_seq to service_role;

create or replace function public.reserve_review(actor_id uuid) returns boolean
language sql security definer set search_path='' as $$
 insert into public.review_quota as q(actor) values(actor_id)
 on conflict(actor) do update set
 calls=case when q.since<now()-interval '1 hour' then 1 else q.calls+1 end,
 since=case when q.since<now()-interval '1 hour' then now() else q.since end
 returning calls<=12;
$$;
revoke all on function public.reserve_review(uuid) from public,anon,authenticated;
grant execute on function public.reserve_review(uuid) to service_role;

create or replace function public.media_page(category text, before_id bigint default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(m) order by m.id desc),'[]'::jsonb) from (
 select id,kind,subject,body,video,created_at,author_id=auth.uid() as mine
 from public.community_media where auth.uid() is not null and (before_id is null or id<before_id)
 and case category when 'live' then video is not null when 'voice' then audio is not null
 when 'stories' then video is null and audio is null else false end
 order by id desc limit 12) m;
$$;
create or replace function public.media_audio(item bigint) returns text language sql stable security definer set search_path='' as $$
 select audio from public.community_media where id=item and auth.uid() is not null;
$$;
create or replace function public.remove_media(item bigint) returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.community_media where id=item and author_id=auth.uid();
 return found;
end $$;
revoke all on function public.media_page(text,bigint),public.media_audio(bigint),public.remove_media(bigint) from public,anon;
grant execute on function public.media_page(text,bigint),public.media_audio(bigint),public.remove_media(bigint) to authenticated;
notify pgrst,'reload schema';
