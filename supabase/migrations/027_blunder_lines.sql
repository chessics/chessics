CREATE TABLE IF NOT EXISTS blunder_lines (
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply_number INTEGER NOT NULL CHECK (ply_number >= 1),
  lines JSONB NOT NULL CHECK (jsonb_typeof(lines) = 'object'),
  engine TEXT NOT NULL,
  depth INTEGER NOT NULL CHECK (depth > 0),
  PRIMARY KEY (game_id, ply_number)
);

ALTER TABLE blunder_lines ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON blunder_lines FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON blunder_lines TO service_role;

SELECT
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'blunder_lines') AS columns,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.blunder_lines'::regclass) AS rls_on,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'blunder_lines') AS policies,
  (SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'blunder_lines' AND grantee IN ('anon', 'authenticated')) AS player_grants,
  (SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'blunder_lines' AND grantee = 'service_role') AS worker_grants;
