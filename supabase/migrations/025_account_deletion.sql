BEGIN;

GRANT DELETE ON TABLE public.events TO service_role;
GRANT SELECT, DELETE ON TABLE public.profiles TO service_role;
GRANT SELECT, DELETE ON TABLE public.games TO service_role;

COMMIT;
