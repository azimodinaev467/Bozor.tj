-- Up Migration

-- Второй код из приложения-аутентификатора. Секрет зашифрован, запасные коды хранятся хэшами.
CREATE TABLE user_totp (
  user_id      bigint PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  secret       text NOT NULL,
  last_step    bigint NOT NULL DEFAULT 0, -- один и тот же код второй раз не принимается
  backup_codes text[] NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Down Migration

DROP TABLE user_totp;
