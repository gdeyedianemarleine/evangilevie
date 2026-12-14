-- Salles sur invitation, sans données d'église ni pseudo public.
create table if not exists public.quiz_bank(id int primary key,question jsonb not null);
create table if not exists public.quiz_rooms(
 code text primary key, host uuid not null references auth.users on delete cascade,
 mode text not null check(mode in ('duel','teams')), deck jsonb not null,
 created timestamptz default now(), started timestamptz
);
create table if not exists public.quiz_players(
 room text references public.quiz_rooms on delete cascade, player uuid references auth.users on delete cascade,
 seat int not null, answers jsonb not null default '{}', primary key(room,player), unique(room,seat)
);
alter table public.quiz_bank enable row level security;
alter table public.quiz_rooms enable row level security;
alter table public.quiz_players enable row level security;
revoke all on public.quiz_bank,public.quiz_rooms,public.quiz_players from public,anon,authenticated;

create or replace function public.quiz_play(action text, pin text default '', turn_no int default null, choice int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); r public.quiz_rooms; n int; mine int; elapsed int; round_no int; remaining int; cards jsonb;
begin
 if actor is null then raise insufficient_privilege; end if;
 if action in ('duel','teams') then
   perform pg_advisory_xact_lock(hashtext(actor::text));
   delete from public.quiz_rooms where created < now()-interval '1 day';
   if (select count(*) from public.quiz_rooms where host=actor and created>now()-interval '10 minutes')>=10 then raise exception 'Trop de salles. Réessayez plus tard.'; end if;
   select jsonb_agg(question) into cards from (select question from public.quiz_bank order by random() limit 8) b;
   if coalesce(jsonb_array_length(cards),0)<>8 then raise exception 'Questions indisponibles'; end if;
   pin:=upper(left(replace(gen_random_uuid()::text,'-',''),8));
   insert into public.quiz_rooms(code,host,mode,deck) values(pin,actor,action,cards);
 end if;
 select * into r from public.quiz_rooms where code=pin and created>now()-interval '1 day' for update;
 if not found then raise exception 'Salle inconnue ou expirée'; end if;
 select seat into mine from public.quiz_players where room=pin and player=actor;
 select count(*) into n from public.quiz_players where room=pin;
 if mine is null then
   if action not in ('join','duel','teams') or action is null or r.started is not null or n>=(case when r.mode='duel' then 2 else 12 end) then raise exception 'Salle fermée ou complète'; end if;
   n:=n+1; mine:=n;
   insert into public.quiz_players(room,player,seat) values(pin,actor,mine);
 end if;
 if action='start' then
   if r.host<>actor or r.started is not null or n%2<>0 or n<(case when r.mode='duel' then 2 else 4 end) then raise exception 'Seul le créateur peut lancer deux équipes équilibrées'; end if;
   r.started:=clock_timestamp()+interval '4 seconds';
   update public.quiz_rooms set started=r.started where code=pin;
 end if;
 elapsed:=floor(extract(epoch from clock_timestamp()-r.started));
 round_no:=case when elapsed is null then -2 when elapsed<0 then -1 else least(8,elapsed/20) end;
 remaining:=case when round_no=-1 then -elapsed when round_no between 0 and 7 then 20-elapsed%20 else 0 end;
 if action='answer' then
   if turn_no is distinct from round_no or round_no not between 0 and 7 or choice is null or choice not between 0 and 3 then raise exception 'Réponse invalide ou hors délai'; end if;
   update public.quiz_players set answers=answers||jsonb_build_object(round_no::text,choice)
    where room=pin and player=actor and not (answers ? round_no::text);
   if not found then raise exception 'Réponse déjà validée'; end if;
 end if;
 return jsonb_build_object('code',pin,'host',actor=r.host,'mode',r.mode,'seat',mine,'turn',round_no,'seconds',remaining,
   'card',case when round_no between 0 and 7 then (r.deck->round_no)-'correct' end,
   'picked',(select answers->round_no::text from public.quiz_players where room=pin and player=actor),
   'players',(select jsonb_agg(jsonb_build_object('seat',seat,'points',(
    select count(*) from jsonb_each_text(answers) a where a.key::int<round_no and a.value=(r.deck->(a.key::int)->>'correct')
   )) order by seat) from public.quiz_players where room=pin));
end $$;
revoke all on function public.quiz_play(text,text,int,int) from public,anon;
grant execute on function public.quiz_play(text,text,int,int) to authenticated;
notify pgrst,'reload schema';
