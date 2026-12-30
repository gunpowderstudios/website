-- Sandbox only. Seed from the private configured snapshot; never use this database for live stock.
CREATE TABLE IF NOT EXISTS retail_inventory (
  sku TEXT PRIMARY KEY,
  available INTEGER NOT NULL CHECK(available >= 0 AND typeof(available) = 'integer')
);
CREATE TABLE IF NOT EXISTS retail_reservations (
  reference TEXT PRIMARY KEY,
  items_json TEXT NOT NULL CHECK(json_valid(items_json)),
  session_id TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','paid','released')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
-- A single SQLite statement reserves the whole basket or none of it, including concurrent requests.
CREATE TRIGGER IF NOT EXISTS retail_reserve_guard
BEFORE INSERT ON retail_reservations
BEGIN
  SELECT RAISE(ABORT,'Insufficient inventory')
  WHERE EXISTS (
    SELECT 1 FROM json_each(NEW.items_json) AS i
    LEFT JOIN retail_inventory s ON s.sku=json_extract(i.value,'$[0]')
    WHERE json_extract(i.value,'$[0]') NOT IN ('book-paper','book-hard')
      AND (s.sku IS NULL OR s.available < json_extract(i.value,'$[1]'))
  );
END;
CREATE TRIGGER IF NOT EXISTS retail_reserve_inventory
AFTER INSERT ON retail_reservations
BEGIN
  UPDATE retail_inventory SET available=available-COALESCE((
    SELECT json_extract(i.value,'$[1]') FROM json_each(NEW.items_json) AS i
    WHERE json_extract(i.value,'$[0]')=retail_inventory.sku
  ),0)
  WHERE sku IN (SELECT json_extract(value,'$[0]') FROM json_each(NEW.items_json)
    WHERE json_extract(value,'$[0]') NOT IN ('book-paper','book-hard'));
END;
CREATE TRIGGER IF NOT EXISTS retail_reservation_transition
BEFORE UPDATE OF state ON retail_reservations
WHEN OLD.state != NEW.state AND OLD.state != 'reserved'
BEGIN
  SELECT RAISE(ABORT,'Invalid reservation transition');
END;
CREATE TRIGGER IF NOT EXISTS retail_release_inventory
AFTER UPDATE OF state ON retail_reservations
WHEN OLD.state='reserved' AND NEW.state='released'
BEGIN
  UPDATE retail_inventory SET available=available+COALESCE((
    SELECT json_extract(i.value,'$[1]') FROM json_each(NEW.items_json) AS i
    WHERE json_extract(i.value,'$[0]')=retail_inventory.sku
  ),0)
  WHERE sku IN (SELECT json_extract(value,'$[0]') FROM json_each(NEW.items_json)
    WHERE json_extract(value,'$[0]') NOT IN ('book-paper','book-hard'));
END;
