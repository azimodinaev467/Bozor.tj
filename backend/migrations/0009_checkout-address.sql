-- Up Migration

-- С какого адреса оформлен заказ: чтобы нельзя было держать чужой товар многими аккаунтами сразу.
ALTER TABLE checkouts ADD COLUMN ip text;
CREATE INDEX checkouts_ip_idx ON checkouts (ip, created_at);

-- Down Migration

DROP INDEX checkouts_ip_idx;
ALTER TABLE checkouts DROP COLUMN ip;
