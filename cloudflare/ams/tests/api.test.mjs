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
const reqH=(path,method,body,email,headers)=>new Request('http://localhost/api'+path,{method,headers:{'content-type':'application/json','cf-access-authenticated-user-email':email,...headers},body:body?JSON.stringify(body):undefined});
const call=(env,request,path)=>onRequest({request,env,params:{path:path.split('/').filter(Boolean)}});

test('bootstrap admin, sync idempotency, audit, roles, class meta',async()=>{
  const env=makeEnv();
  let r=await call(env,req('/me'),'/me');assert.equal(r.status,200);
  assert.equal((await r.json()).user.role,'admin');
  const session=env._db.prepare("SELECT id,class_code FROM timetable_sessions WHERE day='Mon' AND formed=1 AND from_date<='2026-12-28' AND to_date>='2026-12-28' LIMIT 1").get();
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
  const session=env._db.prepare("SELECT id,class_code FROM timetable_sessions WHERE day='Mon' AND formed=1 AND from_date<='2026-12-28' AND to_date>='2026-12-28' LIMIT 1").get();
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
  r=await call(env,req('/ams/teacher-leave','POST',{teacherId:env._db.prepare('SELECT id FROM teachers LIMIT 1').get().id,teacherName:'X',fromDate:'2026-12-29',toDate:'2026-12-30',reason:'sick'}),'/ams/teacher-leave');
  assert.equal((await r.json()).ok,true);
  // attendance role cannot edit classes; teacher role exists
  await call(env,req('/users','POST',{email:'att@example.com',name:'Att',role:'attendance'}),'/users');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,status:'closed'},'att@example.com'),'/ams/classes');
  assert.equal(r.status,403);
});

test('audit hardening: dates, roles/PII, teacher scope, CSRF, idempotency scope, validation',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  const session=env._db.prepare("SELECT id,class_code,teacher_id FROM timetable_sessions WHERE teacher_id<>'' AND day='Mon' AND formed=1 AND from_date<='2026-12-28' AND to_date>='2026-12-28' LIMIT 1").get();
  // impossible calendar date / month rejected
  let r=await call(env,req('/sync','POST',{ops:[{clientOpId:'bad-date',date:'2026-02-31',sessionId:session.id,status:'present'}]}),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
  r=await call(env,req('/student-report?month=2026-13'),'/student-report');assert.equal(r.status,400);
  r=await call(env,req('/audit?limit=abc'),'/audit');assert.equal(r.status,200);
  // viewer: no PII reads
  await call(env,req('/users','POST',{email:'v3@example.com',name:'V',role:'viewer'}),'/users');
  for(const pth of ['/students','/teachers','/student-report?month=2026-12','/ams/report/absences','/ams/teacher-leave','/ams/report/teacher?month=2026-12']){
    r=await call(env,req(pth,'GET',null,'v3@example.com'),pth.split('?')[0]);assert.equal(r.status,403,pth);
  }
  // teacher role requires teacherId; linked teacher marks only own sessions
  r=await call(env,req('/users','POST',{email:'tch@example.com',name:'T',role:'teacher'}),'/users');assert.equal(r.status,400);
  r=await call(env,req('/users','POST',{email:'tch@example.com',name:'T',role:'teacher',teacherId:session.teacher_id}),'/users');
  assert.equal((await r.json()).user.teacher_id,session.teacher_id);
  const other=env._db.prepare("SELECT id FROM timetable_sessions WHERE teacher_id<>? AND day='Tue' AND formed=1 AND from_date<='2026-12-29' AND to_date>='2026-12-29' LIMIT 1").get(session.teacher_id);
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'t-own',date:'2026-12-28',sessionId:session.id,status:'present'}]},'tch@example.com'),'/sync');
  assert.equal((await r.json()).results[0].ok,true);
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'t-other',date:'2026-12-28',sessionId:other.id,status:'present'}]},'tch@example.com'),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
  // teacher cannot mutate roster; attendance role cannot either
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Nope'},'tch@example.com'),'/students');assert.equal(r.status,403);
  // stale baseVersion 0 against existing record conflicts instead of overwriting
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'stale-1',date:'2026-12-28',sessionId:session.id,status:'absent',baseVersion:0}]}),'/sync');
  assert.equal((await r.json()).results[0].conflict,true);
  // same clientOpId from another actor is a different operation, not a leak/duplicate
  await call(env,req('/users','POST',{email:'off2@example.com',name:'O',role:'office'}),'/users');
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'t-own',date:'2026-12-29',sessionId:other.id,status:'present'}]},'off2@example.com'),'/sync');
  const scoped=await r.json();assert.equal(scoped.results[0].ok,true);assert.notEqual(scoped.results[0].duplicate,true);
  // cross-origin mutation rejected
  r=await call(env,reqH('/users','POST',{email:'x@example.com',name:'X',role:'viewer'},'owner@example.com',{origin:'https://evil.example'}),'/users');
  assert.equal(r.status,403);
  // last-admin / self protection
  r=await call(env,req('/users','POST',{email:'owner@example.com',name:'Owner',role:'viewer'}),'/users');assert.equal(r.status,400);
  // phantom class + invalid bulk session rejected wholesale
  r=await call(env,req('/classes','PUT',{classCode:'NOPE-404',formed:true,students:5}),'/classes');assert.equal(r.status,404);
  const before=env._db.prepare('SELECT count(*) n FROM timetable_sessions').get().n;
  r=await call(env,req('/timetable','POST',{sessions:[{id:'new-1',day:'Sat',slot:'S001',start:'06:40',end:'07:50',teacher:'A',classCode:session.class_code},{id:'',day:'Sat',slot:'S001',start:'06:40',end:'07:50',teacher:'B',classCode:session.class_code}]}),'/timetable');
  assert.equal(r.status,400);
  assert.equal(env._db.prepare('SELECT count(*) n FROM timetable_sessions').get().n,before);
  // invalid student status / class status coercion
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Bad Status',status:'banana'}),'/students');assert.equal(r.status,400);
  r=await call(env,req('/ams/classes','POST',{code:session.class_code,status:'formd'}),'/ams/classes');assert.equal(r.status,400);
  // export includes AMS tables; CSV formula injection neutralised
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'=2+5'}),'/students');assert.equal(r.status,200);
  const stu=env._db.prepare("SELECT id FROM students WHERE name='=2+5'").get();
  await call(env,req('/sync','POST',{ops:[{type:'student',clientOpId:'csv-1',date:'2026-12-28',sessionId:session.id,studentId:stu.id,status:'present',note:'=cmd'}]}),'/sync');
  r=await call(env,req('/export?format=student-csv'),'/export');assert.match(await r.text(),/"'=cmd"/);
  r=await call(env,req('/export?format=json'),'/export');const exp=await r.json();
  assert.ok(Array.isArray(exp.classes)&&Array.isArray(exp.classSessions)&&Array.isArray(exp.teacherLeave));
  r=await call(env,req('/export?format=xml'),'/export');assert.equal(r.status,400);
});

