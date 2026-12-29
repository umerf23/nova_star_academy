ALTER TABLE academy_students ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS managed_teachers (
 name_key TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 updated_at TEXT NOT NULL
);
