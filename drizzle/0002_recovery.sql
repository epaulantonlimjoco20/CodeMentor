ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE actions (digest TEXT PRIMARY KEY, uid TEXT NOT NULL, purpose TEXT NOT NULL, expires INTEGER NOT NULL, UNIQUE(uid,purpose));
