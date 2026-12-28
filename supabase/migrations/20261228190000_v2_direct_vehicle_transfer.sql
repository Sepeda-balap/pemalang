BEGIN;

-- A loaded vehicle transfer is complete when the load is recorded.
-- Keep the existing ledger and audit implementation, but execute dispatch
-- and destination posting in the same database transaction/RPC.
CREATE OR REPLACE FUNCTION public.rpc_create_stock_transfer(
  p_transfer_no text,
  p_transfer_type text,
  p_source uuid,
  p_destination uuid,
  p_transfer_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transfer_id uuid;
BEGIN
  IF p_items IS NULL
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Transfer items must be a non-empty JSON array';
  END IF;

  v_transfer_id := public.rpc_create_stock_transfer__impl(
    p_transfer_no,
    p_transfer_type,
    p_source,
    p_destination,
    p_transfer_date,
    p_items,
    p_notes
  );

  -- No separate arrival confirmation: the stock is now at the vehicle.
  PERFORM public.rpc_dispatch_stock_transfer(v_transfer_id);
  PERFORM public.rpc_receive_stock_transfer(v_transfer_id);

  RETURN v_transfer_id;
END
$$;

REVOKE ALL ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  TO authenticated;

COMMENT ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text)
  IS 'Creates and posts a stock transfer atomically from source to destination; vehicle stock is available immediately without arrival confirmation.';

COMMIT;
