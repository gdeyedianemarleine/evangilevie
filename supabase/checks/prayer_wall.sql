BEGIN;
DO $$
DECLARE
  first_user uuid := gen_random_uuid(); second_user uuid := gen_random_uuid();
  token uuid := gen_random_uuid(); subject_id bigint; feed jsonb; item jsonb;
BEGIN
  INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data)
    SELECT id,id::text||'@example.org','authenticated','authenticated','{"full_name":"Test prières"}'
    FROM unnest(ARRAY[first_user,second_user]) id;
  PERFORM set_config('request.jwt.claim.sub',first_user::text,true);
  subject_id:=public.publish_prayer(token,'Ma famille','Accompagnez ma famille.');
  IF public.publish_prayer(token,'Ma famille','Accompagnez ma famille.')<>subject_id THEN RAISE EXCEPTION 'Doublon'; END IF;
  PERFORM public.set_prayer_support(subject_id,'pray',true);
  PERFORM set_config('request.jwt.claim.sub',second_user::text,true);
  PERFORM public.set_prayer_support(subject_id,'pray',true);
  PERFORM public.set_prayer_support(subject_id,'pray',true);
  PERFORM public.set_prayer_support(subject_id,'like',true);
  PERFORM public.set_prayer_support(subject_id,'amen',true);
  PERFORM public.set_prayer_support(subject_id,'heart',true);
  PERFORM public.set_prayer_support(subject_id,'heart',false);
  item:=public.prayer_wall(NULL,'prayed')->'items'->0;
  IF NOT coalesce(item @> '{"mine":false,"pray":2,"like":1,"amen":1,"heart":0,"selected":["pray","amen","like"]}',false)
     OR item ? 'author_id' OR public.remove_prayer(subject_id) THEN RAISE EXCEPTION 'Compteurs ou droits incorrects'; END IF;
  PERFORM set_config('request.jwt.claim.sub',first_user::text,true);
  FOR i IN 1..20 LOOP PERFORM public.publish_prayer(gen_random_uuid(),'Test','Sujet de test'); END LOOP;
  feed:=public.prayer_wall(NULL,'mine');
  IF (feed->>'total')::int<>21 OR jsonb_array_length(feed->'items')<>20 OR
    (public.prayer_wall((feed->>'next')::bigint,'mine')->'items'->0->>'id')::bigint IS DISTINCT FROM subject_id
    THEN RAISE EXCEPTION 'Pagination incorrecte'; END IF;
  IF NOT public.remove_prayer(subject_id) THEN RAISE EXCEPTION 'Suppression impossible'; END IF;
  IF EXISTS(SELECT FROM public.prayer_support WHERE prayer_id=subject_id) THEN RAISE EXCEPTION 'Réactions orphelines'; END IF;
  IF has_function_privilege('anon','public.prayer_wall(bigint,text)','EXECUTE')
    OR has_table_privilege('authenticated','public.community_prayers','SELECT') THEN RAISE EXCEPTION 'Accès excessif'; END IF;
END $$;
ROLLBACK;
