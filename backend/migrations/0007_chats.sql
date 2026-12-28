-- Up Migration

-- user_id — покупатель (чат с магазином) или автор обращения в поддержку.
ALTER TABLE conversations
  ADD COLUMN user_id       bigint NOT NULL REFERENCES users,
  ADD COLUMN order_id      bigint REFERENCES orders,
  ADD COLUMN topic         text CHECK (topic IN ('order', 'payment', 'refund', 'delivery', 'other')),
  -- Прочитанное поддержкой: отвечать может любой администратор, отметка одна на всех.
  ADD COLUMN staff_read_id bigint NOT NULL DEFAULT 0,
  ADD CONSTRAINT conversations_support_topic_check CHECK ((type = 'support') = (topic IS NOT NULL)),
  ADD CONSTRAINT conversations_order_check CHECK (type <> 'shop' OR order_id IS NOT NULL);
-- Один чат с магазином на заказ.
CREATE UNIQUE INDEX conversations_order_idx ON conversations (order_id) WHERE type = 'shop';
CREATE INDEX conversations_user_idx ON conversations (user_id, updated_at DESC, id DESC);
CREATE INDEX conversations_shop_idx ON conversations (shop_id, updated_at DESC, id DESC) WHERE type = 'shop';

ALTER TABLE participants ADD COLUMN last_read_id bigint NOT NULL DEFAULT 0;

-- Файлы сообщения лежат во вложениях, поэтому сообщение может быть и без текста.
ALTER TABLE messages DROP CONSTRAINT messages_check;
ALTER TABLE messages
  DROP COLUMN image_key,
  -- Повторная отправка после обрыва связи не создаёт второе сообщение.
  ADD COLUMN client_key uuid;
CREATE UNIQUE INDEX messages_client_key_idx ON messages (sender_id, client_key);

ALTER TABLE attachments ADD COLUMN message_id bigint REFERENCES messages ON DELETE CASCADE;
ALTER TABLE attachments DROP CONSTRAINT attachments_check;
ALTER TABLE attachments ADD CONSTRAINT attachments_check CHECK (num_nonnulls(report_id, review_id, message_id) = 1);
CREATE INDEX attachments_message_idx ON attachments (message_id) WHERE message_id IS NOT NULL;

-- Down Migration
DELETE FROM attachments WHERE message_id IS NOT NULL;
DELETE FROM conversations;
DROP INDEX attachments_message_idx;
ALTER TABLE attachments DROP CONSTRAINT attachments_check;
ALTER TABLE attachments DROP COLUMN message_id;
ALTER TABLE attachments ADD CONSTRAINT attachments_check CHECK (num_nonnulls(report_id, review_id) = 1);
DROP INDEX messages_client_key_idx;
ALTER TABLE messages DROP COLUMN client_key, ADD COLUMN image_key text;
ALTER TABLE messages ADD CONSTRAINT messages_check CHECK (body <> '' OR image_key IS NOT NULL);
ALTER TABLE participants DROP COLUMN last_read_id;
DROP INDEX conversations_shop_idx;
DROP INDEX conversations_user_idx;
DROP INDEX conversations_order_idx;
ALTER TABLE conversations
  DROP CONSTRAINT conversations_support_topic_check,
  DROP CONSTRAINT conversations_order_check,
  DROP COLUMN user_id,
  DROP COLUMN order_id,
  DROP COLUMN topic,
  DROP COLUMN staff_read_id;
