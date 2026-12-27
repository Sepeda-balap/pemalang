# Supabase migration notes

The linked project reports these 16 applied migrations. All incremental migrations after the initial baseline are committed in this folder.

1. 20261223134512_initial_distributor_schema
2. 20261223135332_secure_inventory_workflows
3. 20261223135714_fix_grants_returns_and_indexes
4. 20261223140009_lock_transaction_headers_and_lines
5. 20261223140014_deduplicate_transaction_line_policies
6. 20261223141705_secure_stock_balances_view
7. 20261223142016_enforce_consignment_transfer_locations
8. 20261223142247_financial_ledger_and_consignment_sales_posting
9. 20261223142301_admin_store_sales_line_pricing
10. 20261223142622_finance_settlements_expenses_and_payroll
11. 20261223142633_fix_financial_balances_and_supplier_journals
12. 20261223142705_grant_admin_financial_views_select
13. 20261223142857_warehouse_read_supplier_directory
14. 20261223143052_opening_stock_gifts_and_employee_advances
15. 20261223143450_split_admin_write_policies
16. 20261223144039_link_warehouse_profiles_to_employees

## Baseline recovery still required

The initial schema migration was applied directly to the linked Supabase project during initial provisioning. Its complete SQL source was not captured in the repository. Do not treat this folder as a fully replayable database history until the initial baseline SQL is exported/reconstructed and checked against the live schema.

Before production data is entered:
1. Recover and commit the complete initial schema migration.
2. Verify the complete migration chain on a clean Supabase development database.
3. Compare the clean schema with the live project.
4. Run database security advisors and role-isolation tests.
5. Keep credentials and customer data out of the repository.

## Recover the missing baseline locally

The current project has already applied the initial migration, but its source file was not committed. Recover a schema-only snapshot from the linked project before attempting a clean replay:

```bash
supabase login
supabase link --project-ref jicnntchudqpogrllyga
supabase db dump --remote --schema public,private --file supabase/schema_snapshot.sql
```

The dump command requires Docker and the database password when prompted. It exports schema, not customer/business data, and excludes Supabase-managed schemas and custom roles. Keep this snapshot as a recovery reference; do not blindly run it on the live database.

After reviewing the snapshot, create a proper baseline migration for a clean development database and reconcile it with the 15 incremental migrations. Validate using a separate development project. Do not run `supabase db reset --remote` against the live project.

Supabase CLI reference: https://supabase.com/docs/reference/cli/introduction

## Current database design

- RLS is enabled on every table in the public and private schemas.
- Financial data and movement costs are kept in the private schema and protected by admin-only policies.
- Public financial views use `security_invoker=true`.
- Multi-row workflows use database RPCs with explicit role checks and transactional rollback on failure.
- Receipt, transfer, return, sale, opening-stock, and gift movements retain a cost record for weighted-average inventory costing.
- Receipt posting creates inventory/payables journals; actual consignment sales create receivables/revenue and COGS/inventory journals.
- Supplier payments, store settlements, expenses, payroll, and employee advances post balanced journal entries.
- Warehouse profiles can be linked to employee records; an admin-only activity view reports stock movements by employee login.

## Cost ledger notes

- `private.inventory_movement_costs` stores unit cost outside the public inventory movement table.
- Goods receipt posting records purchase cost and inventory/payables journal.
- Transfers and store returns carry weighted-average cost with stock movements.
- Actual store sales calculate weighted-average COGS at the store.
- Opening stock is initialized with a cost-bearing transaction before it can be transferred or sold.
- Gift issue reduces good stock and books HPP as promotion/gift expense, not sales revenue.
