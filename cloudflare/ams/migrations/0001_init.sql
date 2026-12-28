PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(
 email TEXT PRIMARY KEY,
 name TEXT NOT NULL DEFAULT '',
 role TEXT NOT NULL CHECK(role IN ('admin','office','viewer')),
 active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS timetable_sessions(
 id TEXT PRIMARY KEY, lesson_id TEXT, day TEXT NOT NULL, slot TEXT NOT NULL,
 teacher TEXT NOT NULL, teacher_id TEXT, class_code TEXT NOT NULL, section TEXT,
 program TEXT, level TEXT, skill TEXT, room TEXT, start_time TEXT NOT NULL, end_time TEXT NOT NULL,
 mode TEXT, formed INTEGER NOT NULL DEFAULT 0, students INTEGER,
 from_date TEXT NOT NULL, to_date TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_day_slot ON timetable_sessions(day,slot,from_date,to_date);
CREATE TABLE IF NOT EXISTS attendance(
 date TEXT NOT NULL, session_id TEXT NOT NULL REFERENCES timetable_sessions(id),
 status TEXT CHECK(status IN ('present','late','absent','leave','')),
 actual_start TEXT NOT NULL DEFAULT '', actual_end TEXT NOT NULL DEFAULT '',
 substitute TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(date,session_id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
CREATE TABLE IF NOT EXISTS audit_log(
 id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 actor_email TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL,
 before_json TEXT, after_json TEXT, client_op_id TEXT, ip TEXT, user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at DESC);
CREATE TABLE IF NOT EXISTS sync_ops(
 client_op_id TEXT PRIMARY KEY, actor_email TEXT NOT NULL, result_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS backups(
 id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 created_by TEXT NOT NULL, kind TEXT NOT NULL, rows_count INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT ''
);
