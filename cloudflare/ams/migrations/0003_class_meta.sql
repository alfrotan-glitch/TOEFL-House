CREATE TABLE IF NOT EXISTS class_meta(
 class_code TEXT PRIMARY KEY,
 formed INTEGER NOT NULL DEFAULT 0,
 students INTEGER,
 note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL DEFAULT 'seed',
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO class_meta(class_code,formed,students,updated_by)
SELECT class_code,MAX(formed),MAX(students),'seed' FROM timetable_sessions GROUP BY class_code;
