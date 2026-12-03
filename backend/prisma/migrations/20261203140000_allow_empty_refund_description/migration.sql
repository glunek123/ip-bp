DO $$
DECLARE
  con record;
BEGIN
  FOR con IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.case_refund_inventory_items'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%description%'
      AND pg_get_constraintdef(oid) ILIKE '%btrim%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.case_refund_inventory_items DROP CONSTRAINT %I',
      con.conname
    );
  END LOOP;
END $$;

ALTER TABLE public.case_refund_inventory_items
  ALTER COLUMN "description" SET DEFAULT '';
