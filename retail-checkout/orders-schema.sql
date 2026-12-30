-- Private sandbox order ledger. No shipping addresses or customer email stored.
CREATE TABLE IF NOT EXISTS retail_orders (
  session_id TEXT PRIMARY KEY,
  order_reference TEXT NOT NULL UNIQUE,
  payment_intent TEXT,
  order_json TEXT NOT NULL,
  recorded_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS retail_email_delivery (
  session_id TEXT NOT NULL REFERENCES retail_orders(session_id),
  kind TEXT NOT NULL CHECK (kind IN ('customer','staff')),
  first_attempt_at INTEGER NOT NULL,
  provider_id TEXT,
  accepted_at INTEGER,
  PRIMARY KEY (session_id, kind)
);
