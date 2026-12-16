-- A conflict belongs to both factions, so both get the event, each with the other as opponent.
CREATE OR REPLACE FUNCTION public.emit_faction_conflict_lifecycle_event(
  p_system_id uuid,
  p_faction_id uuid,
  p_opponent_faction_id uuid,
  p_conflict_type "factionConflictTypeEnum",
  p_lifecycle text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO "eventOutbox" ("eventType", "aggregateId", payload)
  SELECT
    'factionStateChanged',
    p_system_id,
    jsonb_strip_nulls(
      jsonb_build_object(
        'factionId', side.faction_id,
        'systemId', p_system_id,
        'stateKind', 'conflict',
        'state', p_conflict_type,
        'lifecycle', p_lifecycle,
        'opponentFactionId', side.opponent_faction_id
      )
    )
  FROM (
    VALUES
      (p_faction_id, p_opponent_faction_id),
      (p_opponent_faction_id, p_faction_id)
  ) AS side (faction_id, opponent_faction_id)
  WHERE side.faction_id IS NOT NULL;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.enqueue_faction_conflict_changed_events()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_lifecycle text;
  new_lifecycle text;
  signature_changed boolean := false;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    old_lifecycle := CASE
      WHEN OLD.status = 'Pending' THEN 'pending'
      WHEN OLD.status = 'Active' THEN 'active'
      ELSE NULL
    END;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    new_lifecycle := CASE
      WHEN NEW.status = 'Pending' THEN 'pending'
      WHEN NEW.status = 'Active' THEN 'active'
      ELSE NULL
    END;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    signature_changed := OLD.type IS DISTINCT FROM NEW.type
      OR OLD."opponentFactionId" IS DISTINCT FROM NEW."opponentFactionId";
  END IF;

  -- A conflict that goes from pending to active is still the same conflict, so it has not ended.
  IF old_lifecycle IS NOT NULL AND (new_lifecycle IS NULL OR signature_changed) THEN
    PERFORM public.emit_faction_conflict_lifecycle_event(
      OLD."systemId",
      OLD."factionId",
      OLD."opponentFactionId",
      OLD.type,
      'ended'
    );
  END IF;

  IF new_lifecycle IS NOT NULL
    AND (old_lifecycle IS NULL OR signature_changed OR old_lifecycle IS DISTINCT FROM new_lifecycle) THEN
    PERFORM public.emit_faction_conflict_lifecycle_event(
      NEW."systemId",
      NEW."factionId",
      NEW."opponentFactionId",
      NEW.type,
      new_lifecycle
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;
