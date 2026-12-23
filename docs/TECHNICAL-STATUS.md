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
2. `secure_inventory_workflows`
3. `fix_grants_returns_and_indexes`

## Database domains
- Profiles and roles; locations; products, categories, units and unit conversions.
- Suppliers and employees.
- Goods receipts and lines; private per-receipt purchase/selling prices.
- Consignment stock transfers and lines.
- Store sales reports and private sales financials.
- Store returns with good/reject/damaged condition classification.
- Gift issues; inventory movement ledger; stock balance view.
- Private payroll, expenses and store settlements.

## Security
- RLS is enabled on all operational and private financial tables.
- Private prices and finance tables are not granted direct browser access.
- Warehouse role is default for new Auth accounts.
- Admin-only receipt pricing and posting is performed by `admin_price_and_post_receipt`.
- Warehouse/admin dispatch and receiving is performed by `dispatch_stock_transfer` and `receive_stock_transfer`.
- Warehouse/admin store returns are posted by `post_store_return`.
- SECURITY DEFINER RPCs validate the caller's application role internally. The trigger function `handle_new_user` has direct EXECUTE revoked.
- Master data writes and profile role changes are restricted by RLS policies to admin.

## Known limitations before production
- The UI is an initial visual and authentication scaffold, not yet a complete transaction application.
- Sales posting, accounting journals, weighted-average HPP, gift expense posting, damaged-stock write-off and P&L reporting are not implemented.
- Unit conversion is not yet normalized in stock ledger; do not mix different units for the same SKU until conversion logic is added.
- Store return status default was corrected to `draft` so warehouse users can submit and post through the role-checked RPC.
- Supabase linter reports expected warnings for role-checked SECURITY DEFINER RPCs callable by authenticated users and multiple permissive policies; no user-facing financial columns are present in operational product/stock views.
- Full SQL migration source files still need to be checked into `supabase/migrations` for replayability; the live project has applied migrations successfully.

## Initial admin setup
Create the owner account in Supabase Authentication → Users. Then verify the UUID and run in SQL Editor:
```sql
select id, email from auth.users order by created_at;
update public.profiles
set role = 'admin', full_name = 'Owner', is_active = true
where user_id = 'PASTE_VERIFIED_AUTH_USER_UUID';
```
New staff accounts remain `warehouse` by default. Never allow a browser user to change their own role.
