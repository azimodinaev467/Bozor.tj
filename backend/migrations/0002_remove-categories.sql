-- Up Migration
-- Категории убираются только пустыми: товары, магазины и заявки сами не удаляются.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM categories c
    WHERE c.slug IN ('uslugi', 'razvlecheniya', 'cvety')
      AND (EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)
        OR EXISTS (SELECT 1 FROM shops s WHERE s.category_id = c.id)
        OR EXISTS (SELECT 1 FROM seller_applications a WHERE a.category_id = c.id))
  ) THEN
    RAISE EXCEPTION 'В удаляемых категориях есть товары, магазины или заявки. Перенесите их в другую категорию.';
  END IF;
END $$;
DELETE FROM categories WHERE slug IN ('uslugi', 'razvlecheniya', 'cvety');

-- Down Migration
INSERT INTO categories (name, slug, image, sort) VALUES
  ('Услуги', 'uslugi', '/bazar/cat-uslugi.webp', 6),
  ('Развлечения', 'razvlecheniya', '/bazar/cat-razvlecheniya.webp', 8),
  ('Цветы', 'cvety', '/bazar/cat-cvety.webp', 9);
