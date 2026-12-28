PRAGMA foreign_keys=ON;

-- Idempotency receipts are scoped by actor and operation. The legacy sync_ops
-- table is retained for old backups, but new writes use this table so one
-- client cannot replay another user's operation or hide a payload conflict.
CREATE TABLE IF NOT EXISTS sync_operation_receipts(
 actor_email TEXT NOT NULL,
 operation TEXT NOT NULL,
 client_op_id TEXT NOT NULL,
 payload_hash TEXT NOT NULL,
 result_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(actor_email, operation, client_op_id)
);
CREATE INDEX IF NOT EXISTS idx_sync_receipts_actor ON sync_operation_receipts(actor_email, client_op_id);

-- Backfill legacy receipts. Live v5 stored sync_ops.client_op_id as
-- actor_email || char(10) || clientOpId; extract the suffix. Pending claims
-- are not backfilled.
INSERT OR IGNORE INTO sync_operation_receipts(actor_email,operation,client_op_id,payload_hash,result_json,created_at)
 SELECT actor_email,'legacy',
   CASE WHEN instr(client_op_id,char(10))>0 THEN substr(client_op_id,instr(client_op_id,char(10))+1) ELSE client_op_id END,
   'legacy',result_json,created_at
 FROM sync_ops WHERE result_json<>'{"ok":false,"pending":true}';

CREATE INDEX IF NOT EXISTS idx_attendance_session_date ON attendance(session_id,date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_session ON student_attendance(session_id,date,student_id);
CREATE INDEX IF NOT EXISTS idx_classes_status ON classes(status,code);
CREATE INDEX IF NOT EXISTS idx_timetable_teacher ON timetable_sessions(active,teacher_id,teacher,day,start_time);
