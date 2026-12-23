# Supabase security review — 2026-12-23

## Verified controls

- Every table in `public` and `private` has RLS enabled.
- Private financial tables (receipt prices, sale prices, payroll, journals, expenses, settlements, supplier payments, employee advances and inventory costs) use admin-only policies.
- Public financial views use `security_invoker=true`, so they inherit the caller's table permissions and RLS.
- `private.current_app_role()` resolves the active user's role from `public.profiles` using `auth.uid()`; inactive profiles return no role.
- `private.is_admin()` delegates to `private.current_app_role() = 'admin'`.
- Warehouse inventory RPCs check for an active `admin` or `warehouse` profile.
- Admin financial RPCs check `private.is_admin()`.
- Anonymous execution is revoked from the privileged RPCs; authenticated execution is required by the browser UI and guarded inside each function.
- Admin Auth Admin API calls run only in a server route using `SUPABASE_SECRET_KEY`; the secret is not a browser variable.
- The earlier multiple-permissive-SELECT-policy warnings on master tables were addressed by splitting read and write policies.

## Current Supabase advisor warnings

1. **Leaked Password Protection Disabled** — warning. Enable this in Supabase Authentication password security settings before go-live.
2. **Authenticated users can execute SECURITY DEFINER functions** — 15 RPCs. This is intentional for the application because the browser needs to invoke atomic database workflows. Each function must retain its explicit active-role check. Do not add a new SECURITY DEFINER RPC without an authorization check and a role-isolation test.

The advisor's security, performance and health checks completed. No other warning-level issue was returned in the latest warning-severity scan. Informational unindexed-foreign-key findings should be reviewed as transaction volume grows.

## Dependency audit

- GitHub Actions ran `npm audit` on 2026-12-23 and reported **0 vulnerabilities** after pinning Next.js 15.5.31 and overriding PostCSS to 8.5.35.
- Recharts 2.15.4 and ESLint 9.39.5 still emit deprecation notices; they are not reported as vulnerabilities by the current audit. Plan the Recharts v3 and ESLint maintenance upgrades separately.

## Required pre-production tests

- Log in with the real admin and two distinct warehouse accounts.
- Verify warehouse cannot select any private financial table or financial view.
- Verify warehouse can receive goods, dispatch/receive transfers and record returns only within allowed locations.
- Verify warehouse cannot call admin pricing, sale posting, gift, opening-stock, expense, settlement, supplier payment or payroll RPCs.
- Verify admin can execute all intended workflows.
- Verify deactivating a warehouse profile blocks its privileged RPCs even if an old access token has not expired.
- Enable leaked-password protection and replace the temporary admin password.
