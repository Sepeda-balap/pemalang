DO $$
DECLARE d text; old_clause text; new_clause text;
BEGIN
 d:=pg_get_functiondef('public.rpc_admin_editable_sales(integer)'::regprocedure);
 old_clause:=$old$WHERE s.status='posted' ORDER BY s.sale_date DESC,s.sale_no DESC LIMIT p_limit$old$;
 new_clause:=$new$WHERE s.status='posted'
    AND NOT EXISTS(SELECT 1 FROM private.audit_logs al WHERE al.entity_id=s.id AND al.action='sale.edited')
  ORDER BY s.sale_date DESC,s.sale_no DESC LIMIT p_limit$new$;
 IF position(old_clause in d)=0 THEN RAISE EXCEPTION 'Editor sales filter clause not found'; END IF;
 EXECUTE replace(d,old_clause,new_clause);
END $$;
