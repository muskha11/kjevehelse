-- The audit log may only shrink through retention: rows younger than 5 years can never be
-- deleted, and the table cannot be truncated, whichever database role is connected.
-- (UPDATE is already refused by audit_log_no_update from the initial migration.)
-- Keep the interval in sync with RETENTION.auditLogDays in worker/maintenance.ts.

CREATE OR REPLACE FUNCTION audit_log_guard_delete() RETURNS trigger AS $$
BEGIN
  IF OLD."createdAt" >= now() - interval '5 years' THEN
    RAISE EXCEPTION 'audit_log rows are kept for 5 years';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_early_delete BEFORE DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION audit_log_guard_delete();

CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutable();
