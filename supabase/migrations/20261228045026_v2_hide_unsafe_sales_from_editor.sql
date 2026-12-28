DO $$
DECLARE d text; old_clause text; new_clause text;
BEGIN
 d:=pg_get_functiondef('public.rpc_admin_editable_sales(integer)'::regprocedure);
 old_clause:=$old$WHERE s.status='posted'
    AND NOT EXISTS(SELECT 1 FROM private.audit_logs al WHERE al.entity_id=s.id AND al.action='sale.edited')
  ORDER BY s.sale_date DESC,s.sale_no DESC LIMIT p_limit$old$;
 new_clause:=$new$WHERE s.status='posted'
    AND NOT EXISTS(SELECT 1 FROM private.audit_logs al WHERE al.entity_id=s.id AND al.action='sale.edited')
    AND NOT EXISTS(
      SELECT 1 FROM private.sale_items si
      JOIN private.inventory_cost_movements cm ON cm.product_id=si.product_id
      WHERE si.sale_id=s.id AND cm.created_at>s.posted_at
        AND NOT(cm.reference_type='sale' AND cm.reference_id=s.id)
    )
    AND NOT EXISTS(
      SELECT 1 FROM private.sale_items si
      JOIN public.inventory_movements im ON im.product_id=si.product_id
      WHERE si.sale_id=s.id AND im.created_at>s.posted_at
        AND NOT(im.reference_type='sale' AND im.reference_id=s.id)
    )
  ORDER BY s.sale_date DESC,s.sale_no DESC LIMIT p_limit$new$;
 IF position(old_clause in d)=0 THEN RAISE EXCEPTION 'Editor list safety filter not found'; END IF;
 EXECUTE replace(d,old_clause,new_clause);
END $$;
