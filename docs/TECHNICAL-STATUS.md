# Technical Status — 2026-12-23

## Supabase project
- Name: pemalang
- Ref: jicnntchudqpogrllyga
- Region: ap-southeast-1 (Singapore)
- PostgreSQL: 17
- Status: active and healthy

## Business identity
- Teh Sepeda Balap is the distribution business represented by this application.
- It cooperates with PT Beverly International Pekalongan as a producer/supplier partner.
- The distribution business and this application are not owned by PT Beverly International.

## Applied migrations
1. 20261223134512_initial_distributor_schema
2. 20261223135332_secure_inventory_workflows
3. 20261223135714_fix_grants_returns_and_indexes
4. 20261223140009_lock_transaction_headers_and_lines
5. 20261223140014_deduplicate_transaction_line_policies
6. 20261223141705_secure_stock_balances_view
7. 20261223142016_enforce_consignment_transfer_locations
8. 20261223142247_financial_ledger_and_consignment_sales_posting
9. 20261223142301_admin_store_sales_line_pricing

## Database and security
- RLS is enabled on operational and financial tables across public/private schemas.
- Financial prices, payroll and journal data are in the private schema and protected by admin-only RLS.
- The stock balance view uses security_invoker=true, preserving the caller's rights and underlying RLS.
- Transfer RPCs enforce central-warehouse to consignment-store direction, check available quantities and deny anonymous execution.
- Receipt pricing/posting creates private movement-cost records and a balanced inventory/payables journal.
- Consignment sales posting removes stock from the store, calculates weighted-average COGS from the cost ledger, and posts receivable/revenue and COGS/inventory journal lines.
- Admin-only P&L and cash-flow views are available; they use security_invoker=true.
- Live privilege checks confirmed authenticated users cannot directly SELECT private payroll, receipt purchase prices, sale prices, or financial expenses.
- The original baseline migration SQL is still not fully reconstructed in the repository. The migration chain is therefore not yet replayable from a clean database.

## Web application
- Next.js 15 + React 19 + TypeScript.
- Public landing page, login, admin dashboard, warehouse dashboard, and admin warehouse-user management exist.
- Shared operations workspace and role-specific route shells are committed.
- Admin modules: products, stock, locations, goods receipts, receipt pricing, transfers, consignment sales, returns, and warehouse account management.
- Warehouse modules: goods receipts, dispatch to stores, store returns, stock balances, and movement history.
- Goods receipts remain pending until admin supplies purchase/selling prices and posts them.
- Transfer dispatch and receipt confirmation are separate steps; a transfer is not a sale.
- Sales reports are entered by admin; posting records actual sales, reduces store stock, creates receivables, and records revenue and COGS.
- Current transaction forms support one product line per submission; multi-line forms and editing of draft transactions remain to be completed.

## Verification status
- GitHub Actions production build passed after fixing the Supabase SSR cookie callback type.
- Database smoke test passed in a transaction that was rolled back: receipt -> pricing/posting -> dispatch -> store receipt -> actual sale -> store return; expected store quantity, sales revenue, and COGS were verified.
- A follow-up query confirmed all temporary test records were rolled back; no test transactions remain in the live project.
- Transfer and sales RPCs are authenticated-only; admin-only pricing/posting functions validate the active admin role.
- End-to-end browser testing with the real admin and a separate warehouse account is still outstanding.

## Not ready for production
- Supplier/customer subledgers and accounts-payable/receivable settlements.
- Cash/bank transactions, operating expenses, payroll accrual/payment, and full financial reports.
- Gift issue and promotional expense posting.
- Employee master and monthly payroll UI.
- Opening-balance workflow with cost basis; existing stock cannot be transferred or sold until cost history is initialized.
- Multi-line transaction forms, draft editing/cancellation, and reversal/correction workflows.
- Full audit trail, role-isolation test suite, and backup/restore drill.
- Production hosting, environment secrets, Auth redirect URLs, and domain.

See docs/MODULAR-ARCHITECTURE.md and docs/GO-LIVE-CHECKLIST.md.
