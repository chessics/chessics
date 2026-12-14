BEGIN;

CREATE INDEX IF NOT EXISTS moves_game_ply_idx ON public.moves (game_id, ply_number);
CREATE INDEX IF NOT EXISTS games_user_played_idx ON public.games (user_id, played_at DESC);
CREATE INDEX IF NOT EXISTS game_analyses_user_idx ON public.game_analyses (user_id);
CREATE INDEX IF NOT EXISTS causal_chains_analysis_idx ON public.causal_chains (game_analysis_id);
CREATE INDEX IF NOT EXISTS causal_chain_nodes_chain_idx ON public.causal_chain_nodes (causal_chain_id);
CREATE INDEX IF NOT EXISTS batch_reports_user_generated_idx ON public.batch_reports (user_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS user_patterns_user_idx ON public.user_patterns (user_id);

ALTER POLICY "Users can manage own games" ON public.games
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can view own moves" ON public.moves
  USING (EXISTS (SELECT 1 FROM public.games WHERE games.id = moves.game_id AND games.user_id = (select auth.uid())));

ALTER POLICY "Users can manage own game analyses" ON public.game_analyses
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can view own causal chains" ON public.causal_chains
  USING (EXISTS (
    SELECT 1 FROM public.game_analyses
    WHERE game_analyses.id = causal_chains.game_analysis_id AND game_analyses.user_id = (select auth.uid())
  ));

ALTER POLICY "Users can view own causal chain nodes" ON public.causal_chain_nodes
  USING (EXISTS (
    SELECT 1 FROM public.causal_chains
    JOIN public.game_analyses ON game_analyses.id = causal_chains.game_analysis_id
    WHERE causal_chains.id = causal_chain_nodes.causal_chain_id
    AND game_analyses.user_id = (select auth.uid())
  ));

ALTER POLICY "Users can manage own batch reports" ON public.batch_reports
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can manage own patterns" ON public.user_patterns
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can manage own interactions" ON public.interactions
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can view own training positions" ON public.training_positions
  USING (EXISTS (SELECT 1 FROM public.games WHERE games.id = training_positions.game_id AND games.user_id = (select auth.uid())));

ALTER POLICY "Users can manage own sync accounts" ON public.sync_accounts
  USING ((select auth.uid()) = user_id);

COMMIT;
