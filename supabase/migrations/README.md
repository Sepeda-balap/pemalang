# Supabase migration notes

The live Supabase project currently reports these applied migrations:
- `20261223134512_initial_distributor_schema`
- `20261223135332_secure_inventory_workflows`
- `20261223135714_fix_grants_returns_and_indexes`

The workflow migrations are stored in this folder. The initial schema migration was applied directly to the linked Supabase project during initial provisioning and its full SQL source has not yet been exported into this repository. Do not treat this folder as a fully replayable database history until that baseline SQL is added and checked against the live schema.

Before production data is entered, export/reconstruct and commit the initial baseline migration, then verify that a clean Supabase branch can apply all migrations in order. The project currently has a live schema; this README records the known source-control gap rather than pretending the history is complete.
