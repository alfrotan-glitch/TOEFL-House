const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const err=(message,status=400)=>json({ok:false,error:message},status);
const now=()=>new Date().toISOString();
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
// Read and write the English labels without rewriting existing D1 rows.
const LEGACY_SECTION={
  '\u067e\u0633\u0631\u0627\u0646\u0647':'Boys',
  '\u062f\u062e\u062a\u0631\u0627\u0646\u0647':'Girls'
};
const normalizeSection=v=>LEGACY_SECTION[clean(v,30)]||clean(v,30);
const normalizeSession=row=>row&&Object.prototype.hasOwnProperty.call(row,'section')?{...row,section:normalizeSection(row.section)}:row;
const normalizeClass=row=>row&&Object.prototype.hasOwnProperty.call(row,'section')?{...row,section:normalizeSection(row.section)}:row;
function normalizeSectionValues(value){
  if(Array.isArray(value))return value.map(normalizeSectionValues);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,key==='section'?normalizeSection(item):normalizeSectionValues(item)]));
  return value;
}
function normalizeAuditJson(value){
  if(!value)return value;
  try{return JSON.stringify(normalizeSectionValues(JSON.parse(value)))}catch{return value}
}
const normalizeAudit=row=>row?{...row,before_json:normalizeAuditJson(row.before_json),after_json:normalizeAuditJson(row.after_json)}:row;
const validDate=v=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;
  const [year,month,day]=v.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
};
const validMonth=v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');
const validTime=v=>v===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const validClock=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const csvCell=v=>{
  let value=String(v??'');
  // CSV is often opened in Excel; do not execute a roster value as a formula.
  if(typeof v==='string'&&/^\s*[=+@-]/.test(value))value=`'${value}`;
  return '"'+value.replaceAll('"','""')+'"';
};

export async function getUser(request,env){
  let email=(request.headers.get('cf-access-authenticated-user-email')||'').toLowerCase();
  // Development authentication is fail-closed in production. Cloudflare Access
  // remains the only identity source in the deployed staff application.
  const production=env.ENVIRONMENT==='production'||env.APP_ENV==='production';
  if(!email&&env.ALLOW_DEV_AUTH==='1'&&!production)email=(request.headers.get('x-dev-email')||env.DEV_ADMIN_EMAIL||'').toLowerCase();
  if(!email)return null;
  let user=await env.DB.prepare('SELECT email,name,role,active,teacher_id FROM users WHERE lower(email)=?').bind(email).first();
  const bootstrap=(env.BOOTSTRAP_ADMIN_EMAIL||'').toLowerCase();
  if(!user&&bootstrap&&email===bootstrap){
    await env.DB.prepare("INSERT INTO users(email,name,role,active) VALUES(?,?, 'admin',1)").bind(email,'Administrator').run();
    user={email,name:'Administrator',role:'admin',active:1,teacher_id:null};
  }
  if(!user||!user.active)return null;
  return user;
}
const canWrite=u=>u&&['admin','academic','attendance','office','teacher'].includes(u.role);
const canAcademic=u=>u&&['admin','academic'].includes(u.role);
const canRosterWrite=u=>u&&['admin','academic','attendance','office'].includes(u.role);
const canClassMeta=u=>u&&['admin','academic','office'].includes(u.role);
const ROLES=['admin','academic','attendance','teacher','viewer','office'];
const canAdmin=u=>u&&u.role==='admin';
const isTeacher=u=>u&&u.role==='teacher';
const teacherOwn=(user,session)=>!isTeacher(user)||(user.teacher_id?session.teacher_id===user.teacher_id:(!session.teacher_id&&session.teacher===user.name));
async function ownSessionIds(env,user){
  if(!isTeacher(user))return null;
  const rows=await env.DB.prepare('SELECT id,teacher_id,teacher FROM timetable_sessions WHERE active=1').all();
  return new Set((rows.results||[]).filter(session=>teacherOwn(user,session)).map(session=>session.id));
}
function ownSessionRows(user,rows){
  return isTeacher(user)?(rows||[]).filter(session=>teacherOwn(user,session)):rows;
}
async function ownRecordRows(env,user,rows){
  const ids=await ownSessionIds(env,user);
  return ids?(rows||[]).filter(row=>ids.has(row.session_id)):rows;
}

async function audit(env,request,user,action,entity,entityId,before,after,clientOpId=''){
  await env.DB.prepare('INSERT INTO audit_log(actor_email,action,entity,entity_id,before_json,after_json,client_op_id,ip,user_agent) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(user.email,action,entity,entityId,before?JSON.stringify(before):null,after?JSON.stringify(after):null,clientOpId||null,
      request.headers.get('cf-connecting-ip')||'',request.headers.get('user-agent')||'').run();
}

