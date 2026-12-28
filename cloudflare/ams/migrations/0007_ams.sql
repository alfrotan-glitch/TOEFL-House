PRAGMA foreign_keys=OFF;
-- AMS v1: independent Academic Management System (no finance/ERP data).
-- Expand roles: admin | academic | attendance | teacher | viewer (office kept as legacy alias).
CREATE TABLE users_new(
 email TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '',
 role TEXT NOT NULL CHECK(role IN ('admin','academic','attendance','teacher','viewer','office')),
 teacher_id TEXT, active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO users_new(email,name,role,active,created_at,updated_at)
 SELECT email,name,role,active,created_at,updated_at FROM users;
DROP TABLE users; ALTER TABLE users_new RENAME TO users;
PRAGMA foreign_keys=ON;

-- Classes as first-class entity (seeded from timetable; book/capacity filled by office, never invented).
CREATE TABLE IF NOT EXISTS classes(
 code TEXT PRIMARY KEY, program TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '',
 book TEXT NOT NULL DEFAULT '', section TEXT NOT NULL DEFAULT '', room TEXT NOT NULL DEFAULT '',
 capacity INTEGER, status TEXT NOT NULL DEFAULT 'not_formed' CHECK(status IN ('formed','not_formed','closed')),
 start_date TEXT NOT NULL DEFAULT '', end_date TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL DEFAULT 'seed',
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT OR IGNORE INTO classes(code,program,level,section,room,status,start_date,end_date)
 SELECT class_code,COALESCE(MAX(program),''),COALESCE(MAX(level),''),COALESCE(MAX(section),''),
  COALESCE(MAX(room),''),CASE WHEN MAX(formed)=1 THEN 'formed' ELSE 'not_formed' END,
  COALESCE(MIN(from_date),''),COALESCE(MAX(to_date),'')
 FROM timetable_sessions GROUP BY class_code;

ALTER TABLE students ADD COLUMN student_code TEXT;
ALTER TABLE students ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_code ON students(student_code) WHERE student_code IS NOT NULL AND student_code<>'';
CREATE TABLE IF NOT EXISTS student_history(
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_id TEXT NOT NULL REFERENCES students(id),
 kind TEXT NOT NULL CHECK(kind IN ('enroll','transfer','promote','status','note')),
 from_class TEXT NOT NULL DEFAULT '', to_class TEXT NOT NULL DEFAULT '',
 detail TEXT NOT NULL DEFAULT '', actor_email TEXT NOT NULL,
 at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_student_history ON student_history(student_id,at);

ALTER TABLE teachers ADD COLUMN duties TEXT NOT NULL DEFAULT '';
ALTER TABLE teachers ADD COLUMN joined_date TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS teacher_leave(
 id INTEGER PRIMARY KEY AUTOINCREMENT, teacher_id TEXT NOT NULL, teacher_name TEXT NOT NULL DEFAULT '',
 from_date TEXT NOT NULL, to_date TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'leave',
 reason TEXT NOT NULL DEFAULT '', approved_by TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_teacher_leave ON teacher_leave(teacher_id,from_date,to_date);

-- Actual session record linked to timetable session + date.
CREATE TABLE IF NOT EXISTS class_sessions(
 date TEXT NOT NULL, session_id TEXT NOT NULL REFERENCES timetable_sessions(id),
 state TEXT NOT NULL DEFAULT 'held' CHECK(state IN ('held','cancelled','incomplete','makeup')),
 actual_teacher TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(date,session_id));
CREATE INDEX IF NOT EXISTS idx_class_sessions_date ON class_sessions(date,state);
