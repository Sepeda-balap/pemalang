# Technical Status — 2026-12-23

## Supabase project
- Project name: `pemalang`
- Project ref: `jicnntchudqpogrllyga`
- Region: `ap-southeast-1` (Singapore)
- Database: PostgreSQL 17
- Project status: `ACTIVE_HEALTHY`
- Project URL: `https://jicnntchudqpogrllyga.supabase.co`
- Initial migration applied: `20261223134512_initial_distributor_schema`

## Initial database domains
- User profiles and application roles.
- Locations, products, categories, units, unit conversions.
- Suppliers and employees.
- Goods receipts and receipt lines.
- Private receipt purchase/selling prices.
- Stock transfers and transfer lines.
- Store sales reports and private sales-line financials.
- Store returns and condition classification.
- Gift issues.
- Inventory movement ledger and stock-balance view.
- Private payroll, financial expenses, and store cash settlements.

## Security model
- PostgreSQL RLS enabled on exposed operational tables.
- `private` schema holds price and finance records and is not granted to browser roles.
- Warehouse role is the default for newly registered users.
- Admin role must be assigned by a trusted database administrator after the owner's account is created. Do not let a user self-assign admin.
- Never place the service-role key in `.env.local` variables prefixed with `NEXT_PUBLIC_`.

## Migration note
The first migration attempt failed because a generic RLS-enablement loop also selected a view. The migration was corrected to enable RLS only on tables, and the corrected migration applied successfully. The database reports migration `20261223134512` as applied.

## Important unfinished backend work
- Add narrowly scoped SECURITY DEFINER RPCs for receipt pricing and posting, transfer dispatch/receipt, store sales posting, returns, gifts, and inventory movements.
- Validate stock availability and prevent negative stock inside database transactions.
- Ensure warehouse can create and manage permitted operational records but cannot post financial transactions or alter posted transaction states.
- Add stock valuation (weighted average), COGS and promotion expense posting, and P&L reporting.
- Add automated RLS/security tests with one admin and two warehouse test users.
- Generate and commit the canonical migration SQL before future schema changes.
