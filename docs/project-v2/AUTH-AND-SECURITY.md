# Authentication and Security — V2

## Current implementation boundary
The Next.js application uses Supabase Auth with cookie-based SSR sessions. The middleware validates the Auth user with `auth.getUser()`; it does not trust browser-supplied role claims. The server resolves the application profile using the server-only Supabase secret key and reads `public.profiles`.

The secret key must only exist in server runtime environment variables. Never prefix it with `NEXT_PUBLIC_`, return it from a Route Handler, or import the admin client into a Client Component.

## Account activation
A Supabase Auth user is not automatically an application user. Access requires a matching `public.profiles` row with:
- `id` equal to the Auth user UUID;
- `role` equal to `admin` or `warehouse`;
- `is_active = true`.

Until the controlled account-provisioning workflow is implemented, create the Auth user in the local Supabase Auth dashboard and add the matching profile through the local SQL editor. Do not create profile rows from client-side code or trust `user_metadata` for roles.

## Required database protections
Migration 001 deliberately grants no Data API table access. Before enabling operational pages, a follow-up migration must:
1. Grant only the required schema/table privileges to `authenticated`.
2. Add RLS policies for active profiles and approved read-only catalog/stock access.
3. Keep all price, sale, cost, audit, and financial tables in the unexposed `private` schema.
4. Route every stock or financial mutation through narrowly scoped, authenticated database functions with fixed `search_path`, explicit role checks, and atomic ledger writes.
5. Revoke function execution from `PUBLIC` and `anon`; grant only to `authenticated` or a server-only role as required.

Do not add broad direct INSERT/UPDATE/DELETE grants to transaction or ledger tables.

## Next.js behavior
- Next.js 15 uses `middleware.ts` (not `proxy.ts`) to refresh/validate cookie sessions.
- Server pages use `getUser()` for identity and the server-only profile lookup for role enforcement.
- Every protected page calls `requireRole()`; middleware alone is not the authorization boundary.
- Login errors are intentionally generic to avoid disclosing whether an email exists.

## Local verification required
Run lint, typecheck, build, and test both roles after local migration reset. Verify that a warehouse account cannot select any private financial schema or see price/omzet fields in any response. Remote Supabase must remain untouched until local verification passes and the owner explicitly approves.
