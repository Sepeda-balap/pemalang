BEGIN;

-- Preserve the already-reviewed implementations behind private names.
ALTER FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text)
  RENAME TO rpc_create_goods_receipt__impl;
ALTER FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb)
  RENAME TO rpc_price_and_post_goods_receipt__impl;
ALTER FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  RENAME TO rpc_create_stock_transfer__impl;

-- Internal implementations must never be callable directly by API roles.
REVOKE ALL ON FUNCTION public.rpc_create_goods_receipt__impl(text,uuid,date,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_price_and_post_goods_receipt__impl(uuid,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_create_stock_transfer__impl(text,text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;

-- Validate JSON shape before delegating. SQL three-valued logic means
-- "jsonb_typeof(NULL) <> 'array'" is NULL, not TRUE; use IS DISTINCT FROM.
CREATE FUNCTION public.rpc_create_goods_receipt(
  p_receipt_no text,
  p_supplier_id uuid,
  p_receipt_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF p_items IS NULL
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items)=0 THEN
    RAISE EXCEPTION 'Receipt items must be a non-empty JSON array';
  END IF;

  RETURN public.rpc_create_goods_receipt__impl(
    p_receipt_no,p_supplier_id,p_receipt_date,p_items,p_notes
  );
END
$$;

CREATE FUNCTION public.rpc_price_and_post_goods_receipt(
  p_receipt_id uuid,
  p_pricing jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_item_count bigint;
  v_price_count bigint;
BEGIN
  IF p_pricing IS NULL
     OR jsonb_typeof(p_pricing) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Pricing must be a JSON array';
  END IF;

  SELECT count(*) INTO v_item_count
  FROM public.goods_receipt_items
  WHERE receipt_id=p_receipt_id;

  SELECT count(*) INTO v_price_count
  FROM jsonb_array_elements(p_pricing);

  IF v_item_count=0 OR v_price_count<>v_item_count THEN
    RAISE EXCEPTION 'Provide exactly one price entry per receipt item';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_pricing) e(value)
    WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'object'
       OR nullif(e.value->>'receipt_item_id','') IS NULL
       OR nullif(e.value->>'purchase_unit_price','') IS NULL
       OR nullif(e.value->>'sale_unit_price','') IS NULL
  ) THEN
    RAISE EXCEPTION 'Each price entry requires item ID, purchase price, and sale price';
  END IF;

  -- Every receipt item must occur exactly once; unknown IDs and duplicates fail.
  IF EXISTS (
    SELECT 1
    FROM public.goods_receipt_items g
    WHERE g.receipt_id=p_receipt_id
      AND (
        SELECT count(*)
        FROM jsonb_array_elements(p_pricing) e(value)
        WHERE e.value->>'receipt_item_id'=g.id::text
      ) <> 1
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_pricing) e(value)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.goods_receipt_items g
      WHERE g.receipt_id=p_receipt_id
        AND g.id::text=e.value->>'receipt_item_id'
    )
  ) THEN
    RAISE EXCEPTION 'Pricing entries must match receipt items one-to-one';
  END IF;

  PERFORM public.rpc_price_and_post_goods_receipt__impl(p_receipt_id,p_pricing);
END
$$;

CREATE FUNCTION public.rpc_create_stock_transfer(
  p_transfer_no text,
  p_transfer_type text,
  p_source uuid,
  p_destination uuid,
  p_transfer_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF p_items IS NULL
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items)=0 THEN
    RAISE EXCEPTION 'Transfer items must be a non-empty JSON array';
  END IF;

  RETURN public.rpc_create_stock_transfer__impl(
    p_transfer_no,p_transfer_type,p_source,p_destination,p_transfer_date,p_items,p_notes
  );
END
$$;

REVOKE ALL ON FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  TO authenticated;

COMMENT ON FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text)
  IS 'Creates a pending-pricing receipt; validates non-empty item array before internal transaction.';
COMMENT ON FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb)
  IS 'Admin-only receipt pricing; requires an exact one-to-one mapping between receipt items and price entries.';
COMMENT ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  IS 'Creates a draft stock transfer; validates non-empty item array before internal transaction.';

COMMIT;
