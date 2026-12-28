-- V2: Admin-only audit log reader. Private audit payloads remain hidden.
BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_audit_logs(
  p_limit integer DEFAULT 100
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  PERFORM private.require_app_actor(true, NULL);

  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 200 THEN
    RAISE EXCEPTION 'Jumlah baris audit harus antara 1 dan 200';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'actor_name', coalesce(p.display_name, 'Akun tidak ditemukan'),
        'action', a.action,
        'entity_type', a.entity_type,
        'entity_id', a.entity_id,
        'reason', a.reason,
        'occurred_at', a.occurred_at
      )
      ORDER BY a.occurred_at DESC, a.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT id, actor_profile_id, action, entity_type, entity_id, reason, occurred_at
    FROM private.audit_logs
    ORDER BY occurred_at DESC, id DESC
    LIMIT p_limit
  ) a
  LEFT JOIN public.profiles p ON p.id = a.actor_profile_id;

  RETURN jsonb_build_object('rows', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_audit_logs(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_audit_logs(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_admin_audit_logs(integer)
  IS 'Returns a limited audit event feed to Admin only; excludes private before/after payloads and network metadata.';

COMMIT;
