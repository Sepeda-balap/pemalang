# Database RPC — V2 business transactions

The business write paths use narrowly scoped PostgreSQL RPCs. Browser clients do not receive direct table write privileges. All SECURITY DEFINER functions pin search_path = '', schema-qualify relations, validate the active profile, and have explicit execute grants.

## Migration 003 — receipts and transfers

- rpc_create_goods_receipt: warehouse records product, unit, quantity, and condition only. It creates a pending-pricing receipt.
- rpc_price_and_post_goods_receipt: Admin supplies purchase and sale prices; the receipt is posted, stock movements are written, and moving-average cost is updated.
- rpc_create_stock_transfer: creates a transfer draft and its transit location.
- rpc_dispatch_stock_transfer: checks available stock and moves quantities from source to transit.
- rpc_receive_stock_transfer: moves quantities from transit to destination.

## Migration 005 — sales, stock returns, and Admin summary

### Sales

- rpc_create_sale(p_sale_no, p_sale_date, p_salesperson_id, p_items, p_notes)
- Each item contains product_id, source_location_id, unit_id, and quantity. The client never supplies a price, discount, or HPP.
- One sale number is restricted to one source location. The source must be an active vehicle or salesperson stock location.
- For a vehicle source, the RPC snapshots the active driver assignment. A vehicle without an active driver assignment cannot be used for a sale.
- The active sale price is read from private.product_sale_prices; weighted-average HPP is read from private.inventory_cost_balances.
- The RPC checks location stock and global sellable cost quantity, writes the private sale header/lines, reduces the source stock ledger once, updates cost balances/movements, and audits the posted sale in one transaction.
- Any failure rolls back the complete sale; posted sales are not edited or deleted by this RPC.

### Unsold stock returns

- rpc_create_stock_return(p_return_no, p_source_location_id, p_destination_location_id, p_return_date, p_items, p_notes)
- This workflow means unsold stock returned from a vehicle/salesperson location to the central warehouse. It is not a customer refund or credit-note workflow.
- Each item contains product_id, unit_id, quantity, and condition.
- The RPC validates source and destination locations and available source stock, then writes the source-out and warehouse-in ledger movements atomically.
- Good stock remains sellable. Damaged, reject, and expired stock is classified as non-sellable and its cost is reclassified from the sellable pool.

### Admin financial summary

- rpc_admin_monthly_sales_summary(p_start, p_end) is callable only by authenticated users whose active profile role is Admin.
- It returns month-to-date net omzet, HPP, gross profit, transaction count, and five recent sales (including salesperson and driver names).
- It reads private financial tables inside the function. The private schema is not exposed through the Data API.

## Validation and deployment status

- Migrations 001–004 have been applied to the local Supabase database and the reported negative payload tests passed.
- Migration 005 is committed to the V2 branch but has NOT yet been applied to the local database.
- Successful sale/return transaction tests, stock reconciliation, HPP reconciliation, and Supabase database advisors remain pending.
- Do not apply migrations to the remote Supabase project or deploy production without explicit approval.