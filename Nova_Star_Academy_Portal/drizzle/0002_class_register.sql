CREATE TABLE IF NOT EXISTS academy_students (
 id TEXT PRIMARY KEY,
 class_name TEXT NOT NULL CHECK(class_name IN ('Class 9','Class 10','First Year','Second Year')),
 name TEXT NOT NULL,
 roll TEXT NOT NULL,
 name_key TEXT NOT NULL,
 roll_key TEXT NOT NULL,
 access_code TEXT NOT NULL UNIQUE,
 approved INTEGER NOT NULL DEFAULT 0 CHECK(approved IN (0,1)),
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(class_name,roll_key)
);
CREATE INDEX IF NOT EXISTS academy_students_lookup ON academy_students(class_name,roll_key,name_key);
CREATE TABLE IF NOT EXISTS academy_marks (
 student_id TEXT NOT NULL REFERENCES academy_students(id) ON DELETE CASCADE,
 test_name TEXT NOT NULL,
 subject TEXT NOT NULL,
 obtained REAL NOT NULL CHECK(obtained>=0),
 total REAL NOT NULL CHECK(total>0 AND obtained<=total),
 published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0,1)),
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(student_id,test_name,subject)
);
