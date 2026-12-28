-- V2: Add supporting indexes for foreign-key lookups flagged by Supabase Advisor.
BEGIN;

CREATE INDEX IF NOT EXISTS idx_gr_item_costs_priced_by ON private.goods_receipt_item_costs(priced_by);
CREATE INDEX IF NOT EXISTS idx_cost_movements_created_by ON private.inventory_cost_movements(created_by);
CREATE INDEX IF NOT EXISTS idx_sale_prices_set_by ON private.product_sale_prices(set_by);
CREATE INDEX IF NOT EXISTS idx_sale_prices_unit_id ON private.product_sale_prices(unit_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_unit_id ON private.sale_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_sales_cancelled_by ON private.sales(cancelled_by);
CREATE INDEX IF NOT EXISTS idx_sales_posted_by ON private.sales(posted_by);
CREATE INDEX IF NOT EXISTS idx_sales_recorded_by ON private.sales(recorded_by);
CREATE INDEX IF NOT EXISTS idx_opening_item_costs_priced_by ON private.stock_opening_item_costs(priced_by);

CREATE INDEX IF NOT EXISTS idx_goods_receipt_items_unit_id ON public.goods_receipt_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_destination_location_id ON public.goods_receipts(destination_location_id);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_posted_by ON public.goods_receipts(posted_by);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_recorded_by ON public.goods_receipts(recorded_by);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_supplier_id ON public.goods_receipts(supplier_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_reversal_of_id ON public.inventory_movements(reversal_of_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_stock_location_id ON public.inventory_movements(stock_location_id);
CREATE INDEX IF NOT EXISTS idx_product_unit_conversions_unit_id ON public.product_unit_conversions(unit_id);
CREATE INDEX IF NOT EXISTS idx_products_base_unit_id ON public.products(base_unit_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_stock_opening_batches_posted_by ON public.stock_opening_batches(posted_by);
CREATE INDEX IF NOT EXISTS idx_stock_opening_batches_recorded_by ON public.stock_opening_batches(recorded_by);
CREATE INDEX IF NOT EXISTS idx_stock_opening_items_unit_id ON public.stock_opening_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_stock_return_items_unit_id ON public.stock_return_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_stock_returns_destination_location_id ON public.stock_returns(destination_location_id);
CREATE INDEX IF NOT EXISTS idx_stock_returns_posted_by ON public.stock_returns(posted_by);
CREATE INDEX IF NOT EXISTS idx_stock_returns_recorded_by ON public.stock_returns(recorded_by);
CREATE INDEX IF NOT EXISTS idx_stock_returns_source_location_id ON public.stock_returns(source_location_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfer_items_unit_id ON public.stock_transfer_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_dispatched_by ON public.stock_transfers(dispatched_by);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_driver_id_snapshot ON public.stock_transfers(driver_id_snapshot);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_received_by ON public.stock_transfers(received_by);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_recorded_by ON public.stock_transfers(recorded_by);
CREATE INDEX IF NOT EXISTS idx_vehicle_driver_assignments_assigned_by ON public.vehicle_driver_assignments(assigned_by);

COMMIT;
