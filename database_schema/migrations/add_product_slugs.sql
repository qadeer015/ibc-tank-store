-- MySQL 8+ / MariaDB with REGEXP_REPLACE. Back up the database before applying.
-- Existing product URLs remain stable after this one-time backfill.
ALTER TABLE products ADD COLUMN slug VARCHAR(255) NULL;

CREATE TEMPORARY TABLE product_slug_candidates AS
SELECT id, base_slug, COUNT(*) OVER (PARTITION BY base_slug) AS occurrences
FROM (
    SELECT id, CASE
        WHEN normalized_slug REGEXP '^[0-9]+$' THEN CONCAT('product-', normalized_slug)
        ELSE normalized_slug
    END AS base_slug
    FROM (
        SELECT id, COALESCE(NULLIF(TRIM(BOTH '-' FROM LEFT(
            REGEXP_REPLACE(LOWER(CONVERT(COALESCE(name, '') USING ascii)), '[^a-z0-9]+', '-'),
            200
        )), ''), 'product') AS normalized_slug
        FROM products
    ) AS normalized
) AS slug_bases;

-- Reserve the product-id suffix so generated collision suffixes cannot clash
-- with a different product's name-derived slug.
UPDATE products AS p
JOIN product_slug_candidates AS c ON c.id = p.id
SET p.slug = CASE
    WHEN c.occurrences > 1 OR c.base_slug REGEXP '-product-id-[0-9]+$'
        THEN CONCAT(c.base_slug, '-product-id-', p.id)
    ELSE c.base_slug
END;

DROP TEMPORARY TABLE product_slug_candidates;

ALTER TABLE products MODIFY COLUMN slug VARCHAR(255) NOT NULL, ADD UNIQUE KEY products_slug_unique (slug);
