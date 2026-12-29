BEGIN;

ALTER TABLE email_tokens
ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE subscription_plans
ALTER COLUMN trial_period_days SET DEFAULT 0;

CREATE TABLE IF NOT EXISTS document_storage_cleanup (
  id TEXT PRIMARY KEY,
  carrier_id TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','PROCESSING','FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL,
  lease_until TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_document_cleanup_due
ON document_storage_cleanup(status, next_attempt_at);

CREATE INDEX IF NOT EXISTS idx_document_cleanup_carrier
ON document_storage_cleanup(carrier_id);

COMMIT;