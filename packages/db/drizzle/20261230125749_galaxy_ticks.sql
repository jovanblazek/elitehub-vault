CREATE TABLE "galaxyTicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"startedAt" timestamp with time zone NOT NULL,
	"detectedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "galaxyTicks_startedAt_unique" UNIQUE("startedAt")
);
--> statement-breakpoint
CREATE FUNCTION public.enqueue_galaxy_tick_detected_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public."eventOutbox" ("eventType", payload)
  VALUES ('galaxyTickDetected', jsonb_build_object('startedAt', NEW."startedAt"));

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER galaxy_ticks_detected_trigger
AFTER INSERT ON "galaxyTicks"
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_galaxy_tick_detected_event();
