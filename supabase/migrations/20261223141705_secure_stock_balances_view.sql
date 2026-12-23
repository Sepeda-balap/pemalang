-- Run the stock balance aggregation with the caller's privileges.
-- This preserves the underlying inventory_movements RLS boundary.
alter view public.stock_balances set (security_invoker = true);
grant select on public.stock_balances to authenticated;
comment on view public.stock_balances is
  'Inventory balance aggregation; runs with caller privileges and underlying RLS policies.';
