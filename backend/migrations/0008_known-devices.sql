-- Up Migration

-- Устройства, с которых человек уже входил: чужие неудачные попытки их не закрывают.
CREATE TABLE user_devices (
  user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  last_used_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, token_hash)
);
CREATE INDEX user_devices_token_idx ON user_devices (token_hash);

-- Код из SMS действует только в том браузере, где его запросили: чужие попытки его не расходуют.
ALTER TABLE sms_codes ADD COLUMN requester text;

-- Down Migration

ALTER TABLE sms_codes DROP COLUMN requester;
DROP TABLE user_devices;