const MON="SELECT id,class_code,teacher_id,from_date FROM timetable_sessions WHERE day='Mon' AND formed=1 AND from_date='2026-12-22' AND to_date>='2026-12-28' LIMIT 1";

test('viewer attendance 403; sync truncation + non-array; clientOpId length; raw time',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  await call(env,req('/users','POST',{email:'v4@example.com',name:'V',role:'viewer'}),'/users');
  let r=await call(env,req('/attendance?date=2026-12-28','GET',null,'v4@example.com'),'/attendance');
  assert.equal(r.status,403);
  r=await call(env,req('/sync','POST',{ops:'nope'}),'/sync');assert.equal(r.status,400);
  const ops=Array.from({length:501},(_,i)=>({clientOpId:'bulk-'+i,date:'bad',sessionId:'nope',status:'present'}));
  r=await call(env,req('/sync','POST',{ops}),'/sync');const j=await r.json();
  assert.equal(j.truncated,true);assert.equal(j.remaining,1);assert.equal(j.ok,false);assert.equal(j.results.length,500);
  const session=env._db.prepare(MON).get();
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'x'.repeat(101),date:'2026-12-28',sessionId:session.id,status:'present'}]}),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
  r=await call(env,req('/sync','POST',{ops:[{clientOpId:'raw-time',date:'2026-12-28',sessionId:session.id,status:'late',actualStart:'06:50:30'}]}),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
  assert.equal(env._db.prepare('SELECT count(*) n FROM attendance').get().n,0);
});

