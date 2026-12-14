SELECT tablename AS tbl,policyname AS label,cmd,permissive,
 md5(concat_ws('|',cmd,permissive,roles::text,replace(coalesce(qual,''),'public.',''),replace(coalesce(with_check,''),'public.',''))) AS signature
FROM pg_policies WHERE schemaname='public'
