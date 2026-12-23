# Go-live Checklist

The core feature modules are implemented, but this application is **not yet production-ready**. Go-live requires a real deployment, real-account security tests, database recovery verification and operational reconciliation.

## Hosting and configuration

- [ ] Connect Vercel to GitHub repository `Sepeda-balap/pemalang`.
- [ ] Set `NEXT_PUBLIC_SUPABASE_URL`.
- [ ] Set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- [ ] Set server-only `SUPABASE_SECRET_KEY`.
- [ ] Configure production Site URL and Auth redirect URLs in Supabase.
- [ ] Confirm HTTPS and production build/CI pass on the final deployment.
- [ ] Keep the public GitHub repository free of secrets, customer data and database exports.

## Identity and security

- [x] Admin Auth profile exists, email is confirmed, and role is `admin`.
- [x] Warehouse account API verifies the authenticated user's active admin profile.
- [x] Warehouse account API keeps Auth Admin credentials server-side.
- [x] Warehouse accounts can be linked to employee records.
- [x] Private financial tables use admin-only RLS policies.
- [x] All public/private tables have RLS enabled.
- [x] Stock and financial views use `security_invoker=true`.
- [x] Admin write policies were separated from shared read policies to remove multiple permissive SELECT policies.
- [ ] Change the temporary admin password to a unique strong password.
- [ ] Enable Supabase leaked-password protection.
- [ ] Test login, logout, disabled account, email change, password reset and employee linking.
- [ ] Test with a real warehouse account that it cannot read purchase/sale prices, cost, payroll, expenses, settlements or journals.
- [ ] Test that warehouse users cannot write master data or change roles.
- [ ] Enable MFA for admin where practical.

## Operational modules

- [x] Product, supplier, employee and consignment-store master-data forms.
- [x] Goods receipt, pending pricing and admin posting.
- [x] Transfer to store, dispatch and receipt confirmation.
- [x] Store actual-sales reporting and revenue/COGS posting.
- [x] Store returns by good/reject/damaged condition.
- [x] Gift issue and promotion expense posting.
- [x] Opening stock with cost basis.
- [x] Cash/bank store settlements, supplier payments, receivables/payables and operating expenses.
- [x] Monthly payroll, manual incentives/deductions, employee advances and payroll payment.
- [x] P&L, cash-flow and employee stock-activity views.
- [ ] Test all workflows end to end in the browser using the admin and two warehouse accounts.
- [ ] Add multi-line transaction forms, draft editing/cancellation and reversal/correction workflows.

## Data integrity and recovery

- [x] Weighted-average inventory cost ledger for receipt, transfer, return, store sale, opening stock and gifts.
- [x] Rollback smoke test for receipt → pricing/posting → dispatch → store receipt → actual sale → return; revenue, COGS and remaining stock were checked.
- [x] Follow-up query confirmed temporary smoke-test records were rolled back.
- [x] Confirmed RLS is enabled on all tables in the public and private schemas.
- [ ] Recover the original baseline migration SQL; its source was not captured during initial provisioning.
- [ ] Replay the full migration chain in a clean development database and compare it with production.
- [ ] Add persistent transaction integration tests and role-isolation tests.
- [ ] Test duplicate submissions and insufficient-stock rejection across all modules.
- [ ] Verify Asia/Jakarta timezone/date handling.
- [ ] Configure encrypted off-site database backups and test a restore.
- [ ] Reconcile products, suppliers, employees, stores, opening stock and opening cash/bank balances before go-live.

## Security advisor notes

- Supabase advisor no longer reports the earlier multiple-permissive-read-policy warnings.
- Advisor still reports leaked-password protection disabled; enable it in Auth settings before production.
- Advisor reports authenticated execution on public SECURITY DEFINER RPCs. These are intentional transaction endpoints with explicit admin/warehouse role checks; retain these checks and review them whenever a function changes.
- Informational unindexed-foreign-key findings remain for later performance review.

## Current status

The modular application and the core database workflows are implemented, and the Next.js production build passes in GitHub Actions. The live database has the admin profile configured. However, no production host/domain is connected yet, the original baseline migration is not fully replayable from GitHub, and finance/payroll/gift/opening-stock flows still need real-account browser tests. Do not enter live business transactions until the remaining items above are completed.
