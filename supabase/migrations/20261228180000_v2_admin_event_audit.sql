-- V2: Allow server actions to append narrowly allowlisted Admin audit events.
BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_log_admin_event(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_summary jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);

  IF p_action NOT IN (
    'master_data.updated',
    'user_account.created',
    'user_account.updated',
    'user_account.activated',
    'user_account.deactivated'
  ) THEN
    RAISE EXCEPTION 'Jenis aktivitas audit tidak diizinkan';
  END IF;
  IF p_entity_type NOT IN (
    'category','unit','product','supplier','vehicle','driver','salesperson','user_account'
  ) THEN
    RAISE EXCEPTION 'Jenis entitas audit tidak diizinkan';
  END IF;
  IF p_entity_id IS NULL THEN
    RAISE EXCEPTION 'ID entitas audit wajib diisi';
  END IF;
  IF p_summary IS NULL OR jsonb_typeof(p_summary) <> 'object' THEN
    RAISE EXCEPTION 'Ringkasan audit harus berupa objek';
  END IF;

  PERFORM private.write_audit(
    v_actor,
    p_action,
    p_entity_type,
    p_entity_id,
    p_summary
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_log_admin_event(text,text,uuid,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_log_admin_event(text,text,uuid,jsonb) TO authenticated;

COMMENT ON FUNCTION public.rpc_admin_log_admin_event(text,text,uuid,jsonb)
  IS 'Admin-only allowlisted audit event writer for server-managed master data and warehouse account changes.';

COMMIT;
