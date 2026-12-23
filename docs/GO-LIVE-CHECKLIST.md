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
- [ ] Store actual-sales reporting and revenue/COGS posting.
- [ ] Store returns by good/reject/damaged condition.
- [ ] Gifts and promotional expense posting.
- [ ] Cash/bank, settlements, receivables/payables, and expenses.
- [ ] Monthly payroll and incentives.
- [ ] Inventory valuation and weighted-average COGS.
- [ ] Profit/loss and cashflow reports.

## Data integrity and recovery

- [ ] Export the original baseline migration and verify all migrations can be replayed in a clean branch.
- [ ] Add transaction-level integration tests and role-isolation tests.
- [ ] Test duplicate submissions and insufficient-stock rejection.
- [ ] Verify timezone/date handling (Asia/Jakarta).
- [ ] Configure and test database backups and restore procedure.
- [ ] Create a first stock count/opening-balance process.
- [ ] Reconcile initial product, store, supplier, employee, and opening cash data before go-live.

## Current status

A live database and initial dashboards exist, but several route links are still placeholders and core workflows/accounting are incomplete. Do not enter live business transactions until the unfinished operational modules and security tests above are complete.
