-- Courier tracking history is append-only, like order_events, audit_logs and stock_movements.
CREATE OR REPLACE FUNCTION courier_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'courier_events is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER courier_events_no_update_delete
  BEFORE UPDATE OR DELETE ON "courier_events"
  FOR EACH ROW EXECUTE FUNCTION courier_events_immutable();
--> statement-breakpoint
CREATE TRIGGER courier_events_no_truncate
  BEFORE TRUNCATE ON "courier_events"
  FOR EACH STATEMENT EXECUTE FUNCTION courier_events_immutable();
