-- Up Migration

-- Жалоба: «не получил» или «проблема с товаром» с фото и видео; решение администратора.
ALTER TABLE reports
  ADD COLUMN kind          text NOT NULL DEFAULT 'not_received' CHECK (kind IN ('not_received', 'problem')),
  ADD COLUMN order_item_id bigint REFERENCES order_items,
  ADD COLUMN refund_amount numeric(12,2) CHECK (refund_amount > 0),
  ADD COLUMN decision_note text,
  ADD COLUMN decided_by    bigint REFERENCES users,
  ADD COLUMN decided_at    timestamptz;
CREATE UNIQUE INDEX reports_one_per_order_idx ON reports (order_id) WHERE order_id IS NOT NULL;

ALTER TABLE reviews
  ADD COLUMN hidden_at timestamptz,
  ADD COLUMN hidden_by bigint REFERENCES users;

-- Фото и видео отзывов и жалоб.
CREATE TABLE attachments (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id  bigint REFERENCES reports ON DELETE CASCADE,
  review_id  bigint REFERENCES reviews ON DELETE CASCADE,
  file       text NOT NULL UNIQUE,
  kind       text NOT NULL CHECK (kind IN ('photo', 'video')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(report_id, review_id) = 1)
);
CREATE INDEX attachments_report_idx ON attachments (report_id) WHERE report_id IS NOT NULL;
CREATE INDEX attachments_review_idx ON attachments (review_id) WHERE review_id IS NOT NULL;

-- Уже доставленные заказы: деньги продавца появляются в журнале.
INSERT INTO ledger_entries (shop_id, order_id, type, amount, available_at)
SELECT shop_id, id, 'sale', subtotal + delivery_price, delivered_at + interval '3 days'
  FROM orders WHERE status = 'delivered' AND subtotal + delivery_price > 0
    ON CONFLICT DO NOTHING;

-- Down Migration
DROP TABLE attachments;
ALTER TABLE reviews DROP COLUMN hidden_at, DROP COLUMN hidden_by;
DROP INDEX reports_one_per_order_idx;
ALTER TABLE reports
  DROP COLUMN kind,
  DROP COLUMN order_item_id,
  DROP COLUMN refund_amount,
  DROP COLUMN decision_note,
  DROP COLUMN decided_by,
  DROP COLUMN decided_at;
