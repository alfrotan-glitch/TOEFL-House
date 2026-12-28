import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/[[path]].js';

function makeEnv(){
  const db=new DatabaseSync(':memory:');
  for(const f of fs.readdirSync(new URL('../migrations/',import.meta.url)).sort())
    db.exec(fs.readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
  const DB={prepare(sql){let args=[];const stmt=db.prepare(sql);return{
    bind(...a){args=a;return this},
    async first(){return stmt.get(...args)||null},
    async all(){return {results:stmt.all(...args)}},
    async run(){const r=stmt.run(...args);return {success:true,meta:r}}
  }}};
  return {DB,BOOTSTRAP_ADMIN_EMAIL:'owner@example.com',ALLOW_DEV_AUTH:'1',_db:db};
}
const req=(path,method='GET',body,email='owner@example.com')=>new Request('http://localhost/api'+path,{
  method,headers:{'content-type':'application/json','cf-access-authenticated-user-email':email},
  body:body?JSON.stringify(body):undefined});
const call=(env,request,path)=>onRequest({request,env,params:{path:path.split('/').filter(Boolean)}});

test('bootstrap admin, sync idempotency, audit, roles, class meta',async()=>{
  const env=makeEnv();
  let r=await call(env,req('/me'),'/me');assert.equal(r.status,200);
  assert.equal((await r.json()).user.role,'admin');
  const session=env._db.prepare("SELECT id,class_code FROM timetable_sessions WHERE formed=1 AND day='Mon' LIMIT 1").get();
  const op={clientOpId:'op-1',date:'2026-12-28',sessionId:session.id,status:'late',actualStart:'06:50',actualEnd:'',substitute:'',note:'traffic',baseVersion:0};
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).ok,true);
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');const dup=await r.json();assert.equal(dup.results[0].duplicate,true);
  assert.equal(env._db.prepare('SELECT count(*) n FROM attendance').get().n,1);
  assert.equal(env._db.prepare("SELECT count(*) n FROM audit_log WHERE action='attendance.create'").get().n,1);
  r=await call(env,req('/users','POST',{email:'viewer@example.com',name:'Viewer',role:'viewer'}),'/users');assert.equal(r.status,200);
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'op-2'}]},'viewer@example.com'),'/sync');assert.equal(r.status,403);
  r=await call(env,req('/classes','PUT',{classCode:session.class_code,formed:true,students:18}),'/classes');assert.equal(r.status,200);
  assert.equal(env._db.prepare('SELECT students FROM class_meta WHERE class_code=?').get(session.class_code).students,18);
  r=await call(env,req('/timetable'),'/timetable');assert.equal((await r.json()).sessions.length,366);
});

test('student roster, import dedupe, count sync, student attendance, roles',async()=>{
  const env=makeEnv();
  await call(env,req('/me'),'/me');
  const session=env._db.prepare("SELECT id,class_code FROM timetable_sessions WHERE formed=1 AND day='Mon' LIMIT 1").get();
  // import with duplicates and father/phone columns
  let r=await call(env,req('/students/import','POST',{classCode:session.class_code,
    text:'Ahmad Mohammadi, Mohammad, 0790000001\nSara Ahmadi, Ali, 0790000002\nAhmad Mohammadi, Mohammad, 0790000001'}),'/students/import');
  let j=await r.json();assert.equal(j.added,2);assert.equal(j.duplicates,1);assert.equal(j.classStudents,2);
  assert.equal(env._db.prepare('SELECT students FROM class_meta WHERE class_code=?').get(session.class_code).students,2);
  assert.equal(env._db.prepare('SELECT students FROM timetable_sessions WHERE class_code=? LIMIT 1').get(session.class_code).students,2);
  // manual class count cannot override roster count
  r=await call(env,req('/classes','PUT',{classCode:session.class_code,formed:true,students:99}),'/classes');
  assert.equal((await r.json()).class.students,2);
  // add + edit + deactivate syncs count down
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Omar Karimi',fatherName:'Karim',phone:'0790000003'}),'/students');
  const omar=(await r.json()).student;assert.equal(omar.father_name,'Karim');
  assert.equal(env._db.prepare('SELECT students FROM class_meta WHERE class_code=?').get(session.class_code).students,3);
  r=await call(env,req('/students','DELETE',{id:omar.id}),'/students');assert.equal((await r.json()).classStudents,2);
  // student attendance via offline sync op, idempotent
  const stu=env._db.prepare('SELECT id FROM students WHERE active=1 LIMIT 1').get();
  const op={type:'student',clientOpId:'sop-1',date:'2026-12-28',sessionId:session.id,studentId:stu.id,status:'late',note:'',baseVersion:0};
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).ok,true);
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).results[0].duplicate,true);
  assert.equal(env._db.prepare('SELECT count(*) n FROM student_attendance').get().n,1);
  // student from another class rejected
  const other=env._db.prepare('SELECT class_code FROM class_meta WHERE class_code<>? LIMIT 1').get(session.class_code);
  r=await call(env,req('/students','POST',{classCode:other.class_code,name:'Outsider'}),'/students');
  const outsider=(await r.json()).student;
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'sop-2',studentId:outsider.id}]}),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
  // monthly report + audit + export
  r=await call(env,req('/student-report?month=2026-12'),'/student-report');
  const row=(await r.json()).rows.find(x=>x.student_id===stu.id);assert.equal(row.late,1);
  assert.ok(env._db.prepare("SELECT count(*) n FROM audit_log WHERE action LIKE 'student%'").get().n>=4);
  r=await call(env,req('/export?format=json'),'/export');const exp=await r.json();
  assert.ok(exp.students.length>=3&&exp.studentAttendance.length===1&&exp.teachers.length===17);
  // viewer cannot write roster or ticks
  await call(env,req('/users','POST',{email:'v2@example.com',name:'V',role:'viewer'}),'/users');
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Nope'},'v2@example.com'),'/students');
  assert.equal(r.status,403);
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'sop-3'}]},'v2@example.com'),'/sync');
  assert.equal(r.status,403);
  // office can tick but cannot edit teacher profiles
  await call(env,req('/users','POST',{email:'office@example.com',name:'Office',role:'office'}),'/users');
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'sop-4',status:'present',baseVersion:1}]},'office@example.com'),'/sync');
  assert.equal((await r.json()).ok,true);
  r=await call(env,req('/teachers','POST',{id:'T1',name:'Abbas Hassani',phone:'0791111111'},'office@example.com'),'/teachers');
  assert.equal(r.status,403);
});

