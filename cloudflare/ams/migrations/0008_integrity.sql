-- AMS integrity hardening: lookup indexes + DB-level guards mirroring API validation.
CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance(session_id,date);
CREATE INDEX IF NOT EXISTS idx_sessions_class ON timetable_sessions(class_code,active);
CREATE INDEX IF NOT EXISTS idx_sessions_teacher ON timetable_sessions(teacher_id,active);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity,entity_id,id);
CREATE INDEX IF NOT EXISTS idx_students_class_name ON students(class_code,lower(name));
CREATE INDEX IF NOT EXISTS idx_class_sessions_session ON class_sessions(session_id,date);

CREATE TRIGGER IF NOT EXISTS trg_student_status_ins BEFORE INSERT ON students
WHEN NEW.status NOT IN ('active','inactive','graduated','left','suspended')
BEGIN SELECT RAISE(ABORT,'invalid student status'); END;
CREATE TRIGGER IF NOT EXISTS trg_student_status_upd BEFORE UPDATE OF status ON students
WHEN NEW.status NOT IN ('active','inactive','graduated','left','suspended')
BEGIN SELECT RAISE(ABORT,'invalid student status'); END;
CREATE TRIGGER IF NOT EXISTS trg_leave_dates_ins BEFORE INSERT ON teacher_leave
WHEN NEW.from_date>NEW.to_date
BEGIN SELECT RAISE(ABORT,'invalid leave dates'); END;
CREATE TRIGGER IF NOT EXISTS trg_class_guard_ins BEFORE INSERT ON classes
WHEN (NEW.capacity IS NOT NULL AND (NEW.capacity<0 OR NEW.capacity>500))
  OR (NEW.start_date<>'' AND NEW.end_date<>'' AND NEW.start_date>NEW.end_date)
BEGIN SELECT RAISE(ABORT,'invalid class'); END;
CREATE TRIGGER IF NOT EXISTS trg_class_guard_upd BEFORE UPDATE ON classes
WHEN (NEW.capacity IS NOT NULL AND (NEW.capacity<0 OR NEW.capacity>500))
  OR (NEW.start_date<>'' AND NEW.end_date<>'' AND NEW.start_date>NEW.end_date)
BEGIN SELECT RAISE(ABORT,'invalid class'); END;
CREATE TRIGGER IF NOT EXISTS trg_session_time_ins BEFORE INSERT ON timetable_sessions
WHEN NEW.start_time>=NEW.end_time
BEGIN SELECT RAISE(ABORT,'invalid session time'); END;
CREATE TRIGGER IF NOT EXISTS trg_session_time_upd BEFORE UPDATE OF start_time,end_time ON timetable_sessions
WHEN NEW.start_time>=NEW.end_time
BEGIN SELECT RAISE(ABORT,'invalid session time'); END;
