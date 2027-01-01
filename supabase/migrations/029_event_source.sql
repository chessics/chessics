BEGIN;

ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_props_keys;
ALTER TABLE public.events ADD CONSTRAINT events_props_keys
  CHECK ((props - 'platform' - 'game_count' - 'time_class' - 'source') = '{}'::jsonb);

ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_props_source;
ALTER TABLE public.events ADD CONSTRAINT events_props_source CHECK (
  NOT (props ? 'source')
  OR (props->>'source') IN ('google', 'bing', 'search', 'ai', 'reddit', 'youtube', 'tiktok', 'instagram', 'discord', 'x', 'chess_com', 'lichess', 'github', 'other', 'direct')
);

COMMIT;
