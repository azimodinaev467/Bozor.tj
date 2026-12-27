-- Up Migration
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  phone         text NOT NULL UNIQUE CHECK (phone ~ '^992[0-9]{9}$'),
  password_hash text NOT NULL,
  blocked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_roles (
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('buyer', 'seller', 'support', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE sms_codes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone       text NOT NULL CHECK (phone ~ '^992[0-9]{9}$'),
  purpose     text NOT NULL CHECK (purpose IN ('register', 'reset_password')),
  code_hash   text NOT NULL,
  txn_id      text NOT NULL UNIQUE,
  msg_id      text,
  attempts    smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_codes_phone_idx ON sms_codes (phone, purpose, created_at DESC);

CREATE TABLE addresses (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  city       text NOT NULL,
  street     text NOT NULL,
  phone      text NOT NULL CHECK (phone ~ '^992[0-9]{9}$'),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX addresses_user_idx ON addresses (user_id);
CREATE UNIQUE INDEX addresses_one_default_idx ON addresses (user_id) WHERE is_default;

CREATE TABLE categories (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  slug       text NOT NULL UNIQUE,
  image      text NOT NULL,
  sort       integer NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO categories (name, slug, image, sort) VALUES
  ('Продукты', 'produkty', '/bazar/cat-produkty.webp', 1),
  ('Одежда', 'odezhda', '/bazar/cat-odezhda.webp', 2),
  ('Техника', 'tehnika', '/bazar/cat-tehnika.webp', 3),
  ('Спорт', 'sport', '/bazar/cat-sport.webp', 4),
  ('Еда', 'eda', '/bazar/cat-eda.webp', 5),
  ('Услуги', 'uslugi', '/bazar/cat-uslugi.webp', 6),
  ('Для дома', 'dom', '/bazar/cat-dom.webp', 7),
  ('Развлечения', 'razvlecheniya', '/bazar/cat-razvlecheniya.webp', 8),
  ('Цветы', 'cvety', '/bazar/cat-cvety.webp', 9);

CREATE TABLE banners (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title      text NOT NULL,
  image      text NOT NULL,
  link       text,
  sort       integer NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE seller_applications (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  shop_name       text NOT NULL,
  category_id     bigint NOT NULL REFERENCES categories,
  city            text NOT NULL,
  address         text NOT NULL,
  phone           text NOT NULL CHECK (phone ~ '^992[0-9]{9}$'),
  description     text NOT NULL,
  logo            text,
  delivery        jsonb NOT NULL,
  rules_accepted_at timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason   text,
  reviewed_by     bigint REFERENCES users,
  reviewed_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'rejected' OR reject_reason IS NOT NULL)
);
CREATE UNIQUE INDEX seller_applications_one_pending_idx ON seller_applications (user_id) WHERE status = 'pending';
CREATE INDEX seller_applications_status_idx ON seller_applications (status, created_at);

CREATE TABLE shops (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id    bigint NOT NULL UNIQUE REFERENCES users,
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  category_id bigint NOT NULL REFERENCES categories,
  city        text NOT NULL,
  address     text NOT NULL,
  phone       text NOT NULL CHECK (phone ~ '^992[0-9]{9}$'),
  description text NOT NULL,
  logo        text,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE delivery_options (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id    bigint NOT NULL REFERENCES shops ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('delivery', 'pickup')),
  price      numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  areas      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, type)
);

CREATE TABLE subscription_plans (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  price       numeric(12,2) NOT NULL CHECK (price >= 0),
  period_days integer NOT NULL CHECK (period_days > 0),
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id    bigint NOT NULL REFERENCES shops,
  plan_id    bigint NOT NULL REFERENCES subscription_plans,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'cancelled')),
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR (starts_at IS NOT NULL AND ends_at > starts_at))
);
CREATE INDEX subscriptions_shop_idx ON subscriptions (shop_id, ends_at DESC) WHERE status = 'active';

