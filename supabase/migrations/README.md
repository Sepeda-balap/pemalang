# Supabase migration notes

The live Supabase project currently reports these applied migrations:

- 20261223134512_initial_distributor_schema
- 20261223135332_secure_inventory_workflows
- 20261223135714_fix_grants_returns_and_indexes
- 20261223140009_lock_transaction_headers_and_lines
- 20261223140014_deduplicate_transaction_line_policies
- 20261223141705_secure_stock_balances_view
- 20261223142016_enforce_consignment_transfer_locations

The two most recent migration files are committed here with their exact live version numbers.

## Baseline recovery still required

The initial schema migration was applied directly to the linked Supabase project during initial provisioning. Its complete SQL source was not captured in the repository. Do not treat this folder as a fully replayable database history until the initial baseline SQL has been exported/reconstructed and checked against the live schema.

Before production data is entered:
1. Recover and commit the complete initial schema migration.
2. Verify the complete migration chain on a clean Supabase development branch/database.
3. Compare the clean schema with the live project.
4. Run database security advisors and role-isolation tests.
5. Keep credentials and customer data out of the repository.
