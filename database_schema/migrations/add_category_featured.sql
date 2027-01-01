ALTER TABLE categories
    ADD COLUMN is_featured TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active;

UPDATE categories SET is_featured = 1
WHERE slug IN ('water-ibc-tanks', 'chemical-ibc-tanks', 'food-grade-ibc-tanks', 'used-ibc-tanks');
