# Modular Architecture

## Chosen approach

Use a **modular monolith**: one Next.js application, one Supabase PostgreSQL database, and clearly separated business modules. This is the best fit for the current team size and operational scope. It avoids microservice deployment and monitoring overhead while preserving module boundaries so a future high-volume module can be extracted behind an API.

## Application layers

- **Presentation** — role-specific routes and reusable UI components.
- **Application services** — use cases such as receive goods, price a receipt, dispatch a transfer, post a return, and close payroll.
- **Domain** — inventory, consignment, finance, payroll, and access rules.
- **Infrastructure** — Supabase Auth, PostgreSQL, RLS, RPCs, and external integrations.

## Business modules

1. Identity & access: login, profiles, role enforcement, warehouse account administration.
2. Catalog: products, categories, units, unit conversions, suppliers, employees, locations.
3. Inventory: goods receipts, balances by location and condition, transfers, returns, gifts, adjustments.
4. Consignment sales: store stock, store sales reports, sales revenue and cost recognition.
5. Finance: receipt-level purchase/selling prices, settlements, expenses, receivables/payables, journals, P&L and cashflow.
6. Payroll: monthly payroll and manually entered incentives/deductions.
7. Reporting & audit: operational reports, financial reports, and traceable user activity.

## Non-negotiable invariants

- Transfer to a consignment store is not revenue or a sale.
- Revenue and COGS are recognized only from posted actual store sales.
- Warehouse users may see product, quantity, location, and condition only.
- Price, cost, margin, payroll, and financial reporting are admin-only at the database boundary.
- Goods receipts stay pending until an admin supplies prices and posts them.
- Stock is separated into good, reject, and damaged conditions.
- Posted stock movements are immutable; corrections use reversing/adjustment transactions.
- Credentials and Supabase secret keys are never stored in application tables or source control.

## Extension rules

- Keep each module's UI, validation, use cases, and data access in its own folder.
- Avoid cross-module direct writes; use a domain service or database RPC for multi-row transactions.
- Use database migrations as the versioned schema contract.
- Add tests for both the allowed action and the forbidden role before shipping a module.
- Keep shared components generic; do not put business rules in presentation components.
- Extract a module into a separate service only when scaling, team ownership, or independent deployment justifies it.
