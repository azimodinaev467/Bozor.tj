-- Up Migration

-- Отзыв на товар своего магазина не принимается никаким путём.
CREATE FUNCTION reviews_not_own_shop() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.id = NEW.product_id AND s.owner_id = NEW.user_id) THEN
    RAISE EXCEPTION 'review of own shop' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER reviews_not_own_shop BEFORE INSERT OR UPDATE ON reviews FOR EACH ROW EXECUTE FUNCTION reviews_not_own_shop();

-- Down Migration

DROP TRIGGER reviews_not_own_shop ON reviews;
DROP FUNCTION reviews_not_own_shop();
