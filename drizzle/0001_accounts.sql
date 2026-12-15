CREATE TABLE accounts (uid TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (digest TEXT PRIMARY KEY, uid TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires);
--> statement-breakpoint
CREATE TABLE auth_limits (bucket TEXT PRIMARY KEY, starts INTEGER NOT NULL, hits INTEGER NOT NULL);
