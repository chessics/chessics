BEGIN;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

GRANT INSERT (id, position_id, user_id) ON TABLE public.shared_positions TO authenticated;
GRANT UPDATE (revoked_at) ON TABLE public.shared_positions TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

GRANT SELECT ON TABLE public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.games, public.moves, public.game_analyses, public.causal_chains,
  public.causal_chain_nodes, public.batch_reports, public.user_patterns,
  public.analysis_jobs, public.sync_accounts
  TO service_role;
GRANT SELECT, INSERT ON TABLE public.interactions, public.play_sessions, public.course_tries TO service_role;
GRANT SELECT, UPDATE ON TABLE public.profiles TO service_role;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.handle_new_user() SET search_path = '';

DROP TABLE IF EXISTS public.zzz_test;

COMMIT;
