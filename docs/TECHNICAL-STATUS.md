# Technical Status — 2026-12-23

## Supabase project
- Name: \`pemalang\`
- Ref: \`jicnntchudqpogrllyga\`
- Region: \`ap-southeast-1\` (Singapore)
- PostgreSQL: 17
- Status: \`ACTIVE_HEALTHY\`
- URL: \`https://jicnntchudqpogrllyga.supabase.co\`

## Business identity
- Teh Sepeda Balap is the distribution business represented by this application.
- It cooperates with PT Beverly International Pekalongan as a producer/supplier partner.
- The distribution business and this application are not owned by PT Beverly International.
- Public landing page and dashboard labels have been updated to avoid implying corporate ownership.

## Applied migrations
1. \`20261223134512_initial_distributor_schema\`
2. \`20261223135332_secure_inventory_workflows\`
3. \`20261223135714_fix_grants_returns_and_indexes\`
4. \`20261223140009_lock_transaction_headers_and_lines\`
5. \`20261223140014_deduplicate_transaction_line_policies\`

## Database and security
- RLS enabled on 24 tables across public/private schemas.
- Financial prices and payroll data are in private schema; browser authenticated role has no direct SELECT on receipt prices.
- New Auth users default to role \`warehouse\`.
- \`private.current_app_role()\` checks active profile state; deactivated users lose application-level RLS access.
- Transaction state changes use role-checked RPCs.
- Four authenticated-callable SECURITY DEFINER workflow RPCs remain flagged by Supabase Advisor intentionally; each validates application role internally.
- Initial migration SQL source is still missing from repository; see \`supabase/migrations/README.md\`.

## Web app
- Next.js 15 + React 19 + TypeScript.
- \`/\`: public landing page for Teh Sepeda Balap distribution business.
- \`/login\`: email/password login and role-based redirect.
- \`/admin\`: owner/admin dashboard.
- \`/admin/pengguna\`: admin-only warehouse account management UI.
- \`/gudang\`: quantity-only warehouse dashboard.
- Branding describes PT Beverly International as a cooperation partner, not the owner of the distribution business.

## Warehouse account management
- Added \`lib/supabase/server.ts\` cookie-aware server client.
- Added \`app/api/admin/warehouse-users/route.ts\`.
- Added \`app/admin/pengguna/page.tsx\`.
- Admin-only server API verifies current user with \`auth.getUser()\`, then checks active \`profiles.role = admin\`.
- API uses Supabase Auth Admin methods only on the server to create warehouse accounts, update email/password, and ban/unban users.
- New accounts are fixed to \`warehouse\`; API rejects changes to non-warehouse target profiles and rejects self-targeting.
- \`SUPABASE_SECRET_KEY\` must be configured in hosting environment. It must never use a \`NEXT_PUBLIC_\` prefix and must never be committed.
- The initial admin email requested is \`bagren2024@gmail.com\`. No Auth users existed at the time of implementation. Owner must create this Auth user through Supabase Dashboard and run \`supabase/setup/first-admin.sql\` to promote the profile to admin.
- UI/API code is committed but not yet production-verified. CI must pass, and create/update/deactivate/reactivate flows must be tested using real admin and warehouse accounts.

## Known limitations
- Dashboard and login exist, but most operational links remain placeholders.
- Sales posting, accounting journals, weighted-average HPP, gift expense posting, damaged-stock write-off and P&L reporting are not implemented.
- Unit conversion is not yet normalized in stock ledger.
- No production transactions should be entered until end-to-end transaction forms, role-isolation tests and accounting invariants are completed.
