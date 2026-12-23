# Production deployment record — 23 December 2026

## Published site

- Production URL: https://pemalang-distributor.vercel.app
- Vercel project: `pemalang-distributor`
- Vercel project ID: `prj_Lz0hsXigv9NgoJaf34yNUCz6HkI0`
- Production deployment: `dpl_2SPYGqET9aYTibNh4xMDo1TJWGfg`
- Deployment state: `READY`
- Framework: Next.js 15.5.31
- Runtime: Node.js 22.x
- Serverless function region: Singapore (`sin1`)
- Source snapshot: GitHub `main`, commit `794f69a83778e517f1dbc51a45a6333c40a0f116`
- Build: completed successfully; Next.js generated all application routes and serverless functions.
- Dependency audit: `npm audit` reported 0 vulnerabilities.

## Smoke tests

- `GET /` returned HTTP 200 and rendered the Indonesian Teh Sepeda Balap landing page.
- `GET /login` returned HTTP 200 and rendered the login form.
- `GET /admin` returned HTTP 200 and rendered the admin workspace shell.
- Unauthenticated `GET /api/admin/warehouse-users` returned HTTP 401 with `Sesi login tidak valid.`; no admin user data was exposed.

## Deployment method and automation limitation

The Vercel GitHub Login Connection for `Sepeda-balap/pemalang` was not configured in the Vercel account. Vercel therefore rejected automatic Git repository linking. The initial production release was uploaded from the verified GitHub source snapshot using the Vercel deployment API.

For automatic deploys on each push, connect GitHub to Vercel:
1. Open Vercel Dashboard → Settings → Integrations / Git.
2. Add or authorize the GitHub Login Connection for the account that owns `Sepeda-balap/pemalang`.
3. Open project `pemalang-distributor` → Settings → Git and connect `Sepeda-balap/pemalang`, production branch `main`.
4. Trigger a new production deployment and verify the resulting deployment before relying on automatic releases.

## Remaining go-live requirements

1. Add `SUPABASE_SECRET_KEY` to Vercel Project → Settings → Environment Variables for Production, Preview and Development. Obtain the server-side secret from Supabase Dashboard → Project Settings → API Keys. Use the secret/service-role key, never the publishable/anon key. Do not put it in GitHub or any `NEXT_PUBLIC_*` variable. Redeploy after adding it. This key is required by `/api/admin/warehouse-users` to create, update, deactivate and reset warehouse accounts through Supabase Auth Admin API.
2. Change the temporary admin password immediately. It was shared in a chat and should be treated as exposed. Use a unique password of at least 12 characters.
3. Enable Supabase leaked-password protection in Authentication password security settings.
4. Complete the two-warehouse-account login and role-isolation tests in `docs/ACCEPTANCE-TEST-PLAN.md`.
5. Validate real operational transactions using test records before entering live stock and financial balances.
6. Recover and commit the missing baseline schema migration; current incremental migration history alone is not sufficient to provision a clean database from scratch. See `supabase/migrations/README.md`.

## Operational status

The website is publicly published and its landing page, login page, admin route and unauthenticated API guard have passed smoke checks. It is **not yet signed off as fully operational** until the server-side Supabase secret is configured, the admin password is rotated, and real admin/warehouse acceptance tests pass.