test('teacher profiles seeded from timetable only, admin edit, workload',async()=>{
  const env=makeEnv();
  await call(env,req('/me'),'/me');
  let r=await call(env,req('/teachers'),'/teachers');
  let teachers=(await r.json()).teachers;
  assert.equal(teachers.length,17);
  assert.ok(teachers.every(t=>t.phone===''&&t.email===''&&t.qualification==='')); // nothing invented
  assert.ok(teachers.every(t=>t.sessions_per_week>0));
  const t=teachers[0];
  r=await call(env,req('/teachers','POST',{id:t.id,name:t.name,phone:'0792222222',qualification:'BA English'}),'/teachers');
  assert.equal(r.status,200);
  assert.equal(env._db.prepare('SELECT phone FROM teachers WHERE id=?').get(t.id).phone,'0792222222');
  assert.ok(env._db.prepare("SELECT count(*) n FROM audit_log WHERE action='teacher.update'").get().n===1);
  // offline teacherUpsert op idempotent
  const op={type:'teacherUpsert',clientOpId:'top-1',teacher:{id:t.id,name:t.name,phone:'0793333333'}};
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).ok,true);
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).results[0].duplicate,true);
});

test('AMS: classes entity, student code/move/history, session state, conflicts, reports, roles',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  assert.equal(env._db.prepare('SELECT count(*) n FROM classes').get().n,58);
  let r=await call(env,req('/ams/dashboard?date=2026-12-28'),'/ams/dashboard');let j=await r.json();
  assert.equal(j.ok,true);assert.equal(j.activeTeachers,17);
  const cls=env._db.prepare("SELECT code FROM classes WHERE status='formed' LIMIT 1").get();
  r=await call(env,req('/ams/classes','POST',{code:cls.code,program:'General',level:'Starter',book:'Got It Starter',section:'Boys',room:'12',capacity:20,status:'formed'}),'/ams/classes');
  j=await r.json();assert.equal(j.class.capacity,20);assert.equal(j.class.book,'Got It Starter');
  r=await call(env,req('/students','POST',{classCode:cls.code,name:'Test Student'}),'/students');
  const stu=(await r.json()).student;assert.match(stu.student_code,/^TH-\d{4}$/);
  const other=env._db.prepare('SELECT code FROM classes WHERE code<>? LIMIT 1').get(cls.code);
  r=await call(env,req('/ams/students/move','POST',{studentId:stu.id,toClass:other.code,kind:'promote',detail:'level up'}),'/ams/students/move');
  assert.equal((await r.json()).student.class_code,other.code);
  r=await call(env,req('/ams/students/history?studentId='+stu.id),'/ams/students/history');
  assert.equal((await r.json()).history[0].kind,'promote');
  const sess=env._db.prepare('SELECT id FROM timetable_sessions WHERE formed=1 LIMIT 1').get();
  r=await call(env,req('/ams/sessions','POST',{date:'2026-12-28',sessionId:sess.id,state:'makeup',topic:'Unit 3'}),'/ams/sessions');
  assert.equal((await r.json()).record.state,'makeup');
  r=await call(env,req('/ams/conflicts'),'/ams/conflicts');j=await r.json();assert.equal(j.ok,true);
  assert.ok(Array.isArray(j.conflicts));
  r=await call(env,req('/ams/report/teacher?month=2026-12'),'/ams/report/teacher');
  assert.ok((await r.json()).rows.length>=17);
  const leaveTeacher=env._db.prepare('SELECT id,name FROM teachers LIMIT 1').get();
  r=await call(env,req('/ams/teacher-leave','POST',{teacherId:leaveTeacher.id,teacherName:'Untrusted client name',fromDate:'2026-12-29',toDate:'2026-12-30',reason:'sick'}),'/ams/teacher-leave');
  assert.equal((await r.json()).ok,true);
  assert.equal(env._db.prepare('SELECT teacher_name FROM teacher_leave WHERE teacher_id=?').get(leaveTeacher.id).teacher_name,leaveTeacher.name);
  // attendance role cannot edit classes; teacher role exists
  await call(env,req('/users','POST',{email:'att@example.com',name:'Att',role:'attendance'}),'/users');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,status:'closed'},'att@example.com'),'/ams/classes');
  assert.equal(r.status,403);
});

