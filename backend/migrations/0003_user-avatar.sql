-- Up Migration
ALTER TABLE users ADD COLUMN avatar text;

-- Down Migration
ALTER TABLE users DROP COLUMN avatar;
