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

## Database and security
- RLS is enabled on 24 operational and financial tables across public/private schemas.
- Financial price and payroll tables are private and protected by admin-only RLS.
- The stock balance view uses security_invoker=true, preserving the caller's rights and underlying RLS.
- Transfer RPCs enforce central-warehouse to consignment-store direction, check available quantities, and deny anonymous execution.
- Live privilege checks confirmed authenticated users cannot directly SELECT private payroll, receipt purchase prices, sale prices, or financial expenses.
- The original baseline migration SQL is still not fully reconstructed in the repository. The migration history is therefore not yet replayable from a clean database without recovering that baseline.

## Web app
- Next.js 15 + React 19 + TypeScript.
- Public landing page, login, admin dashboard, warehouse dashboard, and admin warehouse-user management exist.
- Shared modular operations workspace and role-specific route shells are committed.
- Admin modules: products, stock, locations, goods receipts, receipt pricing, transfers, returns, and warehouse account management.
- Warehouse modules: goods receipts, dispatch to stores, store returns, stock balances, and movement history.
- Goods receipts remain pending until admin supplies purchase/selling prices and posts them.
- Transfer dispatch and receipt confirmation are separate steps; a transfer is not a sale.
- Supabase secret credentials remain server-side in the account management API.

## Verification status
- GitHub Actions dependency installation succeeded.
- The first production build compiled application bundles but failed during TypeScript validation because the Supabase SSR cookie callback had an implicit any parameter.
- The callback has been annotated with the Supabase SSR CookieOptions type; a new CI run is required to verify the fix.
- Transfer RPC changes were applied to the live database and verified: authenticated execution allowed, anonymous execution denied.
- Operational workflows have not yet been tested end-to-end with real admin and warehouse sessions.

## Not ready for production
- Store sales entry and posting with inventory/COGS recognition.
- Weighted-average inventory costing and double-entry journals.
- Consignment settlements, cash/bank, receivables/payables, expenses, P&L and cashflow.
- Gift issue and promotional expense posting.
- Employee master, payroll entry and payroll reporting.
- Full multi-line transaction forms, correction/reversal workflows, audit trail, and backup/restore drill.
- Production hosting, environment secrets, Auth redirect URLs, and domain.
- Complete role-isolation and integration test suite.

See docs/MODULAR-ARCHITECTURE.md and docs/GO-LIVE-CHECKLIST.md.