test('AMS hardening: scoped idempotency, payload conflicts and teacher ownership',async()=>{
  const env=makeEnv();await call(env,req('/me'),'/me');
  const own=env._db.prepare("SELECT * FROM timetable_sessions WHERE active=1 AND formed=1 AND day='Mon' AND teacher_id<>'' LIMIT 1").get();
  const other=env._db.prepare('SELECT * FROM timetable_sessions WHERE active=1 AND teacher_id<>? LIMIT 1').get(own.teacher_id);
  assert.ok(other);
  env._db.prepare("INSERT INTO users(email,name,role,active,teacher_id) VALUES('teacher@example.com','Teacher','teacher',1,?)").run(own.teacher_id);
  const op={clientOpId:'scoped-1',date:'2026-12-28',sessionId:own.id,status:'present',actualStart:'',actualEnd:'',baseVersion:0};
  let r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).results[0].ok,true);
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).results[0].duplicate,true);
  r=await call(env,req('/sync','POST',{ops:[{...op,status:'absent'}]}),'/sync');
  assert.equal((await r.json()).results[0].error,'idempotency payload conflict');
  // The same operation id is independent for a different actor and cannot replay
  // the administrator's result. The teacher must supply the current version.
  r=await call(env,req('/sync','POST',{ops:[{...op,status:'absent',baseVersion:1}]},'teacher@example.com'),'/sync');
  const teacherResult=(await r.json()).results[0];assert.equal(teacherResult.ok,true);assert.notEqual(teacherResult.duplicate,true);assert.equal(teacherResult.record.version,2);
  // Operation ids are also namespaced by operation type.
  env._db.prepare("INSERT INTO students(id,class_code,name,active) VALUES('scope-student',?,'Scope Student',1)").run(own.class_code);
  const studentOp={type:'student',clientOpId:'scoped-1',date:'2026-12-28',sessionId:own.id,studentId:'scope-student',status:'present',baseVersion:0};
  r=await call(env,req('/sync','POST',{ops:[studentOp]},'teacher@example.com'),'/sync');assert.equal((await r.json()).results[0].ok,true);
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'foreign-session',sessionId:other.id,baseVersion:0}]},'teacher@example.com'),'/sync');
  assert.match((await r.json()).results[0].error,/own sessions/);
  // Teacher reads and class-state writes are restricted to owned sessions.
  r=await call(env,req('/timetable','GET',null,'teacher@example.com'),'/timetable');const timetable=await r.json();
  assert.ok(timetable.sessions.length>0);assert.ok(timetable.sessions.every(row=>row.teacher_id===own.teacher_id));
  r=await call(env,req('/ams/classes','GET',null,'teacher@example.com'),'/ams/classes');const classes=await r.json();
  assert.ok(classes.classes.every(row=>row.roster===null&&row.roster_total===null));
  r=await call(env,req('/students','GET',null,'teacher@example.com'),'/students');assert.equal(r.status,403);
  r=await call(env,req('/ams/sessions','POST',{date:'2026-12-28',sessionId:other.id,state:'held',baseVersion:0},'teacher@example.com'),'/ams/sessions');assert.equal(r.status,403,JSON.stringify({own:own.id,other:other.id,teacherId:own.teacher_id,body:await r.clone().json()}));
  r=await call(env,req('/ams/sessions','POST',{date:'2026-12-28',sessionId:own.id,state:'held',baseVersion:0}),'/ams/sessions','teacher@example.com');assert.equal(r.status,200);
  r=await call(env,req('/ams/sessions','POST',{date:'2026-12-28',sessionId:own.id,state:'cancelled'}),'/ams/sessions','teacher@example.com');assert.equal(r.status,409);
  r=await call(env,req('/ams/sessions?date=2026-12-28','GET',null,'teacher@example.com'),'/ams/sessions');
  const states=await r.json();assert.equal(states.records.length,1);assert.equal(states.records[0].session_id,own.id);
});