test('partial class updates preserve fields; closed class consistency',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  const cls=env._db.prepare("SELECT code FROM classes WHERE status='formed' LIMIT 1").get();
  let r=await call(env,req('/ams/classes','POST',{code:cls.code,program:'General',level:'Starter',book:'Got It',section:'Boys',room:'12',capacity:20,status:'formed',note:'keep-me'}),'/ams/classes');
  assert.equal(r.status,200);
  r=await call(env,req('/ams/classes','POST',{code:cls.code,room:'99'}),'/ams/classes');
  let c=(await r.json()).class;
  assert.equal(c.room,'99');assert.equal(c.program,'General');assert.equal(c.book,'Got It');
  assert.equal(c.capacity,20);assert.equal(c.status,'formed');assert.equal(c.note,'keep-me');
  // PUT /classes partial: students only must not un-form or wipe note
  r=await call(env,req('/classes','PUT',{classCode:cls.code,formed:true,students:5,note:'meta-note'}),'/classes');assert.equal(r.status,200);
  r=await call(env,req('/classes','PUT',{classCode:cls.code,students:7}),'/classes');
  c=(await r.json()).class;assert.equal(c.formed,1);assert.equal(c.students,7);assert.equal(c.note,'meta-note');
  assert.equal(env._db.prepare('SELECT status FROM classes WHERE code=?').get(cls.code).status,'formed');
  // close, then partial updates keep it closed and formed=0 everywhere
  r=await call(env,req('/ams/classes','POST',{code:cls.code,status:'closed'}),'/ams/classes');assert.equal(r.status,200);
  r=await call(env,req('/ams/classes','POST',{code:cls.code,room:'5'}),'/ams/classes');
  assert.equal((await r.json()).class.status,'closed');
  r=await call(env,req('/classes','PUT',{classCode:cls.code,formed:true}),'/classes');assert.equal(r.status,400);
  r=await call(env,req('/classes','PUT',{classCode:cls.code,students:3}),'/classes');
  assert.equal((await r.json()).class.formed,0);
  assert.equal(env._db.prepare('SELECT count(*) n FROM timetable_sessions WHERE class_code=? AND formed=1').get(cls.code).n,0);
  assert.equal(env._db.prepare('SELECT status FROM classes WHERE code=?').get(cls.code).status,'closed');
});

test('session eligibility: Friday, weekday, range, not_formed, makeup, inactive student',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  const session=env._db.prepare(MON).get();
  const mark=(id,date,sid=session.id)=>call(env,req('/sync','POST',{ops:[{clientOpId:id,date,sessionId:sid,status:'present'}]}),'/sync').then(r=>r.json());
  assert.equal((await mark('e-fri','2027-01-01')).results[0].ok,false); // Friday
  assert.equal((await mark('e-wd','2026-12-29')).results[0].ok,false); // Tue vs Mon session
  assert.equal((await mark('e-range','2026-12-21')).results[0].ok,false); // Monday before from_date
  const nf=env._db.prepare("SELECT id FROM timetable_sessions WHERE day='Mon' AND formed=0 AND from_date<='2026-12-28' AND to_date>='2026-12-28' LIMIT 1").get();
  assert.ok(nf);assert.equal((await mark('e-nf','2026-12-28',nf.id)).results[0].ok,false);
  // makeup record opens the path on a non-scheduled weekday
  let r=await call(env,req('/ams/sessions','POST',{date:'2026-12-29',sessionId:session.id,state:'makeup'}),'/ams/sessions');
  assert.equal(r.status,200);
  assert.equal((await mark('e-makeup','2026-12-29')).results[0].ok,true);
  // held state on Friday rejected
  r=await call(env,req('/ams/sessions','POST',{date:'2027-01-01',sessionId:session.id,state:'held'}),'/ams/sessions');
  assert.equal(r.status,400);
  // inactive student cannot be marked
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Inactive One'}),'/students');
  const stu=(await r.json()).student;
  await call(env,req('/students','DELETE',{id:stu.id}),'/students');
  r=await call(env,req('/sync','POST',{ops:[{type:'student',clientOpId:'e-inactive',date:'2026-12-28',sessionId:session.id,studentId:stu.id,status:'present'}]}),'/sync');
  assert.equal((await r.json()).results[0].ok,false);
});

