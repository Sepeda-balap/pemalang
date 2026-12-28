DO $$
DECLARE
  v_definition text;
  v_anchor text := '  -- Reverse the original stock movements with compensating movements.';
  v_insert text := $guard$
  -- Editing a return after later cost-ledger activity for any involved SKU
  -- could change moving-average HPP or historical COGS. Block that case.
  IF EXISTS (
    SELECT 1
    FROM private.inventory_cost_movements cm
    WHERE cm.product_id IN (
      SELECT i.product_id FROM public.stock_return_items i WHERE i.return_id=p_return_id
      UNION
      SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value)
    )
      AND cm.created_at > h.posted_at
      AND NOT (cm.reference_type='stock_return' AND cm.reference_id=p_return_id)
  ) THEN
    RAISE EXCEPTION 'HPP barang sudah berubah setelah retur diposting; edit ditolak agar saldo HPP dan laba historis tetap konsisten';
  END IF;

  -- Reverse the original stock movements with compensating movements.$guard$;
BEGIN
  SELECT pg_get_functiondef('public.rpc_update_stock_return(uuid,text,uuid,uuid,date,jsonb,text)'::regprocedure)
  INTO v_definition;
  IF position(v_anchor in v_definition)=0 THEN
    RAISE EXCEPTION 'Function anchor not found; migration aborted';
  END IF;
  v_definition := replace(v_definition,v_anchor,v_insert);
  EXECUTE v_definition;
END $$;