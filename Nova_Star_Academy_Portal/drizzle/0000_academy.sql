CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, name TEXT NOT NULL, class_name TEXT NOT NULL, roll TEXT NOT NULL, exam TEXT NOT NULL, access_code TEXT NOT NULL, marks TEXT NOT NULL, remarks TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS results_lookup ON results(name, access_code, published);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS teachers (email TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS notices (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Announcement', created_at TEXT NOT NULL);
