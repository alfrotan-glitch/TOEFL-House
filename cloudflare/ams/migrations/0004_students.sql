PRAGMA foreign_keys=ON;
-- Student roster per class. Soft-deactivate (active=0) preserves history.
CREATE TABLE IF NOT EXISTS students(
 id TEXT PRIMARY KEY,
 class_code TEXT NOT NULL,
 name TEXT NOT NULL,
 father_name TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 joined_date TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1,
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL DEFAULT 'seed',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_code,active,name);
-- One tick per student per class session per date.
CREATE TABLE IF NOT EXISTS student_attendance(
 date TEXT NOT NULL,
 session_id TEXT NOT NULL REFERENCES timetable_sessions(id),
 student_id TEXT NOT NULL REFERENCES students(id),
 status TEXT CHECK(status IN ('present','late','absent','leave','')),
 note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(date,session_id,student_id)
);
CREATE INDEX IF NOT EXISTS idx_student_attendance_date ON student_attendance(date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_student ON student_attendance(student_id,date);
