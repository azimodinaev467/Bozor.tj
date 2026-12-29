-- Up Migration

-- Кто загрузил вложение и сколько оно занимает: для лимита на пользователя.
ALTER TABLE attachments
  ADD COLUMN uploaded_by bigint REFERENCES users ON DELETE SET NULL,
  ADD COLUMN size bigint NOT NULL DEFAULT 0;
CREATE INDEX attachments_uploader_idx ON attachments (uploaded_by, created_at) WHERE uploaded_by IS NOT NULL;

-- Down Migration

DROP INDEX attachments_uploader_idx;
ALTER TABLE attachments DROP COLUMN uploaded_by, DROP COLUMN size;
