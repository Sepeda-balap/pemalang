# Teh Sepeda Balap — Distributor Management

Aplikasi operasional untuk **PT Beverly International, Pekalongan**.

## Brand and product context
- Nama dagang: Teh Sepeda Balap
- Perusahaan: PT Beverly International
- Lokasi: Pekalongan, Indonesia

## Tech stack
- Next.js 15 + React 19 + TypeScript
- Supabase PostgreSQL + Supabase Auth + RLS
- UI direction: modern retail/storefront-inspired dashboard, deep botanical green, warm ivory, product-first cards.

## Local development
1. Install Node.js 20.9+.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Run `npm install`.
5. Run `npm run dev`.

## Routes
- `/login`: branded sign-in.
- `/`: owner/admin dashboard concept.
- `/gudang`: simplified warehouse workspace concept.

## Security requirements
Warehouse accounts must never access purchase price, selling price, cost of goods, inventory valuation, payroll, margins, or profit/loss. Enforce this at the database/API layer; hiding UI elements is insufficient. Financial records are stored in the private PostgreSQL schema. Never expose Supabase service-role credentials to the browser.

## Business rules
- Store relationship is consignment. Transfer to a store is not revenue; revenue is recognized only when store sales are reported.
- Warehouse users record quantities and item conditions.
- Admin controls all prices and financial data.
- Gift items use the same product master, reduce inventory, and are recorded as promotional expense, not revenue.
- Inventory is tracked per location and condition (good/reject/damaged).

## Implementation status
- Requirements baseline: `docs/REQUIREMENTS.md`.
- Initial Supabase schema is applied to the project documented in the handoff notes.
- Login and dashboards are initial UI scaffolds; operational forms, auth guards, transaction posting RPCs, and end-to-end tests remain to be implemented.
