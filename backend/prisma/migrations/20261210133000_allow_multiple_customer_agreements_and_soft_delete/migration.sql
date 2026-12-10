BEGIN;

ALTER TABLE customer_agreements
  DROP CONSTRAINT IF EXISTS customer_agreements_customer_department_key;

ALTER TABLE customer_agreements
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz(3);

CREATE INDEX IF NOT EXISTS customer_agreements_customer_department_active_idx
  ON customer_agreements (customer_id, department_id, created_at DESC)
  WHERE deleted_at IS NULL;

DO $$
DECLARE constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'customer_agreement_invoice_receipts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%action%'
  LOOP
    EXECUTE format('ALTER TABLE customer_agreement_invoice_receipts DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE customer_agreement_invoice_receipts
  ADD CONSTRAINT customer_agreement_invoice_receipts_action_check
  CHECK (action IN ('AGREEMENT_CREATE', 'AGREEMENT_REVISE', 'AGREEMENT_DELETE', 'INVOICE_CREATE', 'INVOICE_REVISE'));

COMMIT;