CREATE TABLE products (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id     bigint NOT NULL REFERENCES shops,
  category_id bigint NOT NULL REFERENCES categories,
  title       text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description text NOT NULL,
  price       numeric(12,2) NOT NULL CHECK (price > 0),
  old_price   numeric(12,2) CHECK (old_price > price),
  stock       integer CHECK (stock >= 0), -- NULL: услуга без остатка
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'deleted')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON products (category_id, created_at DESC) WHERE status = 'active';
CREATE INDEX products_shop_idx ON products (shop_id, created_at DESC);
CREATE INDEX products_price_idx ON products (price) WHERE status = 'active';
CREATE INDEX products_title_trgm_idx ON products USING gin (title gin_trgm_ops);

CREATE TABLE product_images (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  object_key text NOT NULL,
  thumb_key  text NOT NULL,
  sort       smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_images_product_idx ON product_images (product_id, sort);

CREATE TABLE favorites (
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE cart_items (
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  qty        integer NOT NULL CHECK (qty BETWEEN 1 AND 999),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

-- Один платёж покупателя; делится на заказы по продавцам.
CREATE TABLE checkouts (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           bigint NOT NULL REFERENCES users,
  total             numeric(12,2) NOT NULL CHECK (total > 0),
  idempotency_key   uuid NOT NULL,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'refund_required', 'refunded')),
  expires_at        timestamptz NOT NULL, -- конец резерва товара
  stock_released_at timestamptz,          -- защита от двойного возврата остатка
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX checkouts_expiry_idx ON checkouts (expires_at) WHERE status = 'pending' AND stock_released_at IS NULL;

CREATE TABLE orders (
  id                    bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
  checkout_id           bigint NOT NULL REFERENCES checkouts,
  shop_id               bigint NOT NULL REFERENCES shops,
  buyer_id              bigint NOT NULL REFERENCES users,
  status                text NOT NULL DEFAULT 'awaiting_payment'
                        CHECK (status IN ('awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
  subtotal              numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  delivery_price        numeric(12,2) NOT NULL DEFAULT 0 CHECK (delivery_price >= 0),
  commission            numeric(12,2) NOT NULL DEFAULT 0 CHECK (commission >= 0),
  delivery_type         text NOT NULL CHECK (delivery_type IN ('delivery', 'pickup')),
  delivery_address      jsonb,
  -- Код получения: покупатель видит его, продавец вводит при доставке. Хранится зашифрованным.
  receipt_code_encrypted text,
  receipt_code_attempts  smallint NOT NULL DEFAULT 0 CHECK (receipt_code_attempts BETWEEN 0 AND 5),
  delivered_at          timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'delivered') <= (delivered_at IS NOT NULL))
);
CREATE INDEX orders_buyer_idx ON orders (buyer_id, created_at DESC);
CREATE INDEX orders_shop_idx ON orders (shop_id, created_at DESC);
CREATE INDEX orders_checkout_idx ON orders (checkout_id);

CREATE TABLE order_items (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products,
  title      text NOT NULL,
  price      numeric(12,2) NOT NULL CHECK (price > 0),
  qty        integer NOT NULL CHECK (qty > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_idx ON order_items (order_id);
CREATE INDEX order_items_product_idx ON order_items (product_id);

CREATE TABLE order_status_history (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders ON DELETE CASCADE,
  status     text NOT NULL,
  changed_by bigint REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order_idx ON order_status_history (order_id, created_at);

CREATE TABLE reviews (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_item_id bigint NOT NULL UNIQUE REFERENCES order_items,
  product_id    bigint NOT NULL REFERENCES products,
  user_id       bigint NOT NULL REFERENCES users,
  rating        smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body          text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_idx ON reviews (product_id, created_at DESC);

CREATE TABLE payments (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checkout_id     bigint REFERENCES checkouts,
  subscription_id bigint REFERENCES subscriptions,
  provider        text NOT NULL,
  provider_ref    text,
  amount          numeric(12,2) NOT NULL CHECK (amount > 0),
  status          text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'succeeded', 'failed', 'refunded')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(checkout_id, subscription_id) = 1),
  UNIQUE (provider, provider_ref)
);
CREATE INDEX payments_checkout_idx ON payments (checkout_id);
CREATE INDEX payments_subscription_idx ON payments (subscription_id);
CREATE INDEX payments_status_idx ON payments (status, created_at);

CREATE TABLE payment_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider    text NOT NULL,
  event_id    text NOT NULL,
  payment_id  bigint REFERENCES payments,
  payload     jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);

CREATE TABLE refunds (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payment_id bigint NOT NULL REFERENCES payments,
  order_id   bigint REFERENCES orders,
  amount     numeric(12,2) NOT NULL CHECK (amount > 0),
  reason     text NOT NULL,
  status     text NOT NULL DEFAULT 'required' CHECK (status IN ('required', 'processing', 'done', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refunds_payment_idx ON refunds (payment_id);

CREATE TABLE payouts (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id      bigint NOT NULL REFERENCES shops,
  amount       numeric(12,2) NOT NULL CHECK (amount > 0),
  details      text NOT NULL,
  status       text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'paid', 'rejected')),
  processed_by bigint REFERENCES users,
  processed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payouts_shop_idx ON payouts (shop_id, created_at DESC);

CREATE TABLE ledger_entries (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id      bigint NOT NULL REFERENCES shops,
  order_id     bigint REFERENCES orders,
  payout_id    bigint REFERENCES payouts,
  type         text NOT NULL CHECK (type IN ('sale', 'commission', 'refund', 'payout')),
  amount       numeric(12,2) NOT NULL CHECK (amount <> 0), -- со знаком
  available_at timestamptz,                                -- NULL: ещё не доставлено
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_shop_idx ON ledger_entries (shop_id, available_at);
CREATE UNIQUE INDEX ledger_once_per_order_idx ON ledger_entries (order_id, type) WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX ledger_once_per_payout_idx ON ledger_entries (payout_id) WHERE payout_id IS NOT NULL;

CREATE TABLE conversations (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       text NOT NULL CHECK (type IN ('shop', 'support')),
  shop_id    bigint REFERENCES shops,
  status     text CHECK (status IN ('new', 'in_progress', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'shop') = (shop_id IS NOT NULL)),
  CHECK ((type = 'support') = (status IS NOT NULL))
);
CREATE INDEX conversations_support_idx ON conversations (status, updated_at DESC) WHERE type = 'support';

CREATE TABLE participants (
  conversation_id bigint NOT NULL REFERENCES conversations ON DELETE CASCADE,
  user_id         bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  last_read_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX participants_user_idx ON participants (user_id);

CREATE TABLE messages (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id bigint NOT NULL REFERENCES conversations ON DELETE CASCADE,
  sender_id       bigint NOT NULL REFERENCES users,
  body            text NOT NULL DEFAULT '' CHECK (length(body) <= 4000),
  image_key       text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (body <> '' OR image_key IS NOT NULL)
);
CREATE INDEX messages_conversation_idx ON messages (conversation_id, id DESC);

CREATE TABLE notifications (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  type       text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}',
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE reports (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id   bigint NOT NULL REFERENCES users,
  product_id  bigint REFERENCES products,
  order_id    bigint REFERENCES orders,
  shop_id     bigint REFERENCES shops,
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(product_id, order_id, shop_id) = 1)
);
CREATE INDEX reports_status_idx ON reports (status, created_at);
CREATE INDEX reports_open_order_idx ON reports (order_id) WHERE status = 'open';

CREATE TABLE settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_by bigint REFERENCES users,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id   bigint REFERENCES users,
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  text,
  details    jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Down Migration
DROP TABLE
  audit_log, settings, reports, notifications, messages, participants, conversations,
  ledger_entries, payouts, refunds, payment_events, payments, reviews, order_status_history,
  order_items, orders, checkouts, cart_items, favorites, product_images, products,
  subscriptions, subscription_plans, delivery_options, shops, seller_applications,
  banners, categories, addresses, sms_codes, user_roles, users;
