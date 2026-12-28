BEGIN;
ALTER TABLE public.inventory_movements DROP CONSTRAINT inventory_movements_movement_type_check;
ALTER TABLE public.inventory_movements ADD CONSTRAINT inventory_movements_movement_type_check
CHECK (movement_type = ANY (ARRAY['receipt','opening_balance','transfer_out','transfer_in','sale','return_out','return_in','adjustment_in','adjustment_out','writeoff','reversal','return_edit_reversal']::text[]));
ALTER TABLE private.inventory_cost_movements DROP CONSTRAINT inventory_cost_movements_movement_type_check;
ALTER TABLE private.inventory_cost_movements ADD CONSTRAINT inventory_cost_movements_movement_type_check
CHECK (movement_type = ANY (ARRAY['receipt','sale_cogs','condition_reclassification','writeoff','opening_balance','reversal','adjustment','return_edit_reversal']::text[]));
COMMIT;