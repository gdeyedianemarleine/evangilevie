-- À exécuter en base de test après les migrations 05 à 09.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); pin text; card jsonb; right_choice int; item bigint;
begin
 insert into auth.users(id,email,aud,role,raw_user_meta_data)
 select u,u::text||'@example.org','authenticated','authenticated','{"full_name":"Test"}'
 from unnest(array[a,b]) u;
 if has_function_privilege('authenticated','public.publish_prayer(uuid,text,text)','execute') or
    has_table_privilege('authenticated','public.community_media','insert') or
    has_table_privilege('authenticated','public.quiz_bank','select') then raise exception 'Accès direct'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 pin:=public.quiz_play('duel')->>'code';
 insert into public.community_media(author_id,request_id,kind,subject,body) values(a,gen_random_uuid(),'Foi','Sujet','Texte') returning id into item;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.remove_media(item) or (public.media_page('stories')->0) ? 'author_id' then raise exception 'Confidentialité'; end if;
 perform public.quiz_play('join',pin);
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.quiz_play('start',pin);
 update public.quiz_rooms set started=clock_timestamp() where code=pin returning (deck->0->>'correct')::int into right_choice;
 card:=public.quiz_play('answer',pin,0,right_choice);
 if card->'card' ? 'correct' or card->>'picked' is null then raise exception 'Réponse exposée'; end if;
 begin
  perform public.quiz_play('answer',pin,0,right_choice);
  raise exception 'Doublon' using errcode='23505';
 exception when raise_exception then null;
 end;
 update public.quiz_rooms set started=clock_timestamp()-interval '3 minutes' where code=pin;
 if (public.quiz_play('sync',pin)->'players'->0->>'points')::int is distinct from 1 then raise exception 'Score'; end if;
 if not public.remove_media(item) then raise exception 'Retrait'; end if;
 for i in 1..12 loop
  if not public.reserve_review(a) then raise exception 'Quota invalide'; end if;
 end loop;
 if public.reserve_review(a) then raise exception 'Quota dépassé'; end if;
end $$;
rollback;
