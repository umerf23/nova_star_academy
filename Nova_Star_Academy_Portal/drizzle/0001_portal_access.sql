CREATE TABLE IF NOT EXISTS academy_settings (setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS portal_sessions (token_hash TEXT PRIMARY KEY, role TEXT NOT NULL, actor TEXT NOT NULL, student_key TEXT, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS portal_sessions_expiry ON portal_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS student_access (student_key TEXT PRIMARY KEY, student_name TEXT NOT NULL, roll TEXT NOT NULL, access_code TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_attempts (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL);