test('AMS hardening: real dates, strict versions and admin-only teacher profiles',async()=>{
  const env=makeEnv();await call(env,req('/me'),'/me');
  let r=await call(env,req('/attendance?date=2026-02-30'),'/attendance');assert.equal(r.status,400);
  r=await call(env,req('/attendance?month=2026-13'),'/attendance');assert.equal(r.status,400);
  const sess=env._db.prepare("SELECT * FROM timetable_sessions WHERE active=1 AND formed=1 AND day='Tue' LIMIT 1").get();
  env._db.prepare("INSERT INTO users(email,name,role,active,teacher_id) VALUES('limited@example.com','Limited','teacher',1,?)").run(sess.teacher_id||'');
  r=await call(env,req('/sync','POST',{ops:[{type:'teacherUpsert',clientOpId:'profile-denied',teacher:{id:'x',name:'X'}}]},'limited@example.com'),'/sync');
  assert.match((await r.json()).results[0].error,/only by administrators/);
  const op={clientOpId:'strict-1',date:'2026-12-29',sessionId:sess.id,status:'present',baseVersion:0};
  r=await call(env,req('/sync','POST',{ops:[op]}),'/sync');assert.equal((await r.json()).results[0].ok,true);
  r=await call(env,req('/sync','POST',{ops:[{...op,clientOpId:'strict-2',baseVersion:0}]}),'/sync');assert.equal((await r.json()).results[0].conflict,true);
});

test('AMS hardening: development identity is disabled in production',async()=>{
  const env=makeEnv();env.ENVIRONMENT='production';env.ALLOW_DEV_AUTH='1';env.DEV_ADMIN_EMAIL='owner@example.com';
  const request=new Request('https://example.test/api/me',{headers:{'x-dev-email':'owner@example.com'}});
  const r=await call(env,request,'/me');assert.equal(r.status,403); // forbidden host: dev identity never accepted off localhost
});

test('AMS hardening: CSV formula cells are escaped',async()=>{
  const env=makeEnv();await call(env,req('/me'),'/me');
  const sess=env._db.prepare('SELECT id FROM timetable_sessions LIMIT 1').get();
  const formula=String.fromCharCode(9)+'=1+1';
  env._db.prepare("INSERT INTO attendance(date,session_id,status,note,updated_by) VALUES(?,?,?,?,'test@example.com')").run('2026-12-28',sess.id,'present',formula);
  const r=await call(env,req('/export?format=csv'),'/export');assert.equal(r.status,200);
  const text=await r.text();assert.ok(text.includes("'"+formula));
});

