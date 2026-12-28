-- Owner confirmed 2026-12-28: Starter Intensive TH-140510-040 has started, 08:10-10:10.
UPDATE timetable_sessions SET formed=1, updated_at=CURRENT_TIMESTAMP WHERE class_code='TH-140510-040';
INSERT INTO class_meta(class_code,formed,students,updated_by) VALUES('TH-140510-040',1,NULL,'owner-2026-12-28')
ON CONFLICT(class_code) DO UPDATE SET formed=1, updated_by='owner-2026-12-28', updated_at=CURRENT_TIMESTAMP;
