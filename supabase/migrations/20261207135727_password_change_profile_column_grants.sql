-- REVIEW: apply only after explicit approval on mixyhfdlzjarvszinytk.
-- BYPASSRLS does not grant UPDATE. The existing protection trigger already
-- permits service_role to change only these two fields.
GRANT UPDATE (must_change_password, updated_at)
ON bitacora.perfiles TO service_role;

-- Rollback (disables completion again):
-- REVOKE UPDATE (must_change_password, updated_at)
-- ON bitacora.perfiles FROM service_role;
