# Technical Status — 2026-12-23

## Supabase project

- Name: pemalang
- Ref: jicnntchudqpogrllyga
- Region: ap-southeast-1 (Singapore)
- PostgreSQL: 17
- Status: active and healthy
- Admin Auth profile: configured, confirmed email, active, role `admin`.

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
10. 20261223142622_finance_settlements_expenses_and_payroll
11. 20261223142633_fix_financial_balances_and_supplier_journals
12. 20261223142705_grant_admin_financial_views_select
13. 20261223142857_warehouse_read_supplier_directory
14. 20261223143052_opening_stock_gifts_and_employee_advances
15. 20261223143450_split_admin_write_policies
16. 20261223144039_link_warehouse_profiles_to_employees

## Database and security

- RLS is enabled on every table in public/private schemas.
- Purchase prices, selling prices, cost records, payroll, expenses, settlements and journals are kept in the private schema or admin-only views, protected by admin RLS.
- Public financial views use `security_invoker=true`.
- Stock balance view uses `security_invoker=true`.
- Transfer RPCs enforce central-warehouse to consignment-store direction and check available quantities.
- Receipt posting creates private movement-cost records and inventory/payables journal lines.
- Consignment sales posting reduces store stock, calculates weighted-average COGS and posts receivable/revenue and COGS/inventory journal lines.
- Supplier payments, store settlements, expenses, payroll and employee advances have dedicated posting RPCs.
- Opening stock records quantity and cost basis; gifts reduce stock and book cost to promotion expense.
- Warehouse profiles can be linked to employee records; an admin-only activity view aggregates stock movements by linked account.
- Authenticated users can execute selected public RPCs, but each privileged function checks `private.is_admin()` or the allowed app role. These are intentional role-checked SECURITY DEFINER endpoints.
- Supabase advisor warnings still include leaked-password protection disabled. Enable it in Supabase Auth settings before go-live. Informational unindexed-FK findings remain for later indexing review. Recharts 2.15.4 and ESLint 9.39.5 emit deprecation notices but are not flagged as vulnerabilities by the current npm audit.
- Multiple permissive read-policy findings were addressed by splitting admin write policies from shared read policies.
- The initial schema migration source is still missing from the repository, so a clean database cannot yet be provisioned solely from the committed migration folder. The other 15 applied migrations have source files whose timestamps now match the Supabase migration history.

## Web application

- Next.js 15.5.31 + React 19 + TypeScript.
- Public landing page, login, admin dashboard and warehouse dashboard.
- Modular feature workspaces:
  - Inventory operations: products, locations, receipts, transfers, returns and movement history.
  - Opening stock and cost-basis initialization.
  - Gift issue and promotion expense.
  - Consignment sales reporting.
  - Finance: P&L, cash flow, AR/AP balances, settlements, supplier payments, expenses and supplier master.
  - Payroll: employee master, employee advances, monthly payroll, posting and payment.
  - Warehouse account management: create account, change email/login, reset password, activate/deactivate, and link account to employee.
- Warehouse account creation requires an existing active employee record. This makes warehouse movement history reportable by employee.
- Goods receipts remain pending until admin supplies purchase/selling prices and posts them.
- Transfer dispatch and receipt confirmation are separate steps; a transfer is not a sale.
- Current transaction forms generally submit one product line per transaction. Multi-line forms and draft editing remain future work.

## Verification status

- GitHub Actions production build passed on commit 9b682f90 using Node.js 22, `npm ci`, Next.js 15.5.31 and the committed npm lockfile. The workflow runs `npm audit` and gates high-severity findings; the latest run reported 0 vulnerabilities after overriding PostCSS to 8.5.35.
- Database smoke test passed in a rolled-back transaction for receipt -> pricing/posting -> dispatch -> store receipt -> actual sale -> store return. Expected store quantity, revenue and COGS were checked.
- A follow-up query confirmed the temporary stock/sales test records were rolled back; no test transactions remain.
- Database catalog checks confirmed RLS is enabled on every table in public/private schemas.
- Function privilege checks confirmed privileged RPCs are executable by authenticated users but not anon; function bodies enforce role checks.
- Finance/payroll/gift/opening-stock workflows are implemented but still require full transactional and real-browser testing with admin and warehouse accounts.
- End-to-end browser testing with the real admin and separate warehouse users is outstanding.

## Remaining before production

- Recover the initial baseline migration and replay all migrations on a clean development database.
- Configure hosting and production environment variables, Auth site URL and redirect URLs.
- Enable Supabase leaked-password protection and change the temporary admin password to a unique strong password.
- Create employee records, link the two warehouse accounts, and test role isolation with real sessions.
- Test finance, payroll, supplier payments, store settlements, opening stock and gifts end to end.
- Add multi-line transactions, draft editing/cancellation, and reversal/correction workflows.
- Add persistent automated database integration and role-isolation tests.
- Complete audit log and backup/restore drill.
- Reconcile opening product, supplier, employee, store and cash/bank data before go-live.

See `docs/MODULAR-ARCHITECTURE.md`, `docs/GO-LIVE-CHECKLIST.md` and `docs/DEPLOYMENT.md`.
