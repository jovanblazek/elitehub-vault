-- One EDDN message is stored in several statements, and these triggers judged the half-stored
-- system after each of them. The worker now calls refresh_system_faction_control_threat once,
-- when the whole message is stored.
DROP TRIGGER IF EXISTS faction_states_refresh_control_threat_insert_trigger ON "factionStates";
--> statement-breakpoint
DROP TRIGGER IF EXISTS faction_states_refresh_control_threat_update_trigger ON "factionStates";
--> statement-breakpoint
DROP TRIGGER IF EXISTS faction_states_refresh_control_threat_delete_trigger ON "factionStates";
--> statement-breakpoint
DROP TRIGGER IF EXISTS systems_controlling_faction_threat_refresh_trigger ON "systems";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.refresh_system_faction_control_threats_from_faction_states();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.refresh_system_faction_control_threat_from_systems();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.refresh_system_faction_control_threat(p_system_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  -- Numeric, because 0.4 - 0.3 is more than 0.1 in double precision.
  v_threshold numeric := 0.10;
  v_controlling_faction_id uuid;
  v_controller_influence numeric;
  v_challenger_faction_id uuid;
  v_challenger_influence numeric;
  v_gap numeric;
  v_is_threatened boolean;
  v_was_threatened boolean;
  v_changed_hands boolean;
  previous_state "systemFactionControlThreats"%ROWTYPE;
BEGIN
  SELECT *
  INTO previous_state
  FROM "systemFactionControlThreats"
  WHERE "systemId" = p_system_id;

  SELECT s."controllingFactionId", fs.influence::numeric
  INTO v_controlling_faction_id, v_controller_influence
  FROM "systems" s
  LEFT JOIN "factionStates" fs
    ON fs."systemId" = s.id
   AND fs."factionId" = s."controllingFactionId"
  WHERE s.id = p_system_id;

  IF v_controller_influence IS NOT NULL THEN
    SELECT "factionId", influence::numeric
    INTO v_challenger_faction_id, v_challenger_influence
    FROM "factionStates"
    WHERE "systemId" = p_system_id
      AND "factionId" <> v_controlling_faction_id
    ORDER BY influence DESC, "updatedAt" DESC, "createdAt" DESC, "factionId" ASC
    LIMIT 1;
  END IF;

  v_gap := v_controller_influence - v_challenger_influence;
  v_is_threatened := COALESCE(v_gap <= v_threshold, false);
  v_was_threatened := COALESCE(previous_state."isThreatened", false);
  v_changed_hands := previous_state."factionId" IS DISTINCT FROM v_controlling_faction_id;

  INSERT INTO "systemFactionControlThreats" (
    "systemId",
    "factionId",
    "challengerFactionId",
    "gap",
    "isThreatened",
    "updatedAt"
  )
  VALUES (
    p_system_id,
    v_controlling_faction_id,
    v_challenger_faction_id,
    v_gap,
    v_is_threatened,
    now()
  )
  ON CONFLICT ("systemId") DO UPDATE
  SET
    "factionId" = EXCLUDED."factionId",
    "challengerFactionId" = EXCLUDED."challengerFactionId",
    "gap" = EXCLUDED."gap",
    "isThreatened" = EXCLUDED."isThreatened",
    "updatedAt" = EXCLUDED."updatedAt";

  -- A new controller has not heard of a threat that only its predecessor was told about.
  IF v_is_threatened AND (NOT v_was_threatened OR v_changed_hands) THEN
    INSERT INTO "eventOutbox" ("eventType", "aggregateId", payload)
    VALUES (
      'factionControlThreatChanged',
      p_system_id,
      jsonb_build_object(
        'factionId', v_controlling_faction_id,
        'systemId', p_system_id,
        'status', 'entered',
        'challengerFactionId', v_challenger_faction_id,
        'gap', v_gap,
        'threshold', v_threshold
      )
    );
  ELSIF v_was_threatened AND NOT v_is_threatened THEN
    -- The payload requires a challenger and a gap. The current ones do not describe a faction that
    -- has lost control, and do not exist when no rival is left, so both cases keep the last known.
    IF v_changed_hands OR v_gap IS NULL THEN
      v_challenger_faction_id := previous_state."challengerFactionId";
      v_gap := previous_state."gap"::numeric;
    END IF;

    INSERT INTO "eventOutbox" ("eventType", "aggregateId", payload)
    VALUES (
      'factionControlThreatChanged',
      p_system_id,
      jsonb_build_object(
        'factionId', COALESCE(previous_state."factionId", v_controlling_faction_id),
        'systemId', p_system_id,
        'status', 'cleared',
        'challengerFactionId', v_challenger_faction_id,
        'gap', v_gap,
        'threshold', v_threshold
      )
    );
  END IF;
END;
$$;
