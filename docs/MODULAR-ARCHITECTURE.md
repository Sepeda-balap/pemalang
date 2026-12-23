# Modular Architecture

## Chosen approach

Use a **modular monolith**: one Next.js application, one Supabase PostgreSQL database, and feature modules with explicit boundaries. This is the best fit for the current team size and transaction volume. It avoids microservice deployment and monitoring overhead while preserving the option to extract a high-volume module behind an API later.

## Current feature layout

```text
app/
  admin/                 Admin dashboard and dynamic feature routes
  gudang/                Warehouse dashboard and role-specific routes
  api/admin/             Server-only Auth Admin operations
components/              Shared UI primitives
modules/
  inventory/
    OperationsModule.tsx Goods receipt, stock, transfer, returns, product/location operations
    OpeningStockWorkspace.tsx
    GiftIssueWorkspace.tsx
  finance/
    FinanceWorkspace.tsx
  payroll/
    PayrollWorkspace.tsx
lib/supabase/            Browser and server Supabase clients
types/database.ts        Generated database schema snapshot
supabase/migrations/     Versioned SQL changes
docs/                    Requirements, technical status, go-live and architecture
```

## Application boundaries

- **Presentation:** role-specific routes and reusable UI components.
- **Feature modules:** inventory, consignment, finance, payroll, identity and access.
- **Transactional domain logic:** PostgreSQL RPCs for multi-row stock and financial operations. These functions validate roles and execute atomically.
- **Infrastructure:** Supabase Auth, PostgreSQL, RLS, private schema, and server-only Auth Admin API.
- `types/database.ts` is a generated schema reference; client generic wiring is deferred until the Supabase type shape is normalized across public/private schemas.

The current feature components still call Supabase through the browser client for reads and simple form operations. Multi-row operations that must stay consistent are delegated to database RPCs. A dedicated per-module service layer can be extracted as the codebase grows; it is not necessary to introduce microservices now.

## Business modules

1. **Identity & access:** login, profiles, role enforcement, warehouse account administration, employee-account linking.
2. **Catalog:** products, categories, units, suppliers, employees, locations.
3. **Inventory:** goods receipts, balances by location and condition, transfers, returns, opening stock, gifts.
4. **Consignment sales:** store stock, actual store sales reports, receivables, revenue and COGS recognition.
5. **Finance:** receipt-level purchase/selling prices, supplier payments, store settlements, expenses, journals, P&L and cash flow.
6. **Payroll:** monthly payroll, manually entered incentives/deductions, employee advances and payment.
7. **Reporting:** employee activity, stock movements and financial reports.

## Non-negotiable invariants

- Transfer to a consignment store is not revenue or a sale.
- Revenue and COGS are recognized only from posted actual store sales.
- Warehouse users may see product, quantity, location and condition only.
- Purchase price, selling price, cost, margin, payroll and financial reports are admin-only at the database boundary.
- Goods receipts stay pending until an admin supplies prices and posts them.
- Stock is separated into good, reject and damaged conditions.
- Posted stock movements are not edited in place; correction/reversal workflows are still to be implemented.
- Credentials and Supabase secret keys are never stored in application tables or source control.

## Extension rules

- Keep feature UI and data access inside the owning module folder.
- Avoid cross-module direct writes; use a domain RPC for multi-row transactions.
- Treat database migrations as the schema contract. Recover the original baseline migration before relying on clean-room replay.
- Add tests for both the allowed action and forbidden role before shipping a module.
- Keep shared components generic; do not put accounting or stock rules in presentation components.
- Extract a module into a separate service only when scaling, team ownership, or independent deployment justifies it.
