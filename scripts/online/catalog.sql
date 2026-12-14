SELECT 'column' AS kind, c.relname::text AS object, a.attname::text AS detail,
       format_type(a.atttypid, a.atttypmod) AS datatype
FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','v')
AND a.attnum>0 AND NOT a.attisdropped
UNION ALL
SELECT 'function', p.proname, oidvectortypes(p.proargtypes), p.prorettype::regtype::text
FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')
UNION ALL
SELECT 'rls',relname,'',relrowsecurity::text FROM pg_class
WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p')
UNION ALL
SELECT 'policy',tablename,policyname,cmd FROM pg_policies WHERE schemaname='public'
