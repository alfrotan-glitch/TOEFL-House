PRAGMA foreign_keys=ON;
-- Teacher profiles seeded ONLY from timetable names/ids. Personal fields stay
-- blank until the office enters real data; nothing is invented.
CREATE TABLE IF NOT EXISTS teachers(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 phone TEXT NOT NULL DEFAULT '',
 email TEXT NOT NULL DEFAULT '',
 qualification TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1,
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL DEFAULT 'seed',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO teachers(id,name)
SELECT teacher_id,teacher FROM timetable_sessions
WHERE teacher_id IS NOT NULL AND teacher_id<>'' GROUP BY teacher_id,teacher;
INSERT OR IGNORE INTO teachers(id,name)
SELECT 'name:'||teacher,teacher FROM timetable_sessions
WHERE teacher_id IS NULL OR teacher_id='' GROUP BY teacher;
