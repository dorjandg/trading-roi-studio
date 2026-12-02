CREATE TABLE IF NOT EXISTS mock_sync_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO mock_sync_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS mock_sync_receipts (
  id INTEGER PRIMARY KEY,
  request_key TEXT NOT NULL UNIQUE,
  fingerprint TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('sync','reset')),
  revision INTEGER NOT NULL UNIQUE,
  changes TEXT NOT NULL CHECK (json_valid(changes)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS mock_sync_apply
AFTER INSERT ON mock_sync_receipts
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1
    FROM json_each(NEW.changes) AS change
    LEFT JOIN mock_inventory AS stock ON stock.barcode = change.value ->> '$.barcode'
    WHERE change.value ->> '$.status' IN ('update', 'unchanged')
      AND (stock.barcode IS NULL OR stock.quantity <> change.value ->> '$.before'
        OR stock.color <> change.value ->> '$.color'
        OR stock.size <> change.value ->> '$.size')
  ) THEN RAISE(ABORT, 'stale mock inventory') END;

  UPDATE mock_inventory
  SET quantity = change.value ->> '$.after'
  FROM json_each(NEW.changes) AS change
  WHERE mock_inventory.barcode = change.value ->> '$.barcode'
    AND change.value ->> '$.status' = 'update';

  UPDATE mock_sync_state SET revision = NEW.revision WHERE id = 1;
END;

CREATE TRIGGER IF NOT EXISTS mock_sync_bound_diagnostics
AFTER INSERT ON sync_log
BEGIN
  DELETE FROM sync_log WHERE id < NEW.id - 199;
END;
