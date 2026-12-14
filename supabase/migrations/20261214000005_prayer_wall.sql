-- Les intentions communautaires sont distinctes des demandes confidentielles pastorales.
-- Aucune lecture directe des identités ni des participations, même pour les membres.
CREATE TABLE IF NOT EXISTS public.community_prayers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 100),
  body text NOT NULL CHECK (char_length(body) BETWEEN 5 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, request_id)
);
CREATE TABLE IF NOT EXISTS public.prayer_support (
  prayer_id bigint NOT NULL REFERENCES public.community_prayers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('pray','like','amen','heart')),
  PRIMARY KEY(prayer_id,user_id,kind)
);
CREATE INDEX IF NOT EXISTS prayer_support_member ON public.prayer_support(user_id,kind,prayer_id);
ALTER TABLE public.community_prayers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prayer_support ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_prayers,public.prayer_support FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.publish_prayer(p_request_id uuid,p_subject text,p_body text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := auth.uid(); result bigint;
BEGIN
  IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
  INSERT INTO public.community_prayers(author_id,request_id,subject,body)
    VALUES (actor,p_request_id,regexp_replace(p_subject,'^\s+|\s+$','','g'),regexp_replace(p_body,'^\s+|\s+$','','g'))
    ON CONFLICT(author_id,request_id) DO NOTHING RETURNING id INTO result;
  IF result IS NULL THEN
    SELECT id INTO result FROM public.community_prayers WHERE author_id=actor AND request_id=p_request_id;
  END IF;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.set_prayer_support(p_id bigint,p_kind text,p_active boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_active IS NULL OR p_kind IS NULL OR p_kind NOT IN ('pray','like','amen','heart') THEN
    RAISE EXCEPTION 'Réaction invalide' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.community_prayers WHERE id=p_id FOR KEY SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_active THEN
    INSERT INTO public.prayer_support VALUES (p_id,actor,p_kind) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.prayer_support WHERE prayer_id=p_id AND user_id=actor AND kind=p_kind;
  END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.remove_prayer(p_id bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  DELETE FROM public.community_prayers WHERE id=p_id AND author_id=auth.uid();
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.prayer_wall(p_before bigint DEFAULT NULL,p_filter text DEFAULT 'all')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_filter NOT IN ('all','mine','prayed') OR p_filter IS NULL THEN RAISE EXCEPTION 'Filtre invalide'; END IF;
  RETURN (
    WITH candidates AS (
      SELECT p.id FROM public.community_prayers p WHERE p_filter='all'
        OR (p_filter='mine' AND p.author_id=actor)
        OR (p_filter='prayed' AND EXISTS(SELECT FROM public.prayer_support s
          WHERE s.prayer_id=p.id AND s.user_id=actor AND s.kind='pray'))
    ), page AS (
      SELECT id FROM candidates WHERE p_before IS NULL OR id<p_before ORDER BY id DESC LIMIT 21
    ), items AS (
      SELECT p.id,p.subject,p.body,p.created_at,p.author_id=actor AS mine,
        count(*) FILTER (WHERE s.kind='pray') AS pray,
        count(*) FILTER (WHERE s.kind='like') AS "like",
        count(*) FILTER (WHERE s.kind='amen') AS amen,
        count(*) FILTER (WHERE s.kind='heart') AS heart,
        coalesce(array_agg(s.kind) FILTER (WHERE s.user_id=actor),'{}') AS selected
      FROM (SELECT id FROM page ORDER BY id DESC LIMIT 20) a
      JOIN public.community_prayers p ON p.id=a.id LEFT JOIN public.prayer_support s ON s.prayer_id=p.id
      GROUP BY p.id
    )
    SELECT jsonb_build_object('total',(SELECT count(*) FROM candidates),
      'next',CASE WHEN (SELECT count(*) FROM page)>20 THEN min(items.id) END,
      'items',coalesce(jsonb_agg(to_jsonb(items) ORDER BY items.id DESC),'[]')) FROM items
  );
END $$;
REVOKE ALL ON FUNCTION public.prayer_wall(bigint,text), public.publish_prayer(uuid,text,text),
  public.set_prayer_support(bigint,text,boolean), public.remove_prayer(bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prayer_wall(bigint,text), public.publish_prayer(uuid,text,text),
  public.set_prayer_support(bigint,text,boolean), public.remove_prayer(bigint) TO authenticated;
NOTIFY pgrst, 'reload schema';
