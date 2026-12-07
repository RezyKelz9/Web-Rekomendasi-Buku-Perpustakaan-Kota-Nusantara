-- Posisi rak 3 segmen (C-02-12) -> 4 segmen (C-02-03-04).
-- Slot lama 1-16 dipetakan ke tinggi 1-4 dan baris 1-4.
UPDATE books
SET shelf_position =
  split_part(shelf_position, '-', 1) || '-' ||
  split_part(shelf_position, '-', 2) || '-' ||
  LPAD((((split_part(shelf_position, '-', 3)::int - 1) / 4) + 1)::text, 2, '0') || '-' ||
  LPAD((((split_part(shelf_position, '-', 3)::int - 1) % 4) + 1)::text, 2, '0')
WHERE shelf_position ~ '^[A-Z]-[0-9]{2}-[0-9]{2}$';

ALTER TABLE books DROP CONSTRAINT IF EXISTS books_shelf_position_format;
ALTER TABLE books ADD CONSTRAINT books_shelf_position_format CHECK (
  shelf_position IS NULL OR shelf_position ~ '^[A-Z]-(0[1-8])-(0[1-4])-(0[1-4])$'
);