function stableStringify(value){
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().filter(key=>value[key]!==undefined).map(key=>`${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}
async function hashPayload(value){
  const text=stableStringify(value);
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  // Older local runtimes still get deterministic conflict detection.
  let hash=2166136261;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619)}
  return (hash>>>0).toString(16);
}
function operationPayload(op){
  const payload={...op};
  delete payload.clientOpId;
  return payload;
}
async function beginOperation(env,user,operation,clientOpId,payload){
  const payloadHash=await hashPayload(payload);
  const prior=await env.DB.prepare('SELECT payload_hash,result_json FROM sync_operation_receipts WHERE actor_email=? AND operation=? AND client_op_id=?').bind(user.email,operation,clientOpId).first();
  if(prior){
    if(prior.payload_hash!==payloadHash)return {response:{ok:false,clientOpId,conflict:true,error:'idempotency payload conflict'}};
    return {response:{...JSON.parse(prior.result_json),duplicate:true},payloadHash};
  }
  // Never trust a legacy global key belonging to another operation. Require a
  // fresh key so an old retry cannot silently overwrite a different operation.
  const legacy=await env.DB.prepare("SELECT client_op_id FROM sync_operation_receipts WHERE actor_email=? AND operation='legacy' AND client_op_id=?").bind(user.email,clientOpId).first();
  if(legacy)return {response:{ok:false,clientOpId,conflict:true,error:'legacy operation id requires a new clientOpId'}};
  return {payloadHash};
}
async function finishOperation(env,user,operation,clientOpId,payloadHash,result){
  await env.DB.prepare(`INSERT OR IGNORE INTO sync_operation_receipts(actor_email,operation,client_op_id,payload_hash,result_json)
    VALUES(?,?,?,?,?)`).bind(user.email,operation,clientOpId,payloadHash,JSON.stringify(result)).run();
  const saved=await env.DB.prepare('SELECT payload_hash,result_json FROM sync_operation_receipts WHERE actor_email=? AND operation=? AND client_op_id=?').bind(user.email,operation,clientOpId).first();
  if(!saved||saved.payload_hash!==payloadHash)return {ok:false,clientOpId,conflict:true,error:'idempotency payload conflict'};
  return result;
}
function validBaseVersion(value){return Number.isInteger(value)&&value>=0}

async function applyOp(env,request,user,op){
  const clientOpId=clean(op.clientOpId,100);
  if(!clientOpId)return {ok:false,error:'clientOpId required'};
  if(!canWrite(user))return {ok:false,clientOpId,error:'Attendance write access is denied'};
  const receipt=await beginOperation(env,user,'teacher.attendance',clientOpId,operationPayload(op));
  if(receipt.response)return receipt.response;
  const date=clean(op.date,10),sessionId=clean(op.sessionId,100);
  const status=clean(op.status,20),actualStart=clean(op.actualStart,5),actualEnd=clean(op.actualEnd,5);
  const substitute=clean(op.substitute,100),note=clean(op.note,500);
  if(!validDate(date)||!sessionId||!['','present','late','absent','leave'].includes(status)||!validTime(actualStart)||!validTime(actualEnd))
    return {ok:false,clientOpId,error:'invalid attendance operation'};
  const session=await env.DB.prepare('SELECT id,teacher_id,teacher FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
  if(!session)return {ok:false,clientOpId,error:'session not found'};
  if(!teacherOwn(user,session))return {ok:false,clientOpId,error:'Teachers can mark attendance only for their own sessions'};
  const before=await env.DB.prepare('SELECT * FROM attendance WHERE date=? AND session_id=?').bind(date,sessionId).first();
  const baseVersion=Number(op.baseVersion??0);
  if(!validBaseVersion(baseVersion)||(before?before.version!==baseVersion:baseVersion!==0))
    return {ok:false,clientOpId,conflict:true,error:'version conflict',server:before};
  const after={date,session_id:sessionId,status,actual_start:actualStart,actual_end:actualEnd,substitute,note,
    version:(before?.version||0)+1,updated_by:user.email,updated_at:now()};
  await env.DB.prepare(`INSERT INTO attendance(date,session_id,status,actual_start,actual_end,substitute,note,version,updated_by,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(date,session_id) DO UPDATE SET status=excluded.status,actual_start=excluded.actual_start,
    actual_end=excluded.actual_end,substitute=excluded.substitute,note=excluded.note,version=excluded.version,
    updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(date,sessionId,status,actualStart,actualEnd,substitute,note,after.version,user.email,after.updated_at).run();
  await audit(env,request,user,before?'attendance.update':'attendance.create','attendance',`${date}|${sessionId}`,before,after,clientOpId);
  const result={ok:true,clientOpId,record:after};
  return finishOperation(env,user,'teacher.attendance',clientOpId,receipt.payloadHash,result);
}

const normName=v=>clean(v,120).toLowerCase().replace(/\s+/g,' ');
async function syncClassStudentCount(env,classCode){
  const row=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=? AND active=1').bind(classCode).first();
  const total=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=?').bind(classCode).first();
  if(!total||!total.n)return null; // no roster yet: keep manually entered count
  const n=row?row.n:0;
  await env.DB.prepare('UPDATE class_meta SET students=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(n,classCode).run();
  await env.DB.prepare('UPDATE timetable_sessions SET students=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(n,classCode).run();
  return n;
}
async function upsertStudent(env,request,user,b,clientOpId=''){
  const classCode=clean(b.classCode,50),name=clean(b.name,120);
  if(!classCode||!name)return {ok:false,error:'classCode and name required'};
  const known=await env.DB.prepare('SELECT class_code FROM class_meta WHERE class_code=?').bind(classCode).first();
  if(!known)return {ok:false,error:'class not found'};
  let id=clean(b.id,100);
  const before=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
  if(before&&before.class_code!==classCode)return {ok:false,error:'class change must use the audited student move endpoint'};
  if(!id){
    const dup=await env.DB.prepare('SELECT * FROM students WHERE class_code=? AND lower(name)=?').bind(classCode,normName(name)).first();
    if(dup)return {ok:true,student:dup,duplicate:true,classStudents:await syncClassStudentCount(env,classCode)};
    id=(globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():'stu-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
  }
  const active=b.active===undefined?(before?before.active:1):(b.active===false||b.active===0?0:1);
  const activeChanged=b.active!==undefined;
  const status=clean(b.status,30)||(activeChanged?(active?'active':'inactive'):(before?.status||(active?'active':'inactive')));
  const after={id,class_code:classCode,name,father_name:clean(b.fatherName??b.father_name,120),phone:clean(b.phone,40),joined_date:validDate(clean(b.joinedDate??b.joined_date,10))?clean(b.joinedDate??b.joined_date,10):'',note:clean(b.note,500),
    active,version:(before?.version||0)+1,updated_by:user.email,updated_at:now(),
    student_code:clean(b.studentCode??b.student_code,30)||before?.student_code||null,status};
  if(!after.student_code){const c=await env.DB.prepare('SELECT count(*) n FROM students').first();after.student_code='TH-'+String((c?.n||0)+1).padStart(4,'0');}
  await env.DB.prepare(`INSERT INTO students(id,class_code,name,father_name,phone,joined_date,note,active,version,updated_by,updated_at,student_code,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET class_code=excluded.class_code,name=excluded.name,
    father_name=excluded.father_name,phone=excluded.phone,joined_date=excluded.joined_date,note=excluded.note,active=excluded.active,version=excluded.version,
    updated_by=excluded.updated_by,updated_at=excluded.updated_at,student_code=excluded.student_code,status=excluded.status`)
    .bind(after.id,after.class_code,after.name,after.father_name,after.phone,after.joined_date,after.note,after.active,after.version,after.updated_by,after.updated_at,after.student_code,after.status).run();
  await audit(env,request,user,before?'student.update':'student.create','student',id,before,after,clientOpId);
  if(before&&before.class_code!==classCode)await syncClassStudentCount(env,before.class_code);
  const classStudents=await syncClassStudentCount(env,classCode);
  return {ok:true,student:after,classStudents};
}
async function applyStudentOp(env,request,user,op){
  const clientOpId=clean(op.clientOpId,100);
  if(!clientOpId)return {ok:false,error:'clientOpId required'};
  const upsert=op.type==='studentUpsert';
  if((upsert&&!canRosterWrite(user))||(!upsert&&!canWrite(user)))return {ok:false,clientOpId,error:'Student operation access is denied'};
  const operation=upsert?'student.upsert':'student.attendance';
  const receipt=await beginOperation(env,user,operation,clientOpId,operationPayload(op));
  if(receipt.response)return receipt.response;
  let result;
  if(upsert){
    result=await upsertStudent(env,request,user,op.student||op,clientOpId);
    result={...result,clientOpId};
    if(!result.ok)return result;
  }else{
    const date=clean(op.date,10),sessionId=clean(op.sessionId,100),studentId=clean(op.studentId,100);
    const status=clean(op.status,20),note=clean(op.note,500);
    if(!validDate(date)||!sessionId||!studentId||!['','present','late','absent','leave'].includes(status))
      return {ok:false,clientOpId,error:'invalid student attendance operation'};
    const session=await env.DB.prepare('SELECT id,class_code,teacher_id,teacher FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
    if(!session)return {ok:false,clientOpId,error:'session not found'};
    if(!teacherOwn(user,session))return {ok:false,clientOpId,error:'Teachers can mark attendance only for their own sessions'};
    const student=await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(studentId).first();
    if(!student)return {ok:false,clientOpId,error:'student not found'};
    if(!student.active)return {ok:false,clientOpId,error:'student is inactive'};
    if(student.class_code!==session.class_code)return {ok:false,clientOpId,error:'student is not in this class'};
    const before=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? AND student_id=?').bind(date,sessionId,studentId).first();
    const baseVersion=Number(op.baseVersion??0);
    if(!validBaseVersion(baseVersion)||(before?before.version!==baseVersion:baseVersion!==0))
      return {ok:false,clientOpId,conflict:true,error:'version conflict',server:before};
    const after={date,session_id:sessionId,student_id:studentId,status,note,
      version:(before?.version||0)+1,updated_by:user.email,updated_at:now()};
    await env.DB.prepare(`INSERT INTO student_attendance(date,session_id,student_id,status,note,version,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(date,session_id,student_id) DO UPDATE SET status=excluded.status,
      note=excluded.note,version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(date,sessionId,studentId,status,note,after.version,user.email,after.updated_at).run();
    await audit(env,request,user,before?'student_attendance.update':'student_attendance.create','student_attendance',`${date}|${sessionId}|${studentId}`,before,after,clientOpId);
    result={ok:true,clientOpId,record:after};
  }
  return finishOperation(env,user,operation,clientOpId,receipt.payloadHash,result);
}

async function upsertTeacher(env,request,user,b,clientOpId=''){
  const name=clean(b.name,120);
  if(!name)return {ok:false,error:'name required'};
  let id=clean(b.id,100);
  const before=id?await env.DB.prepare('SELECT * FROM teachers WHERE id=?').bind(id).first():null;
  if(!id){
    const dup=await env.DB.prepare('SELECT * FROM teachers WHERE lower(name)=?').bind(normName(name)).first();
    if(dup)return {ok:true,teacher:dup,duplicate:true};
    id='teacher-'+((globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2,10));
  }
  const email=clean(b.email,200).toLowerCase();
  if(email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return {ok:false,error:'invalid email'};
  const after={id,name,phone:clean(b.phone,40),email,qualification:clean(b.qualification,300),note:clean(b.note,500),duties:clean(b.duties,500),joined_date:validDate(clean(b.joinedDate??b.joined_date,10))?clean(b.joinedDate??b.joined_date,10):'',
    active:b.active===false||b.active===0?0:1,version:(before?.version||0)+1,updated_by:user.email,updated_at:now()};
  await env.DB.prepare(`INSERT INTO teachers(id,name,phone,email,qualification,note,active,version,updated_by,updated_at,duties,joined_date)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,phone=excluded.phone,
    email=excluded.email,qualification=excluded.qualification,note=excluded.note,active=excluded.active,
    version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at,duties=excluded.duties,joined_date=excluded.joined_date`)
    .bind(after.id,after.name,after.phone,after.email,after.qualification,after.note,after.active,after.version,after.updated_by,after.updated_at,after.duties,after.joined_date).run();
  await audit(env,request,user,before?'teacher.update':'teacher.create','teacher',id,before,after,clientOpId);
  return {ok:true,teacher:after};
}
async function applyTeacherOp(env,request,user,op){
  const clientOpId=clean(op.clientOpId,100);
  if(!clientOpId)return {ok:false,error:'clientOpId required'};
  if(!canAdmin(user))return {ok:false,clientOpId,error:'Teacher profiles can be edited only by administrators'};
  const receipt=await beginOperation(env,user,'teacher.profile',clientOpId,operationPayload(op));
  if(receipt.response)return receipt.response;
  const result=await upsertTeacher(env,request,user,op.teacher||op,clientOpId);
  if(!result.ok)return {...result,clientOpId};
  return finishOperation(env,user,'teacher.profile',clientOpId,receipt.payloadHash,{...result,clientOpId});
}

async function upsertTimetableSession(env,b){
  if(!b||typeof b!=='object'||Array.isArray(b))return {ok:false,error:'invalid session data'};
  const id=clean(b.id,100);
  if(!id)return {ok:false,error:'id required'};
  const day=clean(b.day,10),slot=clean(b.slot,10),start=clean(b.start,5),end=clean(b.end,5);
  const classCode=clean(b.classCode,50),teacher=clean(b.teacher,100),section=normalizeSection(b.section),fromDate=clean(b.fromDate,10),toDate=clean(b.toDate,10);
  const students=b.students===null||b.students===''||b.students===undefined?null:Number(b.students),mode=clean(b.mode,30)||'regular';
  if(!classCode||!teacher||!['Sat','Sun','Mon','Tue','Wed','Thu'].includes(day)||!/^S00[1-7]$/.test(slot)||!validClock(start)||!validClock(end)||start>=end||!validDate(fromDate)||!validDate(toDate)||fromDate>toDate||!['regular','intensive','custom'].includes(mode)||(students!==null&&(!Number.isInteger(students)||students<0||students>500)))return {ok:false,error:'invalid session data'};
  const before=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
  await env.DB.prepare(`INSERT INTO timetable_sessions(id,lesson_id,day,slot,teacher,teacher_id,class_code,section,program,level,skill,room,start_time,end_time,mode,formed,students,from_date,to_date,active,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET lesson_id=excluded.lesson_id,day=excluded.day,slot=excluded.slot,teacher=excluded.teacher,teacher_id=excluded.teacher_id,class_code=excluded.class_code,section=excluded.section,program=excluded.program,level=excluded.level,skill=excluded.skill,room=excluded.room,start_time=excluded.start_time,end_time=excluded.end_time,mode=excluded.mode,formed=excluded.formed,students=excluded.students,from_date=excluded.from_date,to_date=excluded.to_date,active=1,updated_at=CURRENT_TIMESTAMP`)
    .bind(id,clean(b.lessonId,100),day,slot,teacher,clean(b.teacherId,100),classCode,section,clean(b.program,100),clean(b.level,100),clean(b.skill,150),clean(b.room,30),start,end,mode,b.formed?1:0,students,fromDate,toDate).run();
  const after=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
  return {ok:true,before,after};
}

export async function onRequest(context){
  const {request,env,params}=context;
  if(!env.DB)return err('D1 binding DB is not configured',503);
  const url=new URL(request.url);
  const path='/'+(Array.isArray(params.path)?params.path.join('/'):params.path||'');
  const user=await getUser(request,env);
  if(!user)return err('Cloudflare Access sign-in is required; your email must be listed as a user.',401);

  if(path==='/me'&&request.method==='GET')return json({ok:true,user,serverTime:now()});
  if(path==='/attendance'&&request.method==='GET'){
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'';
    let rows;
    if(validDate(date))rows=await env.DB.prepare('SELECT * FROM attendance WHERE date=? ORDER BY session_id').bind(date).all();
    else if(validMonth(month))rows=await env.DB.prepare('SELECT * FROM attendance WHERE substr(date,1,7)=? ORDER BY date,session_id').bind(month).all();
    else return err('date or month required');
    const records=await ownRecordRows(env,user,rows.results||[]);
    return json({ok:true,records});
  }
  if(path==='/sync'&&request.method==='POST'){
    if(!canWrite(user))return err('Your role does not allow attendance recording.',403);
    const body=await request.json().catch(()=>({}));
    const ops=Array.isArray(body.ops)?body.ops.slice(0,500):[];
    const results=[];
    for(const op of ops){
      if(!op||typeof op!=='object'||Array.isArray(op)){results.push({ok:false,error:'invalid operation'});continue}
      if(op.type==='teacherUpsert')results.push(await applyTeacherOp(env,request,user,op));
      else results.push(op&&(op.type==='student'||op.type==='studentUpsert')?await applyStudentOp(env,request,user,op):await applyOp(env,request,user,op));
    }
    return json({ok:results.every(r=>r.ok),results,serverTime:now()});
  }
  if(path==='/users'&&request.method==='GET'){
    if(!canAdmin(user))return err('Administrators only.',403);
    const rows=await env.DB.prepare('SELECT email,name,role,active,created_at,updated_at FROM users ORDER BY role,email').all();
    return json({ok:true,users:rows.results||[]});
  }
  if(path==='/users'&&request.method==='POST'){
    if(!canAdmin(user))return err('Administrators only.',403);
    const b=await request.json().catch(()=>({})),email=clean(b.email,200).toLowerCase(),name=clean(b.name,100),role=clean(b.role,20),active=b.active===false?0:1;
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||!ROLES.includes(role))return err('invalid user');
    const before=await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    await env.DB.prepare(`INSERT INTO users(email,name,role,active,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role,active=excluded.active,updated_at=CURRENT_TIMESTAMP`).bind(email,name,role,active).run();
    const after=await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    await audit(env,request,user,'user.upsert','user',email,before,after);
    return json({ok:true,user:after});
  }
  if(path==='/audit'&&request.method==='GET'){
    if(!canAdmin(user))return err('Administrators only.',403);
    const limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||100)));
    const rows=await env.DB.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit).all();
    return json({ok:true,audit:(rows.results||[]).map(normalizeAudit)});
  }

  if(path==='/classes'&&request.method==='GET'){
    if(isTeacher(user))return err('Teacher roster and class metadata access is not available',403);
    const rows=await env.DB.prepare('SELECT * FROM class_meta ORDER BY class_code').all();
    return json({ok:true,classes:(rows.results||[]).map(normalizeClass)});
  }
  if(path==='/classes'&&request.method==='PUT'){
    if(!canClassMeta(user))return err('Your role does not allow class editing.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.classCode,50);
    const students=b.students===null||b.students===''||b.students===undefined?null:Number(b.students);
    if(!code||(students!==null&&(!Number.isInteger(students)||students<0||students>500)))return err('invalid class');
    const before=await env.DB.prepare('SELECT * FROM class_meta WHERE class_code=?').bind(code).first();
    const roster=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=? AND active=1').bind(code).first();
    const rosterTotal=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=?').bind(code).first();
    const effectiveStudents=rosterTotal&&rosterTotal.n?roster.n:students;
    await env.DB.prepare(`INSERT INTO class_meta(class_code,formed,students,note,version,updated_by,updated_at) VALUES(?,?,?,?,1,?,CURRENT_TIMESTAMP)
      ON CONFLICT(class_code) DO UPDATE SET formed=excluded.formed,students=excluded.students,note=excluded.note,version=class_meta.version+1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(code,b.formed?1:0,effectiveStudents,clean(b.note,500),user.email).run();
    await env.DB.prepare('UPDATE timetable_sessions SET formed=?,students=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(b.formed?1:0,effectiveStudents,code).run();
    const after=await env.DB.prepare('SELECT * FROM class_meta WHERE class_code=?').bind(code).first();
    await audit(env,request,user,'class.update','class',code,before,after);
    return json({ok:true,class:normalizeClass(after)});
  }
  if(path==='/timetable'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1 ORDER BY day,slot,start_time,teacher').all();
    return json({ok:true,sessions:ownSessionRows(user,rows.results||[]).map(normalizeSession)});
  }
  if(path==='/timetable/session'&&(request.method==='PUT'||request.method==='POST'||request.method==='DELETE')){
    if(!canAdmin(user))return err('Only administrators can edit the timetable.',403);
    const b=(await request.json().catch(()=>({})))||{},id=clean(b.id,100);
    if(!id)return err('id required');
    const before=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
    if(request.method==='DELETE'){
      if(!before)return err('session not found',404);
      await env.DB.prepare('UPDATE timetable_sessions SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(id).run();
      await audit(env,request,user,'timetable.session.delete','timetable_session',id,before,{...before,active:0});
      return json({ok:true});
    }
    const result=await upsertTimetableSession(env,b);
    if(!result.ok)return err(result.error);
    await audit(env,request,user,result.before?'timetable.session.update':'timetable.session.create','timetable_session',id,result.before,result.after);
    return json({ok:true,session:normalizeSession(result.after)});
  }
  if(path==='/students'&&request.method==='GET'){
    if(isTeacher(user))return err('Teacher roster access is not available',403);
    const code=url.searchParams.get('classCode')||'';
    const rows=code
      ?await env.DB.prepare('SELECT * FROM students WHERE class_code=? ORDER BY active DESC,name').bind(code).all()
      :await env.DB.prepare('SELECT * FROM students ORDER BY class_code,active DESC,name').all();
    return json({ok:true,students:rows.results||[]});
  }
  if(path==='/students'&&request.method==='POST'){
    if(!canRosterWrite(user))return err('Your role does not allow adding students.',403);
    const b=await request.json().catch(()=>({}));
    const r=await upsertStudent(env,request,user,b);
    return r.ok?json(r):err(r.error||'invalid student');
  }
  if(path==='/students'&&request.method==='DELETE'){
    if(!canRosterWrite(user))return err('Your role does not allow deleting students.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.id,100);
    const before=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
    if(!before)return err('student not found',404);
    // Soft delete: deactivate so attendance history stays intact.
    const r=await upsertStudent(env,request,user,{...before,classCode:before.class_code,active:false});
    await audit(env,request,user,'student.deactivate','student',id,before,r.student);
    return json({ok:true,student:r.student,classStudents:r.classStudents});
  }
  if(path==='/students/import'&&request.method==='POST'){
    if(!canRosterWrite(user))return err('Your role does not allow importing students.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.classCode,50);
    let list=Array.isArray(b.students)?b.students:[];
    if(!list.length&&typeof b.text==='string')
      list=b.text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
        const parts=line.split(/[,;\t]/).map(x=>x.trim());
        return parts.length>=4?{name:parts[0],fatherName:parts[1],phone:parts[2],note:parts.slice(3).join(', ')}:{name:parts[0]||'',phone:parts[1]||'',note:parts[2]||''};});
    if(!code||!list.length||list.length>1000)return err('classCode and students required');
    let added=0,duplicates=0,invalid=0;
    for(const item of list){
      const name=clean(item&&item.name,120);
      if(!name){invalid++;continue}
      const r=await upsertStudent(env,request,user,{classCode:code,name,fatherName:item.fatherName,phone:item.phone,joinedDate:item.joinedDate,note:item.note});
      if(!r.ok)invalid++;else if(r.duplicate)duplicates++;else added++;
    }
    const classStudents=await syncClassStudentCount(env,code);
    await audit(env,request,user,'student.import','class',code,null,{added,duplicates,invalid,classStudents});
    return json({ok:true,added,duplicates,invalid,classStudents});
  }
  if(path==='/student-attendance'&&request.method==='GET'){
    if(isTeacher(user))return err('Student attendance access is not available for teachers',403);
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'',sessionId=url.searchParams.get('sessionId')||'';
    let rows;
    if(validDate(date)&&sessionId)rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? ORDER BY student_id').bind(date,sessionId).all();
    else if(validDate(date))rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? ORDER BY session_id,student_id').bind(date).all();
    else if(validMonth(month))rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE substr(date,1,7)=? ORDER BY date,session_id,student_id').bind(month).all();
    else return err('date or month required');
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/student-report'&&request.method==='GET'){
    if(isTeacher(user))return err('Student report access is not available for teachers',403);
    const month=url.searchParams.get('month')||'';
    if(!validMonth(month))return err('month required');
    const rows=await env.DB.prepare(`SELECT s.id student_id,s.class_code,s.name,s.active,
      sum(CASE WHEN a.status='present' THEN 1 ELSE 0 END) present,
      sum(CASE WHEN a.status='late' THEN 1 ELSE 0 END) late,
      sum(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) absent,
      sum(CASE WHEN a.status='leave' THEN 1 ELSE 0 END) leave_count,
      count(a.status) marked
      FROM students s LEFT JOIN student_attendance a ON a.student_id=s.id AND substr(a.date,1,7)=? AND a.status<>''
      GROUP BY s.id ORDER BY s.class_code,s.name`).bind(month).all();
    return json({ok:true,month,rows:rows.results||[]});
  }
  if(path==='/teachers'&&request.method==='GET'){
    const rows=await env.DB.prepare(`SELECT t.*,
      (SELECT count(*) FROM timetable_sessions s WHERE s.active=1 AND (s.teacher_id=t.id OR s.teacher=t.name)) sessions_per_week,
      (SELECT count(DISTINCT s.class_code) FROM timetable_sessions s WHERE s.active=1 AND (s.teacher_id=t.id OR s.teacher=t.name)) classes
      FROM teachers t ORDER BY t.active DESC,t.name`).all();
    const teachers=isTeacher(user)?(rows.results||[]).filter(t=>user.teacher_id?t.id===user.teacher_id:t.name===user.name):rows.results||[];
    return json({ok:true,teachers});
  }
  if(path==='/teachers'&&request.method==='POST'){
    if(!canAdmin(user))return err('Only administrators can edit teacher profiles.',403);
    const b=await request.json().catch(()=>({}));
    const r=await upsertTeacher(env,request,user,b);
    return r.ok?json(r):err(r.error||'invalid teacher');
  }
  if(path==='/export'&&request.method==='GET'){
    if(!canAdmin(user))return err('Administrators only.',403);
    const format=url.searchParams.get('format')||'json';
    const [users,sessions,attendance,auditRows,classMeta,students,studentAttendance,teachers]=await Promise.all([
      env.DB.prepare('SELECT * FROM users').all(),env.DB.prepare('SELECT * FROM timetable_sessions').all(),
      env.DB.prepare('SELECT * FROM attendance ORDER BY date,session_id').all(),env.DB.prepare('SELECT * FROM audit_log ORDER BY id').all(),env.DB.prepare('SELECT * FROM class_meta').all(),env.DB.prepare('SELECT * FROM students ORDER BY class_code,name').all(),env.DB.prepare('SELECT * FROM student_attendance ORDER BY date,session_id,student_id').all(),env.DB.prepare('SELECT * FROM teachers ORDER BY name').all()]);
    const data={exportedAt:now(),exportedBy:user.email,users:users.results,sessions:(sessions.results||[]).map(normalizeSession),attendance:attendance.results,audit:(auditRows.results||[]).map(normalizeAudit),classMeta:(classMeta.results||[]).map(normalizeClass),students:students.results,studentAttendance:studentAttendance.results,teachers:teachers.results};
    await env.DB.prepare('INSERT INTO backups(created_by,kind,rows_count,note) VALUES(?,?,?,?)').bind(user.email,format,attendance.results.length,'manual export').run();
    await audit(env,request,user,'backup.export','backup',format,null,{rows:attendance.results.length});
    if(format==='student-csv'){
      const cols=['date','session_id','student_id','status','note','version','updated_by','updated_at'];
      const text=[cols.join(','),...studentAttendance.results.map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n');
      return new Response('\ufeff'+text,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="student-attendance-backup.csv"'}});
    }
    if(format==='csv'){
      const cols=['date','session_id','status','actual_start','actual_end','substitute','note','version','updated_by','updated_at'];
      const text=[cols.join(','),...attendance.results.map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n');
      return new Response('\ufeff'+text,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="attendance-backup.csv"'}});
    }
    return new Response(JSON.stringify(data,null,2),{headers:{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="attendance-backup.json"'}});
  }
  if(path==='/timetable'&&request.method==='POST'){
    if(!canAdmin(user))return err('Administrators only.',403);
    const b=await request.json().catch(()=>({})),sessions=Array.isArray(b.sessions)?b.sessions:[];
    if(!sessions.length||sessions.length>2000)return err('sessions required');
    for(let i=0;i<sessions.length;i++){
      const result=await upsertTimetableSession(env,sessions[i]);
      if(!result.ok)return err(`session ${i+1}: ${result.error}`);
      await audit(env,request,user,result.before?'timetable.session.update':'timetable.session.create','timetable_session',clean(sessions[i].id,100),result.before,result.after);
    }
    await audit(env,request,user,'timetable.import','timetable','sessions',null,{count:sessions.length});
    return json({ok:true,count:sessions.length});
  }

  // ===== AMS v1 (independent; no finance) =====
  if(path==='/ams/dashboard'&&request.method==='GET'){
    const date=validDate(url.searchParams.get('date')||'')?url.searchParams.get('date'):new Date().toISOString().slice(0,10);
    if(isTeacher(user)){
      const timetable=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1').all();
      const own=(timetable.results||[]).filter(session=>teacherOwn(user,session));
      const ids=new Set(own.map(session=>session.id)),classCodes=new Set(own.map(session=>session.class_code));
      const classes=await env.DB.prepare('SELECT * FROM classes').all();
      const ownClasses=(classes.results||[]).filter(item=>classCodes.has(item.code));
      const countBy=(rows,key)=>Object.entries(rows.reduce((map,row)=>{map[row[key]]=(map[row[key]]||0)+1;return map},{})).map(([status,n])=>({status,n}));
      const attendance=await env.DB.prepare('SELECT * FROM attendance WHERE date=?').bind(date).all();
      const states=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=?').bind(date).all();
      const teachers=await env.DB.prepare('SELECT * FROM teachers WHERE active=1').all();
      const ownTeachers=(teachers.results||[]).filter(t=>user.teacher_id?t.id===user.teacher_id:t.name===user.name);
      return json({ok:true,date,classes:countBy(ownClasses,'status'),activeStudents:0,activeTeachers:ownTeachers.length,
        formedSessionsPerWeek:own.filter(session=>session.formed).length,
        teacherAttendanceToday:countBy((attendance.results||[]).filter(row=>ids.has(row.session_id)),'status'),
        studentAttendanceToday:[],sessionStatesToday:countBy((states.results||[]).filter(row=>ids.has(row.session_id)),'state')});
    }
    const [cls,stu,tch,sess,att,stuAtt,states]=await Promise.all([
      env.DB.prepare("SELECT status,count(*) n FROM classes GROUP BY status").all(),
      env.DB.prepare("SELECT count(*) n FROM students WHERE active=1").first(),
      env.DB.prepare("SELECT count(*) n FROM teachers WHERE active=1").first(),
      env.DB.prepare("SELECT count(*) n FROM timetable_sessions WHERE active=1 AND formed=1").first(),
      env.DB.prepare("SELECT status,count(*) n FROM attendance WHERE date=? GROUP BY status").bind(date).all(),
      env.DB.prepare("SELECT status,count(*) n FROM student_attendance WHERE date=? GROUP BY status").bind(date).all(),
      env.DB.prepare("SELECT state,count(*) n FROM class_sessions WHERE date=? GROUP BY state").bind(date).all()]);
    return json({ok:true,date,classes:cls.results,activeStudents:stu.n,activeTeachers:tch.n,formedSessionsPerWeek:sess.n,
      teacherAttendanceToday:att.results,studentAttendanceToday:stuAtt.results,sessionStatesToday:states.results});
  }
  if(path==='/ams/classes'&&request.method==='GET'){
    const rows=await env.DB.prepare(`SELECT c.*,(SELECT count(*) FROM students s WHERE s.class_code=c.code AND s.active=1) roster,
      (SELECT count(*) FROM students s WHERE s.class_code=c.code) roster_total,
      (SELECT students FROM class_meta cm WHERE cm.class_code=c.code) meta_students,
      (SELECT count(DISTINCT teacher) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) teachers,
      (SELECT count(*) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) sessions_per_week
      FROM classes c ORDER BY c.status,c.code`).all();
    let classes=rows.results||[];
    if(isTeacher(user)){
      const timetable=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1').all();
      const codes=new Set((timetable.results||[]).filter(session=>teacherOwn(user,session)).map(session=>session.class_code));
      classes=classes.filter(item=>codes.has(item.code)).map(item=>({...item,roster:null,roster_total:null,meta_students:null}));
    }
    return json({ok:true,classes:classes.map(normalizeClass)});
  }
  if(path==='/ams/classes'&&request.method==='POST'){
    if(!canClassMeta(user))return err('Only administrators, academic coordinators, or office coordinators can edit classes.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.code,50);
    if(!code)return err('code required');
    const before=await env.DB.prepare('SELECT * FROM classes WHERE code=?').bind(code).first();
    const program=clean(b.program,100)||before?.program||'',level=clean(b.level,100)||before?.level||'';
    const section=normalizeSection(b.section===undefined?(before?.section||''):b.section);
    const status=b.status===undefined?(before?.status||'not_formed'):b.status;
    const startDate=b.startDate===undefined?(before?.start_date||''):clean(b.startDate,10),endDate=b.endDate===undefined?(before?.end_date||''):clean(b.endDate,10);
    const cap=b.capacity===undefined?(before?.capacity??null):(b.capacity===null||b.capacity===''?null:Number(b.capacity));
    if(!program||!level||!['formed','not_formed','closed'].includes(status)||(startDate&&!validDate(startDate))||(endDate&&!validDate(endDate))||(startDate&&endDate&&startDate>endDate))return err('invalid class data');
    if(cap!==null&&(!Number.isInteger(cap)||cap<0||cap>500))return err('invalid capacity');
    await env.DB.prepare(`INSERT INTO classes(code,program,level,book,section,room,capacity,status,start_date,end_date,note,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(code) DO UPDATE SET program=excluded.program,level=excluded.level,
      book=excluded.book,section=excluded.section,room=excluded.room,capacity=excluded.capacity,status=excluded.status,
      start_date=excluded.start_date,end_date=excluded.end_date,note=excluded.note,version=classes.version+1,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(code,program,level,b.book===undefined?(before?.book||''):clean(b.book,150),section,b.room===undefined?(before?.room||''):clean(b.room,30),cap,status,startDate,endDate,b.note===undefined?(before?.note||''):clean(b.note,500),user.email).run();
    await env.DB.prepare('INSERT INTO class_meta(class_code,formed,updated_by) VALUES(?,?,?) ON CONFLICT(class_code) DO UPDATE SET formed=excluded.formed,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP')
      .bind(code,status==='formed'?1:0,user.email).run();
    await env.DB.prepare('UPDATE timetable_sessions SET formed=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(status==='formed'?1:0,code).run();
    const after=await env.DB.prepare('SELECT * FROM classes WHERE code=?').bind(code).first();
    await audit(env,request,user,before?'class.ams.update':'class.ams.create','class',code,before,after);
    return json({ok:true,class:normalizeClass(after)});
  }
  if(path==='/ams/students/move'&&request.method==='POST'){
    if(!canAcademic(user))return err('Only administrators or academic coordinators can perform this operation.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.studentId,100),to=clean(b.toClass,50);
    const kind=['transfer','promote','status'].includes(b.kind)?b.kind:'transfer';
    const stu=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
    if(!stu)return err('student not found',404);
    if(kind!=='status'){
      const known=await env.DB.prepare('SELECT code FROM classes WHERE code=?').bind(to).first();
      if(!known)return err('target class not found');
    }
    const newStatus=clean(b.status,30)||stu.status||'active';
    await env.DB.prepare('UPDATE students SET class_code=?,status=?,active=?,version=version+1,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .bind(kind==='status'?stu.class_code:to,newStatus,newStatus==='active'?1:0,user.email,id).run();
    await env.DB.prepare('INSERT INTO student_history(student_id,kind,from_class,to_class,detail,actor_email) VALUES(?,?,?,?,?,?)')
      .bind(id,kind,stu.class_code,kind==='status'?stu.class_code:to,clean(b.detail,500),user.email).run();
    await syncClassStudentCount(env,stu.class_code); if(to&&to!==stu.class_code)await syncClassStudentCount(env,to);
    const after=await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first();
    await audit(env,request,user,'student.'+kind,'student',id,stu,after);
    return json({ok:true,student:after});
  }
  if(path==='/ams/students/history'&&request.method==='GET'){
    if(isTeacher(user))return err('Student history access is not available for teachers',403);
    const id=url.searchParams.get('studentId')||'';
    const rows=id?await env.DB.prepare('SELECT * FROM student_history WHERE student_id=? ORDER BY id DESC').bind(id).all()
      :await env.DB.prepare('SELECT * FROM student_history ORDER BY id DESC LIMIT 200').all();
    return json({ok:true,history:rows.results||[]});
  }
  if(path==='/ams/sessions'&&request.method==='GET'){
    const date=url.searchParams.get('date')||'';
    if(!validDate(date))return err('date required');
    const rows=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? ORDER BY session_id').bind(date).all();
    const records=await ownRecordRows(env,user,rows.results||[]);
    return json({ok:true,records});
  }
  if(path==='/ams/sessions'&&request.method==='POST'){
    if(!canWrite(user))return err('Your role does not allow this operation.',403);
    const b=await request.json().catch(()=>({})),date=clean(b.date,10),sid=clean(b.sessionId,100);
    const state=['held','cancelled','incomplete','makeup'].includes(b.state)?b.state:'held';
    if(!validDate(date)||!sid)return err('date and sessionId required');
    const sess=await env.DB.prepare('SELECT id,teacher_id,teacher FROM timetable_sessions WHERE id=? AND active=1').bind(sid).first();
    if(!sess)return err('session not found',404);
    if(!teacherOwn(user,sess))return err('Teachers can access only their own sessions',403);
    const before=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? AND session_id=?').bind(date,sid).first();
    const baseVersion=Number(b.baseVersion??0);
    if(!validBaseVersion(baseVersion)||(before?before.version!==baseVersion:baseVersion!==0))
      return err('session state version conflict',409);
    await env.DB.prepare(`INSERT INTO class_sessions(date,session_id,state,actual_teacher,topic,note,version,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(date,session_id) DO UPDATE SET state=excluded.state,
      actual_teacher=excluded.actual_teacher,topic=excluded.topic,note=excluded.note,version=excluded.version,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(date,sid,state,clean(b.actualTeacher,100),clean(b.topic,300),clean(b.note,500),(before?.version||0)+1,user.email).run();
    const after=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? AND session_id=?').bind(date,sid).first();
    await audit(env,request,user,'session.state','class_session',date+'|'+sid,before,after);
    return json({ok:true,record:after});
  }
  if(path==='/ams/teacher-leave'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM teacher_leave ORDER BY from_date DESC LIMIT 200').all();
    const leave=isTeacher(user)?(rows.results||[]).filter(item=>user.teacher_id?item.teacher_id===user.teacher_id:item.teacher_name===user.name):rows.results||[];
    return json({ok:true,leave});
  }
  if(path==='/ams/teacher-leave'&&request.method==='POST'){
    if(!canAcademic(user))return err('Only administrators or academic coordinators can perform this operation.',403);
    const b=await request.json().catch(()=>({}));
    const teacherId=clean(b.teacherId,100),teacher=await env.DB.prepare('SELECT id,name FROM teachers WHERE id=?').bind(teacherId).first();
    if(!teacher)return err('teacher not found',404);
    const fromDate=clean(b.fromDate,10),toDate=clean(b.toDate,10);
    if(!validDate(fromDate)||!validDate(toDate)||fromDate>toDate)return err('invalid leave');
    const r=await env.DB.prepare('INSERT INTO teacher_leave(teacher_id,teacher_name,from_date,to_date,kind,reason,approved_by,created_by) VALUES(?,?,?,?,?,?,?,?)')
      .bind(teacher.id,teacher.name,fromDate,toDate,clean(b.kind,30)||'leave',clean(b.reason,500),user.email,user.email).run();
    await audit(env,request,user,'teacher.leave','teacher',clean(b.teacherId,100),null,b);
    return json({ok:true,id:r.meta?.last_row_id});
  }
  if(path==='/ams/conflicts'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1 AND formed=1 ORDER BY day,start_time').all();
    const list=ownSessionRows(user,rows.results||[]),conflicts=[];
    const overlap=(a,b)=>a.day===b.day&&a.start_time<b.end_time&&b.start_time<a.end_time;
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j]; if(!overlap(a,b))continue;
      if(a.teacher&&a.teacher===b.teacher)conflicts.push({kind:'teacher',day:a.day,teacher:a.teacher,a:a.id,b:b.id,classA:a.class_code,classB:b.class_code,time:a.start_time+'-'+a.end_time+' / '+b.start_time+'-'+b.end_time});
      if(a.room&&a.room===b.room)conflicts.push({kind:'room',day:a.day,room:a.room,a:a.id,b:b.id,classA:a.class_code,classB:b.class_code,time:a.start_time+'-'+a.end_time+' / '+b.start_time+'-'+b.end_time});
    }
    return json({ok:true,scope:'formed classes only',conflicts});
  }
  if(path==='/ams/report/teacher'&&request.method==='GET'){
    const month=url.searchParams.get('month')||'';
    if(!validMonth(month))return err('month required');
    const rows=await env.DB.prepare(`SELECT s.teacher,s.teacher_id,
      sum(CASE WHEN a.status='present' THEN 1 ELSE 0 END) present,
      sum(CASE WHEN a.status='late' THEN 1 ELSE 0 END) late,
      sum(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) absent,
      sum(CASE WHEN a.status='leave' THEN 1 ELSE 0 END) leave_count,
      count(a.status) marked,
      sum(CASE WHEN a.status IN ('present','late') AND a.actual_start GLOB '[0-9][0-9]:[0-5][0-9]'
        AND s.start_time GLOB '[0-9][0-9]:[0-5][0-9]'
        AND CAST(substr(a.actual_start,1,2) AS INTEGER)<24 AND CAST(substr(s.start_time,1,2) AS INTEGER)<24
        AND a.actual_start>s.start_time
        THEN CAST(strftime('%s','2000-01-01 '||a.actual_start) AS INTEGER)-CAST(strftime('%s','2000-01-01 '||s.start_time) AS INTEGER) ELSE 0 END) / 60 late_minutes
      FROM timetable_sessions s LEFT JOIN attendance a ON a.session_id=s.id AND substr(a.date,1,7)=? AND a.status<>''
      WHERE s.active=1 GROUP BY s.teacher,s.teacher_id ORDER BY s.teacher`).bind(month).all();
    const reportRows=isTeacher(user)?(rows.results||[]).filter(row=>teacherOwn(user,{teacher_id:row.teacher_id,teacher:row.teacher})):rows.results||[];
    if(url.searchParams.get('format')==='csv'){
      const cols=['teacher','present','late','absent','leave_count','marked','late_minutes'];
      const text=[cols.join(','),...reportRows.map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n');
      return new Response('\ufeff'+text,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="teacher-report-'+month+'.csv"'}});
    }
    return json({ok:true,month,rows:reportRows});
  }
  if(path==='/ams/report/absences'&&request.method==='GET'){
    if(isTeacher(user))return json({ok:true,min:3,alerts:[]});
    const requested=Number(url.searchParams.get('min')||3),min=Number.isInteger(requested)?Math.max(2,Math.min(20,requested)):3;
    const rows=await env.DB.prepare(`SELECT s.id student_id,s.name,s.class_code,a.date,a.status
      FROM student_attendance a JOIN students s ON s.id=a.student_id
      WHERE a.status IN ('absent','present','late','leave') ORDER BY s.id,a.date`).all();
    const byStudent={};
    for(const r of rows.results||[]){(byStudent[r.student_id]??={student_id:r.student_id,name:r.name,class_code:r.class_code,dates:[],streak:0,maxStreak:0});
      const o=byStudent[r.student_id];
      if(r.status==='absent'){o.streak++;o.dates.push(r.date);o.maxStreak=Math.max(o.maxStreak,o.streak)}else{o.streak=0;o.dates=[]}}
    const alerts=Object.values(byStudent).filter(o=>o.maxStreak>=min);
    return json({ok:true,min,alerts});
  }
  return err('not found',404);
}
