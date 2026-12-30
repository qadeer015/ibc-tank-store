-- Replace category copy and FAQs that may contain unsupported certification,
-- guarantee, capacity, or compliance claims with inventory-safe wording.

UPDATE categories
SET
  description = '<p>Explore available IBC tank options for water storage. Contact us to confirm current condition, capacity, specification, price, and availability.</p>',
  meta_description = 'View available IBC tanks for water storage, with current condition, price, stock, and delivery information.'
WHERE slug = 'water-ibc-tanks';

UPDATE categories
SET
  description = '<p>Explore IBC tank options for liquid storage applications. Confirm chemical compatibility, previous use, construction material, and cleaning requirements before purchase.</p>',
  meta_description = 'Review IBC tank options for liquid storage and confirm compatibility, condition, specifications, price, and availability.'
WHERE slug = 'chemical-ibc-tanks';

UPDATE categories
SET
  description = '<p>Explore IBC tank options that may suit fertilizer storage or handling. Confirm tank material and suitability for the specific fertilizer or solution before use.</p>',
  meta_description = 'View IBC tank options for agricultural fertilizer applications and confirm specifications, price, and stock.'
WHERE slug = 'fertilizer-ibc-tanks';

UPDATE categories
SET
  description = '<p>Explore available IBC tank options for edible or potable liquids. Confirm the tank condition and required food-contact documentation for the intended use.</p>',
  meta_description = 'View available IBC tank options for food and potable-liquid applications and confirm condition and suitability.'
WHERE slug = 'food-grade-ibc-tanks';

UPDATE categories
SET
  description = '<p>View available used and refurbished IBC tanks, including the listed condition and price. Inspect the recorded condition and available product photographs before purchase.</p>',
  meta_description = 'View used and refurbished IBC tanks with condition, stock, price, specifications, and product photographs.'
WHERE slug = 'used-ibc-tanks';

UPDATE categories
SET
  description = '<p>Explore IBC tank options listed for diesel or fuel storage. Confirm material compatibility and any applicable storage or transport requirements before use.</p>',
  meta_description = 'View listed IBC tank options for diesel and fuel storage, with current condition, price, and availability.'
WHERE slug = 'diesel-storage-tanks';

DELETE FROM category_faqs
WHERE category_id IN (
  SELECT id FROM categories
  WHERE slug IN (
    'water-ibc-tanks',
    'chemical-ibc-tanks',
    'fertilizer-ibc-tanks',
    'food-grade-ibc-tanks',
    'used-ibc-tanks',
    'diesel-storage-tanks'
  )
);

INSERT INTO category_faqs (category_id, question, answer, display_order)
SELECT id, 'Which capacities are currently available?',
       '<p>Available capacities are shown in the product listings on this page. Contact us to confirm current stock and an exact specification.</p>', 1
FROM categories
WHERE slug IN ('water-ibc-tanks','chemical-ibc-tanks','fertilizer-ibc-tanks','food-grade-ibc-tanks','used-ibc-tanks','diesel-storage-tanks');

INSERT INTO category_faqs (category_id, question, answer, display_order)
SELECT id, 'What condition are the listed tanks?',
       '<p>The condition for each product is shown in the inventory card. Review the product photos and details and ask us about the exact item before ordering.</p>', 2
FROM categories
WHERE slug IN ('water-ibc-tanks','chemical-ibc-tanks','fertilizer-ibc-tanks','food-grade-ibc-tanks','used-ibc-tanks','diesel-storage-tanks');

INSERT INTO category_faqs (category_id, question, answer, display_order)
SELECT id, 'How can I confirm the current price and availability?',
       '<p>The listed price and stock status are based on the current inventory record. Contact us before payment to verify availability and receive a delivery quote.</p>', 3
FROM categories
WHERE slug IN ('water-ibc-tanks','chemical-ibc-tanks','fertilizer-ibc-tanks','food-grade-ibc-tanks','used-ibc-tanks','diesel-storage-tanks');

INSERT INTO category_faqs (category_id, question, answer, display_order)
SELECT id, 'Can you arrange delivery?',
       '<p>Delivery options depend on the product, quantity, stock location, and destination. Contact IBC Tank Store with the required quantity and city for an exact arrangement.</p>', 4
FROM categories
WHERE slug IN ('water-ibc-tanks','chemical-ibc-tanks','fertilizer-ibc-tanks','food-grade-ibc-tanks','used-ibc-tanks','diesel-storage-tanks');