test('dashboard formed-only, expected/unmarked, invalid date; teacher report zero-session; absence distinct dates',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me');
  const session=env._db.prepare(MON).get();
  let r=await call(env,req('/sync','POST',{ops:[{clientOpId:'d-1',date:'2026-12-28',sessionId:session.id,status:'present'}]}),'/sync');
  assert.equal((await r.json()).ok,true);
  const nf=env._db.prepare("SELECT id FROM timetable_sessions WHERE day='Mon' AND formed=0 LIMIT 1").get();
  env._db.prepare("INSERT INTO attendance(date,session_id,status,updated_by) VALUES('2026-12-28',?,'absent','test')").run(nf.id);
  const other=env._db.prepare("SELECT id FROM timetable_sessions WHERE day='Mon' AND formed=1 AND id<>? LIMIT 1").get(session.id);
  env._db.prepare("INSERT INTO attendance(date,session_id,status,updated_by) VALUES('2026-12-28',?,'','test')").run(other.id);
  r=await call(env,req('/ams/dashboard?date=2026-12-28'),'/ams/dashboard');const j=await r.json();
  assert.deepEqual(j.teacherAttendanceToday,[{status:'present',n:1}]);
  assert.ok(j.expected>1);assert.equal(j.marked,1);assert.equal(j.unmarked,j.expected-1);
  r=await call(env,req('/ams/dashboard?date=2026-13-40'),'/ams/dashboard');assert.equal(r.status,400);
  r=await call(env,req('/ams/dashboard?date=2027-01-01'),'/ams/dashboard');
  assert.equal((await r.json()).expected,0); // Friday
  // zero-session teacher appears in report
  env._db.prepare("INSERT INTO teachers(id,name) VALUES('teacher-zero','Zero Session Teacher')").run();
  r=await call(env,req('/ams/report/teacher?month=2026-12'),'/ams/report/teacher');
  const zero=(await r.json()).rows.find(x=>x.teacher==='Zero Session Teacher');
  assert.ok(zero);assert.equal(zero.marked,0);assert.equal(zero.present,0);
  // absence streak counts distinct dates: 2 absences same date + 1 next = 2
  r=await call(env,req('/students','POST',{classCode:session.class_code,name:'Streak Kid'}),'/students');
  const stu=(await r.json()).student;
  const s2=env._db.prepare("SELECT id FROM timetable_sessions WHERE class_code=? AND id<>? LIMIT 1").get(session.class_code,session.id);
  const ins=env._db.prepare("INSERT INTO student_attendance(date,session_id,student_id,status,updated_by) VALUES(?,?,?,'absent','test')");
  ins.run('2026-12-28',session.id,stu.id);ins.run('2026-12-28',s2.id,stu.id);ins.run('2026-12-29',session.id,stu.id);
  r=await call(env,req('/ams/report/absences?min=2'),'/ams/report/absences');
  const alert=(await r.json()).alerts.find(a=>a.student_id===stu.id);
  assert.equal(alert.maxStreak,2);assert.deepEqual(alert.dates,['2026-12-28','2026-12-29']);
});

test('Access JWT verification: valid, header-only, tampered, preview host',async()=>{
  const env=makeEnv(); await call(env,req('/me'),'/me'); // bootstrap admin via localhost dev
  env.ACCESS_AUD='test-aud';env.ACCESS_TEAM_DOMAIN='toeflhouse.cloudflareaccess.com';
  const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test-kid-1';jwk.alg='RS256';
  const realFetch=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,json:async()=>({keys:[jwk]})});
  const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const payload={iss:'https://toeflhouse.cloudflareaccess.com',aud:'test-aud',exp:Math.floor(Date.now()/1000)+600,email:'owner@example.com'};
  const unsigned=b64({alg:'RS256',kid:'test-kid-1',typ:'JWT'})+'.'+b64(payload);
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(unsigned));
  const token=unsigned+'.'+Buffer.from(sig).toString('base64url');
  const staff=(headers)=>new Request('https://staff.toeflhouse.com/api/me',{headers});
  try{
    let r=await call(env,staff({'cf-access-jwt-assertion':token,'cf-access-authenticated-user-email':'owner@example.com'}),'/me');
    assert.equal(r.status,200);assert.equal((await r.json()).user.role,'admin');
    // spoofed email header without JWT: rejected
    r=await call(env,staff({'cf-access-authenticated-user-email':'owner@example.com'}),'/me');
    assert.equal(r.status,401);
    // tampered payload: rejected
    const bad=b64({alg:'RS256',kid:'test-kid-1'})+'.'+b64({...payload,email:'owner@example.com',exp:payload.exp+99999})+'.'+token.split('.')[2];
    r=await call(env,staff({'cf-access-jwt-assertion':bad}),'/me');assert.equal(r.status,401);
    // preview/hash hostname: forbidden even with a valid JWT
    r=await call(env,new Request('https://abc123.toefl-house-ams.pages.dev/api/me',{headers:{'cf-access-jwt-assertion':token}}),'/me');
    assert.equal(r.status,403);
  }finally{globalThis.fetch=realFetch}
});
