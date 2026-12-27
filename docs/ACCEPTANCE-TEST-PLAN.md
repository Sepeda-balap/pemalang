# Manual acceptance test plan

Run this plan through the deployed application using clearly identified trial records and designated trial accounts. The user has chosen to skip a separate local trial. Do not mix trial records with real business transactions or use real operational stock during testing. After the complete trial is signed off, perform a controlled cleanup of trial data only after explicit confirmation of the exact reset scope. Never drop/recreate the schema or remove the admin access account as part of routine trial cleanup.

## Admin setup

- [ ] Create an employee for each warehouse operator.
- [ ] Create/activate two warehouse accounts and link each account to the correct employee.
- [ ] Create one supplier, one consignment store, one product and verify its base unit.
- [ ] Confirm the admin can see purchase price, selling price, cost, journals, payroll and finance reports.

## Inventory and consignment

1. [ ] Record opening stock for a product/location/condition with quantity and unit cost.
2. [ ] Verify a second opening-stock entry for the same product/location/condition is rejected.
3. [ ] Warehouse records a goods receipt with supplier, product, quantity and condition.
4. [ ] Confirm receipt status is pending pricing and the warehouse cannot read prices.
5. [ ] Admin enters purchase and selling prices and posts the receipt.
6. [ ] Verify inventory increases, purchase payable is linked to the supplier, and cost ledger is created.
7. [ ] Create a transfer from central warehouse to a consignment store.
8. [ ] Dispatch and receive the transfer separately; verify both stock balances and cost continuity.
9. [ ] Confirm transfer does not create sales revenue or receivables.
10. [ ] Admin enters actual store sales and posts the report.
11. [ ] Verify store stock decreases, receivable/revenue increase and weighted-average COGS is posted.
12. [ ] Record a store return in good, reject and damaged conditions; verify the correct stock buckets.
13. [ ] Record a gift issue; verify good stock decreases and cost is booked to promotion/gift expense, not revenue.

## Finance and payroll

- [ ] Record a store settlement to cash and verify store receivable decreases.
- [ ] Attempt a settlement larger than the receivable and verify rejection.
- [ ] Record a supplier payment and verify supplier payable decreases.
- [ ] Attempt a supplier payment larger than payable and verify rejection.
- [ ] Record a cash expense and a bank expense; verify the correct cash/bank account and P&L.
- [ ] Record an employee advance; verify employee receivable and cash/bank decrease.
- [ ] Create payroll draft with base pay, allowance, incentive, deduction and advance.
- [ ] Verify draft does not affect the ledger.
- [ ] Post payroll and verify salary expense and payroll payable.
- [ ] Pay payroll by cash and bank in separate test records; verify payable and cash/bank movement.
- [ ] Confirm payroll cannot be posted twice or paid twice.
- [ ] Reconcile P&L and cash flow against the journal lines for the test period.

## Role isolation

Use two different authenticated sessions.

- [ ] Warehouse can read products, locations, supplier directory and stock quantities.
- [ ] Warehouse cannot read private receipt prices, sale prices, inventory costs, payroll, expenses, settlements, supplier payments, employee advances or journal lines.
- [ ] Warehouse cannot execute admin pricing, sales posting, opening-stock, gift, settlement, expense, supplier-payment or payroll RPCs.
- [ ] Warehouse can perform only the permitted receipt/transfer/return steps.
- [ ] Admin can read all admin-only reports and execute the intended admin workflows.
- [ ] Deactivated warehouse profile cannot continue using privileged RPCs.

## Employee activity

- [ ] Link each warehouse account to a unique employee.
- [ ] Record stock movements from each account.
- [ ] Confirm the admin employee activity view attributes movement counts and last activity to the correct employee.
- [ ] Confirm unlinked users appear as unlinked and do not get attributed to another employee.

## Recovery

- [ ] Export a database backup.
- [ ] Restore it into a separate Supabase development project.
- [ ] Compare schema, policies, functions and representative balances.
- [ ] Confirm the original baseline migration and all incremental migrations can recreate the project before signing off recovery.


## Trial completion and cleanup

- [ ] Complete all application workflows and role-isolation checks above.
- [ ] Reconcile test stock balances, sales, returns, receivables/payables and financial reports against the test scenarios.
- [ ] Export any test evidence needed for the final review.
- [ ] Obtain explicit user confirmation that the trial is finished and confirmation of what must be retained (Admin account, warehouse accounts, master data, or none).
- [ ] Prepare a reviewed cleanup script scoped to trial records; do not execute a broad DELETE/TRUNCATE or schema reset.
- [ ] Execute cleanup only after approval, then verify operational tables and ledgers contain no trial transactions and required access/configuration remains.
- [ ] Re-enter/confirm the production master data and opening stock only after cleanup and readiness approval.
