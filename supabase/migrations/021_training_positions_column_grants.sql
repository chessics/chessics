BEGIN;

REVOKE SELECT ON public.training_positions FROM authenticated;
GRANT SELECT (id, fen, side_to_move) ON public.training_positions TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.shared_positions') IS NOT NULL THEN
    ALTER POLICY "Owners can share own answered positions" ON public.shared_positions
      WITH CHECK (
        auth.uid() = user_id
        AND revoked_at IS NULL
        AND EXISTS (
          SELECT 1 FROM public.training_positions tp
          WHERE tp.id = shared_positions.position_id
        )
        AND EXISTS (
          SELECT 1 FROM public.interactions i
          WHERE i.position_id = shared_positions.position_id AND i.user_id = auth.uid()
        )
      );
  END IF;
END;
$$;

COMMIT;
