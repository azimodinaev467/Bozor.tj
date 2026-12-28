-- Up Migration

-- QR и код получения выводятся из секрета сервера и этого случайного значения: в базе их нет.
ALTER TABLE orders
  DROP COLUMN receipt_code_encrypted,
  ADD COLUMN delivery_nonce   uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN confirm_deadline timestamptz,
  ADD COLUMN deliver_deadline timestamptz,
  ADD COLUMN arrived_at       timestamptz,
  ADD COLUMN cancel_reason    text;
CREATE INDEX orders_confirm_deadline_idx ON orders (confirm_deadline) WHERE status = 'paid';
CREATE INDEX orders_deliver_deadline_idx ON orders (deliver_deadline) WHERE status = 'processing';
CREATE INDEX refunds_required_idx ON refunds (created_at) WHERE status = 'required';

CREATE TABLE push_subscriptions (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions (user_id);

-- Уведомление пишется вместе с событием, а отправляется отдельно: при сбое оно не теряется.
ALTER TABLE notifications ADD COLUMN dispatched_at timestamptz;
UPDATE notifications SET dispatched_at = now();
CREATE INDEX notifications_pending_idx ON notifications (id) WHERE dispatched_at IS NULL;

-- Down Migration
DROP INDEX notifications_pending_idx;
ALTER TABLE notifications DROP COLUMN dispatched_at;
DROP TABLE push_subscriptions;
DROP INDEX refunds_required_idx;
DROP INDEX orders_deliver_deadline_idx;
DROP INDEX orders_confirm_deadline_idx;
ALTER TABLE orders
  DROP COLUMN delivery_nonce,
  DROP COLUMN confirm_deadline,
  DROP COLUMN deliver_deadline,
  DROP COLUMN arrived_at,
  DROP COLUMN cancel_reason,
  ADD COLUMN receipt_code_encrypted text;
