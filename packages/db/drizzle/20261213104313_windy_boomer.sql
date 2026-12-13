CREATE TABLE "factionStateHistory" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"factionId" uuid NOT NULL,
	"systemId" uuid NOT NULL,
	"isPresent" boolean NOT NULL,
	"influence" double precision,
	"happiness" "factionHappinessEnum",
	"activeStates" "factionStateEnum"[],
	"pendingStates" "factionStateEnum"[],
	"recoveringStates" "factionStateEnum"[],
	"activeStatesRaw" jsonb,
	"pendingStatesRaw" jsonb,
	"recoveringStatesRaw" jsonb,
	"observedAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "factionStateHistory_payload_matches_presence" CHECK ((
        "factionStateHistory"."isPresent" AND "factionStateHistory"."influence" IS NOT NULL
        AND "factionStateHistory"."activeStates" IS NOT NULL AND "factionStateHistory"."pendingStates" IS NOT NULL AND "factionStateHistory"."recoveringStates" IS NOT NULL
        AND "factionStateHistory"."activeStatesRaw" IS NOT NULL AND "factionStateHistory"."pendingStatesRaw" IS NOT NULL AND "factionStateHistory"."recoveringStatesRaw" IS NOT NULL
      ) OR (
        NOT "factionStateHistory"."isPresent" AND "factionStateHistory"."influence" IS NULL AND "factionStateHistory"."happiness" IS NULL
        AND "factionStateHistory"."activeStates" IS NULL AND "factionStateHistory"."pendingStates" IS NULL AND "factionStateHistory"."recoveringStates" IS NULL
        AND "factionStateHistory"."activeStatesRaw" IS NULL AND "factionStateHistory"."pendingStatesRaw" IS NULL AND "factionStateHistory"."recoveringStatesRaw" IS NULL
      ))
);
--> statement-breakpoint
ALTER TABLE "systems" ADD COLUMN "factionsObservedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "factionStateHistory" ADD CONSTRAINT "factionStateHistory_factionId_factions_id_fk" FOREIGN KEY ("factionId") REFERENCES "public"."factions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "factionStateHistory" ADD CONSTRAINT "factionStateHistory_systemId_systems_id_fk" FOREIGN KEY ("systemId") REFERENCES "public"."systems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "factionStateHistory_createdAt_id_index" ON "factionStateHistory" USING btree ("createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "factionStateHistory_factionId_createdAt_id_index" ON "factionStateHistory" USING btree ("factionId","createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "factionStateHistory_systemId_createdAt_id_index" ON "factionStateHistory" USING btree ("systemId","createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "factionStateHistory_factionId_systemId_createdAt_id_index" ON "factionStateHistory" USING btree ("factionId","systemId","createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);