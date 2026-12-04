-- The Hero Shift accounts database. Run once:  npx wrangler d1 execute ths-accounts --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS users    (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '', family_id TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS codes    (email TEXT PRIMARY KEY, hash TEXT, exp INTEGER, tries INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY, name TEXT, code TEXT UNIQUE, tz TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS invites  (family_id TEXT, email TEXT, created INTEGER, PRIMARY KEY (family_id, email));
CREATE TABLE IF NOT EXISTS kids     (id TEXT PRIMARY KEY, family_id TEXT, nickname TEXT, avatar TEXT, pin TEXT, fails INTEGER DEFAULT 0, lock_until INTEGER DEFAULT 0, settings TEXT, last_ping INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS usage    (kid_id TEXT, day TEXT, minutes INTEGER DEFAULT 0, PRIMARY KEY (kid_id, day));
CREATE TABLE IF NOT EXISTS asks     (id TEXT PRIMARY KEY, kid_id TEXT, family_id TEXT, what TEXT, detail TEXT DEFAULT '', created INTEGER, status TEXT);
CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, n INTEGER, reset INTEGER);
CREATE INDEX IF NOT EXISTS users_family ON users(family_id);
CREATE INDEX IF NOT EXISTS kids_family ON kids(family_id);
