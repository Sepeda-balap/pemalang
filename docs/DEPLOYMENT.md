# Production deployment — Teh Sepeda Balap

## Recommended host

Use Vercel for the Next.js application. The repository is `Sepeda-balap/pemalang`, branch `main`. Vercel can build the app directly from GitHub and redeploy on every push.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables:

| Variable | Value | Scope |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://jicnntchudqpogrllyga.supabase.co` | Production |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key from project API settings | Production |
| `SUPABASE_SECRET_KEY` | Supabase secret key from project API settings | Production, server only |

Never prefix `SUPABASE_SECRET_KEY` with `NEXT_PUBLIC_`. Do not put it in source code, browser code, public GitHub files, or screenshots.

For Preview deployments, use a separate development Supabase project if possible. Do not point untrusted preview branches at production data.

## Vercel setup

1. Connect the Vercel account to GitHub.
2. Import `Sepeda-balap/pemalang`.
3. Select branch `main` and framework preset `Next.js`.
4. Add the environment variables above.
5. Deploy and wait for the production build to pass.
6. Add the chosen production domain in Vercel.
7. In Supabase → Authentication → URL Configuration, set the Site URL to the production URL and add the production callback/redirect URL. Keep `http://localhost:3000/**` for local development.
8. Redeploy after changing environment variables or Auth URL settings.

## First operational setup

1. Sign in using the existing admin account.
2. Change the temporary admin password to a unique password of at least 12 characters.
3. Enable leaked-password protection in Supabase Auth password security settings.
4. Add employee records in `/admin/karyawan`.
5. Create the warehouse accounts in `/admin/pengguna`, linking each account to its employee record.
6. Add suppliers in `/admin/keuangan`.
7. Add products and consignment-store locations.
8. Enter opening stock with the correct cost basis in `/admin/stok-awal`.
9. Verify the stock balances, transfer workflow, store sales posting, settlement, expense, and payroll workflows before entering live transactions.

## Backup and recovery

- Keep a daily database backup outside the public GitHub repository.
- Store backups encrypted in private storage with restricted access.
- Test a restore into a separate development project before relying on the backup.
- Do not store customer data, exports, or database backups in this public repository.
- The initial baseline migration source is not yet fully recovered. The current linked database is provisioned, but a clean-room database cannot yet be rebuilt from the repository alone. Recover and verify that baseline before disaster-recovery sign-off.

## Current blocker

The code and Supabase schema are connected, but no production hosting account/domain has been connected in this workspace. Once Vercel is connected and the required environment variables are configured, the deployment can be completed and verified.
