-- Custom migration: the ten platform roles and the append-only audit trail.
INSERT INTO "roles" ("code", "name", "staff") VALUES
  ('super_admin',        'Super Admin',        true),
  ('platform_admin',     'Platform Admin',     true),
  ('finance_officer',    'Finance Officer',    true),
  ('support_officer',    'Support Officer',    true),
  ('supplier_owner',     'Supplier Owner',     false),
  ('supplier_staff',     'Supplier Staff',     false),
  ('warehouse_operator', 'Warehouse Operator', false),
  ('seller',             'Seller',             false),
  ('customer',           'Customer',           false),
  ('courier_operator',   'Courier Operator',   false)
ON CONFLICT ("code") DO UPDATE SET "name" = EXCLUDED."name", "staff" = EXCLUDED."staff";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_immutable();
