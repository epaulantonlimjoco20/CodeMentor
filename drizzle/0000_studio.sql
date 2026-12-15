CREATE TABLE learners(uid TEXT PRIMARY KEY, alias TEXT NOT NULL, visible INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE attempts(uid TEXT, task INTEGER, wins INTEGER, tries INTEGER, PRIMARY KEY(uid,task));
--> statement-breakpoint
CREATE TABLE spaces(code TEXT PRIMARY KEY, owner TEXT, kind TEXT, title TEXT, body TEXT, rev INTEGER DEFAULT 0, task INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE members(code TEXT, uid TEXT, PRIMARY KEY(code,uid));