test('legacy section labels are normalized at API boundaries without rewriting reads',async()=>{
  const env=makeEnv();await call(env,req('/me'),'/me');
  const boys='\u067e\u0633\u0631\u0627\u0646\u0647',girls='\u062f\u062e\u062a\u0631\u0627\u0646\u0647';
  const legacySections=new RegExp(`${boys}|${girls}`);
  const session=env._db.prepare('SELECT * FROM timetable_sessions LIMIT 1').get();
  env._db.prepare('UPDATE timetable_sessions SET section=? WHERE id=?').run(boys,session.id);
  let r=await call(env,req('/timetable'),'/timetable');let j=await r.json();
  assert.equal(j.sessions.find(item=>item.id===session.id).section,'Boys');
  assert.equal(env._db.prepare('SELECT section FROM timetable_sessions WHERE id=?').get(session.id).section,boys);
  const cls=env._db.prepare('SELECT * FROM classes LIMIT 1').get();
  env._db.prepare('UPDATE classes SET section=? WHERE code=?').run(girls,cls.code);
  r=await call(env,req('/ams/classes'),'/ams/classes');j=await r.json();
  assert.equal(j.classes.find(item=>item.code===cls.code).section,'Girls');
  assert.equal(env._db.prepare('SELECT section FROM classes WHERE code=?').get(cls.code).section,girls);
  const sessionInput={...session,lessonId:session.lesson_id,classCode:session.class_code,teacherId:session.teacher_id,start:session.start_time,end:session.end_time,fromDate:session.from_date,toDate:session.to_date,section:boys};
  r=await call(env,req('/timetable/session','PUT',sessionInput),'/timetable/session');j=await r.json();
  assert.equal(r.status,200,JSON.stringify(j));
  assert.equal(j.session.section,'Boys');
  assert.equal(env._db.prepare('SELECT section FROM timetable_sessions WHERE id=?').get(session.id).section,'Boys');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,section:girls}),'/ams/classes');j=await r.json();
  assert.equal(j.class.section,'Girls');
  assert.equal(env._db.prepare('SELECT section FROM classes WHERE code=?').get(cls.code).section,'Girls');
  r=await call(env,req('/audit'),'/audit');
  assert.doesNotMatch(JSON.stringify(await r.json()),legacySections);
  r=await call(env,req('/export?format=json'),'/export');
  assert.doesNotMatch(await r.text(),legacySections);
  const rawAudit=env._db.prepare("SELECT before_json FROM audit_log WHERE action='timetable.session.update' ORDER BY id DESC LIMIT 1").get();
  assert.ok(rawAudit.before_json.includes(boys),'the stored audit history is not rewritten');
  const routes=[
    '/classes','/timetable','/ams/classes','/ams/dashboard?date=2026-12-28',
    '/students','/teachers','/attendance?date=2026-12-28','/student-attendance?date=2026-12-28',
    '/student-report?month=2026-12','/ams/students/history','/ams/sessions?date=2026-12-28',
    '/ams/teacher-leave','/ams/conflicts','/ams/report/teacher?month=2026-12',
    '/ams/report/absences?min=3','/audit'
  ];
  for(const path of routes){
    r=await call(env,req(path),path.split('?')[0]);
    assert.equal(r.status,200,path);
    assert.doesNotMatch(await r.text(),legacySections,path);
  }
});

test('AMS hardening: malformed operations and invalid timetable/class data fail safely',async()=>{
  const env=makeEnv();await call(env,req('/me'),'/me');
  let r=await call(env,req('/sync','POST',{ops:[null,4,'bad']}),'/sync');assert.equal(r.status,200);
  const malformed=await r.json();assert.equal(malformed.results.length,3);assert.ok(malformed.results.every(item=>!item.ok));
  const sess=env._db.prepare('SELECT * FROM timetable_sessions WHERE active=1 LIMIT 1').get();
  const session={id:'validation-session',lessonId:'validation-lesson',day:'Sat',slot:'S001',teacher:sess.teacher,teacherId:sess.teacher_id,classCode:sess.class_code,section:sess.section,program:sess.program,level:sess.level,skill:sess.skill,room:sess.room,start:'06:40',end:'07:50',mode:'regular',formed:false,students:2,fromDate:'2026-12-28',toDate:'2027-01-01'};
  r=await call(env,req('/timetable/session','PUT',session),'/timetable/session');assert.equal(r.status,200);
  r=await call(env,req('/timetable','POST',{sessions:[{...session,id:'bulk-session'}]}),'/timetable');assert.equal(r.status,200);
  assert.equal(env._db.prepare("SELECT active FROM timetable_sessions WHERE id='bulk-session'").get().active,1);
  r=await call(env,req('/timetable','POST',{sessions:[{...session,id:'bulk-bad',start:''}]}),'/timetable');assert.equal(r.status,400);
  r=await call(env,req('/timetable','POST',{sessions:[null]}),'/timetable');assert.equal(r.status,400);
  r=await call(env,req('/timetable/session','PUT',{...session,id:'bad-time',start:'25:00'}),'/timetable/session');assert.equal(r.status,400);
  r=await call(env,req('/timetable/session','PUT',{...session,id:'bad-date',fromDate:'2026-02-30'}),'/timetable/session');assert.equal(r.status,400);
  r=await call(env,req('/timetable/session','PUT',{...session,id:'bad-students',students:-1}),'/timetable/session');assert.equal(r.status,400);
  const cls=env._db.prepare('SELECT code FROM classes LIMIT 1').get();
  await call(env,req('/users','POST',{email:'office@example.com',name:'Office',role:'office'}),'/users');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,status:'closed'},'office@example.com'),'/ams/classes');assert.equal(r.status,200);
  assert.equal((await r.json()).class.status,'closed');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,startDate:'2026-02-30'},'office@example.com'),'/ams/classes');assert.equal(r.status,400);
});
