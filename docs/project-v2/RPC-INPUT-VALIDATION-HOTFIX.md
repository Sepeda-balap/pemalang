# RPC Input Validation Hotfix

Migration: `20261227141000_v2_rpc_input_validation.sql`

## Reason

PostgreSQL uses three-valued boolean logic. A condition such as
`jsonb_typeof(value) <> 'array'` does not reject SQL NULL because the result
is NULL. The original receipt and transfer RPCs could therefore accept a NULL
or empty item payload and create a header without lines.

The original pricing RPC also checked array length but did not prove that each
receipt item had exactly one matching price entry. A duplicate ID combined
with a missing ID could pass the length check.

## Change

- Keeps the original implementations as non-callable internal functions.
- Recreates the public RPC names as SECURITY DEFINER validation wrappers.
- Rejects NULL, non-array, and empty item payloads for receipts and transfers.
- Requires pricing entries to be objects with all required fields.
- Requires a strict one-to-one mapping between receipt item IDs and pricing
  entries; duplicates and unknown IDs are rejected.
- Grants authenticated users execute only on the public wrappers.

## Validation status

This migration is committed but has not yet been applied to the local database.
After applying it, test NULL/empty arrays, duplicate/missing/unknown pricing IDs,
and then exercise successful receipt and transfer flows. Do not apply remotely
until local tests pass and explicit approval is given.
