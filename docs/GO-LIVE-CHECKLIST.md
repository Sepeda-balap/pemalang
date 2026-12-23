# Go-live Checklist

The app is not production-ready until every required item below is verified with real accounts and a clean deployment.

## Hosting and configuration

- [ ] Choose and configure a production host for Next.js.
- [ ] Set `NEXT_PUBLIC_SUPABASE_URL`.
- [ ] Set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- [ ] Set server-only `SUPABASE_SECRET_KEY` for warehouse account administration.
- [ ] Configure production URL and Auth redirect URLs.
- [ ] Confirm HTTPS and production build/CI pass.
- [ ] Keep the GitHub repository public only if no secrets, customer data, or private exports are committed.

## Identity and security

- [x] Admin profile exists and has role `admin`.
- [x] Warehouse account API checks the authenticated user's active admin profile.
- [x] Warehouse account API keeps Auth Admin credentials server-side.
- [x] Private financial tables use admin-only RLS policies.
- [x] Stock balance view uses `security_invoker=true`.
- [ ] Configure server secret key in hosting.
- [ ] Test login, logout, disabled account, password reset, and email update.
- [ ] Test with a warehouse account that it cannot select any private financial table or see any price/cost/payroll data.
- [ ] Test that a warehouse account cannot change roles or master data.
- [ ] Enable MFA for admin where practical.

## Operational modules

- [ ] Product and unit master data.
- [ ] Supplier, employee, and consignment-store master data.
- [ ] Goods receipt, pending pricing, and admin posting.
- [ ] Transfer to store, dispatch, and receipt confirmation.
- [x] Store actual-sales reporting and revenue/COGS posting (database RPC, UI form, and rollback smoke test).
- [ ] Store returns by good/reject/damaged condition.
- [ ] Gifts and promotional expense posting.
- [ ] Cash/bank, settlements, receivables/payables, and expenses.
- [ ] Monthly payroll and incentives.
- [x] Weighted-average inventory cost ledger for receipt, transfer, return, and store-sale movements.\n- [ ] Opening stock and cost-basis initialization workflow.
- [ ] Profit/loss and cashflow reports.

## Data integrity and recovery

- [ ] Export the original baseline migration and verify all migrations can be replayed in a clean branch.
- [x] Rollback smoke test for receipt → transfer → sale → return and accounting journal calculations.\n- [ ] Add persistent transaction-level integration tests and role-isolation tests.
- [ ] Test duplicate submissions and insufficient-stock rejection.
- [ ] Verify timezone/date handling (Asia/Jakarta).
- [ ] Configure and test database backups and restore procedure.
- [ ] Create a first stock count/opening-balance process.
- [ ] Reconcile initial product, store, supplier, employee, and opening cash data before go-live.

## Current status

A live database and initial dashboards exist. Product/location, receipt, transfer, return, and consignment sales flows have an initial implementation. Finance settlements, expenses, payroll, opening stock, audit, complete role-isolation tests, and production deployment are still incomplete. Do not enter live business transactions until the remaining items above are complete.
