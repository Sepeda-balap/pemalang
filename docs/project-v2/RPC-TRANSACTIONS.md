# Database RPC — Migration 003

Migration 003 implements the first atomic business workflows:
- Warehouse receipt entry without price fields.
- Admin-only receipt pricing and posting.
- Stock transfer draft, dispatch to transit, and receive at destination.

All entry points validate the active profile. Warehouse date restrictions use Asia/Jakarta. Browser table writes remain revoked.

Not yet implemented: sales, returns, opening stock, adjustments, reversals, UI integration, and operational end-to-end tests. Apply to local Supabase only after review; never run against remote without explicit approval.
