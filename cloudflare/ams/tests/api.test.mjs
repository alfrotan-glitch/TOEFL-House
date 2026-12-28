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
  return {DB,BOOTSTRAP_ADMIN_EMAIL:'owner@example.com',_db:db};
}
const req=(path,method='GET',body,email='owner@example.com')=>new Request('https://example.test/api'+path,{
  method,headers:{'content-type':'application/json','cf-access-authenticated-user-email':email},
  body:body?JSON.stringify(body):undefined});
const call=(env,request,path)=>onRequest({request,env,params:{path:path.split('/').filter(Boolean)}});

test('bootstrap admin, sync idempotency, audit, roles, class meta',async()=>{
  const env=makeEnv();
  let r=await call(env,req('/me'),'/me');assert.equal(r.status,200);
  assert.equal((await r.json()).user.role,'admin');
  const session=env._db.prepare('SELECT id,class_code FROM timetable_sessions LIMIT 1').get();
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
  const session=env._db.prepare('SELECT id,class_code FROM timetable_sessions LIMIT 1').get();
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
  r=await call(env,req('/ams/teacher-leave','POST',{teacherId:'t1',teacherName:'X',fromDate:'2026-12-29',toDate:'2026-12-30',reason:'sick'}),'/ams/teacher-leave');
  assert.equal((await r.json()).ok,true);
  // attendance role cannot edit classes; teacher role exists
  await call(env,req('/users','POST',{email:'att@example.com',name:'Att',role:'attendance'}),'/users');
  r=await call(env,req('/ams/classes','POST',{code:cls.code,status:'closed'},'att@example.com'),'/ams/classes');
  assert.equal(r.status,403);
});
