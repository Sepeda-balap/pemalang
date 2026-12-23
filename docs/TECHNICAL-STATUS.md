# Technical Status — 2026-12-23

## Supabase project
- Name: `pemalang`
- Ref: `jicnntchudqpogrllyga`
- Region: `ap-southeast-1` (Singapore)
- PostgreSQL: 17
- Status: `ACTIVE_HEALTHY`
- URL: `https://jicnntchudqpogrllyga.supabase.co`

## Applied migrations
1. `20261223134512_initial_distributor_schema`
2. `20261223135332_secure_inventory_workflows`
3. `20261223135714_fix_grants_returns_and_indexes`
4. `20261223140009_lock_transaction_headers_and_lines`
5. `20261223140014_deduplicate_transaction_line_policies`

## Database domains
- Profiles and roles; locations; products, categories, units and unit conversions.
- Suppliers and employees.
- Goods receipts and lines; private per-receipt purchase/selling prices.
- Consignment stock transfers and lines.
- Store sales reports and private sales financials.
- Store returns with good/reject/damaged condition classification.
- Gift issues; inventory movement ledger; stock balance view.
- Private payroll, expenses and store settlements.
- RLS enabled on 24 tables across public and private schemas.

## Security
- Private prices and finance tables have no direct grants to browser roles.
- Verification query confirmed authenticated users cannot directly read `private.receipt_line_prices`.
- Verification query confirmed no price-named columns exist in the public products table.
- New Auth accounts receive role `warehouse` by default.
- Admin-only receipt pricing and posting uses `admin_price_and_post_receipt`.
- Warehouse/admin transfer dispatch and receipt use `dispatch_stock_transfer` and `receive_stock_transfer`.
- Warehouse/admin store returns use `post_store_return`; source must be a consignment store and destination must be the central warehouse.
- Direct UPDATE grants on receipt, transfer and return headers were revoked; status transitions must use validated RPCs.
- Transaction line insertion policies require the parent to remain in its draft/pending state.
- Duplicate product/condition lines are constrained for transfers and returns.
- Direct EXECUTE on the Auth profile trigger function `handle_new_user` is revoked for anon/authenticated.
- Supabase security advisor still reports four authenticated-callable SECURITY DEFINER RPC warnings. These are intentionally callable by signed-in staff and each function checks the caller's application role internally. Continue to review this boundary as the RPC surface grows.

## Web app
- Next.js 15 + React 19 + TypeScript scaffold.
- `/login`: Supabase email/password sign-in; redirects by role.
- `/admin`: owner/admin dashboard.
- `/gudang`: simplified warehouse dashboard, quantity and condition only.
- CI production build succeeded on commit `cfd00377b25773bd0f9f93ade1bbe71f27d80020`.
- Earlier CI attempts failed in setup-node because npm caching was configured before a lockfile existed; removing the cache option resolved the setup failure.
- CI runs triggered by subsequent database/docs commits are still pending or in progress; the successful build verifies the current app source at the cited commit.

## Known limitations before production
- The UI is an initial visual/authentication/dashboard scaffold, not yet a complete transaction application.
- Operational module links are placeholders until their transaction forms are implemented.
- Sales posting, accounting journals, weighted-average HPP, gift expense posting, damaged-stock write-off and P&L reporting are not implemented.
- Unit conversion is not yet normalized in the stock ledger; do not mix different units for the same SKU until conversion logic is added.
- No production data should be entered until end-to-end transaction forms, role-isolation tests and accounting invariants are completed.
- The initial schema migration was applied directly during provisioning; its full source SQL has not yet been exported into this repository. See `supabase/migrations/README.md`. The migration history is not fully replayable until that baseline is checked in and tested on a clean branch.

## Initial admin setup
Create the owner account in Supabase Authentication → Users. Then verify the UUID and run in SQL Editor:
```sql
select id, email from auth.users order by created_at;
update public.profiles
set role = 'admin', full_name = 'Owner', is_active = true
where user_id = 'PASTE_VERIFIED_AUTH_USER_UUID';
```
New staff accounts remain `warehouse` by default. Never allow a browser user to change their own role.
