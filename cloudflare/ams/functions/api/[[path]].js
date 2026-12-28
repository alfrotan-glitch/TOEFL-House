const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const err=(message,status=400)=>json({ok:false,error:message},status);
const now=()=>new Date().toISOString();
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
const validDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const[y,m,d]=v.split('-').map(Number);const dt=new Date(Date.UTC(y,m-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d};
const validMonth=v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');
const kabulToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kabul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const intParam=(v,def,min,max)=>{const n=Number(v);return Number.isFinite(n)?Math.min(max,Math.max(min,Math.trunc(n))):def};
const validTime=v=>v===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const csvCell=v=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};

// Cloudflare Access JWT verification. On any non-localhost host the API
// fails closed: a valid Cf-Access-Jwt-Assertion (RS256 signature against the
// team JWKS, aud, exp, iss, email claim) is required; the plain
// cf-access-authenticated-user-email header alone is never trusted, because
// it can be spoofed on any hostname not covered by Access (e.g. preview URLs).
const ACCESS_HOSTS=['staff.toeflhouse.com','toefl-house-ams.pages.dev'];
const isLocalHost=h=>['localhost','127.0.0.1','[::1]'].includes(h);
let jwksCache={keys:null,at:0};
const b64urlJson=v=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0))));
const b64urlBytes=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0));
async function accessKeys(env){
  if(jwksCache.keys&&Date.now()-jwksCache.at<3600000)return jwksCache.keys;
  const team=env.ACCESS_TEAM_DOMAIN||'toeflhouse.cloudflareaccess.com';
  const url=env.ACCESS_CERTS_URL||`https://${team}/cdn-cgi/access/certs`;
  const r=await fetch(url); if(!r.ok)throw new Error('access certs '+r.status);
  const j=await r.json(); jwksCache={keys:j.keys||[],at:Date.now()}; return jwksCache.keys;
}
export async function verifyAccessJwt(request,env){
  const token=request.headers.get('cf-access-jwt-assertion')||'';
  const aud=env.ACCESS_AUD||'';
  if(!token||!aud)return null;
  const parts=token.split('.'); if(parts.length!==3)return null;
  let header,payload;
  try{header=b64urlJson(parts[0]);payload=b64urlJson(parts[1])}catch{return null}
  if(header.alg!=='RS256'||!header.kid)return null;
  const team=env.ACCESS_TEAM_DOMAIN||'toeflhouse.cloudflareaccess.com';
  if(payload.iss!==`https://${team}`)return null;
  const auds=Array.isArray(payload.aud)?payload.aud:[payload.aud];
  if(!auds.includes(aud))return null;
  const nowSec=Math.floor(Date.now()/1000);
  if(!payload.exp||payload.exp<=nowSec-60)return null;
  if(payload.nbf&&payload.nbf>nowSec+60)return null;
  const email=String(payload.email||'').trim().toLowerCase();
  if(!email)return null;
  const headerEmail=(request.headers.get('cf-access-authenticated-user-email')||'').trim().toLowerCase();
  if(headerEmail&&headerEmail!==email)return null;
  let keys; try{keys=await accessKeys(env)}catch{return null}
  let jwk=keys.find(k=>k.kid===header.kid);
  if(!jwk){ // Cloudflare key rotation: refetch JWKS once instead of locking everyone out for the cache hour
    jwksCache={keys:null,at:0};
    try{keys=await accessKeys(env)}catch{return null}
    jwk=keys.find(k=>k.kid===header.kid); if(!jwk)return null;
  }
  try{
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    const ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64urlBytes(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));
    return ok?email:null;
  }catch{return null}
}
export async function getUser(request,env){
  const host=new URL(request.url).hostname;
  let email=null;
  // Local development only. Never set ALLOW_DEV_AUTH in production.
  if(isLocalHost(host)&&env.ALLOW_DEV_AUTH==='1')
    email=(request.headers.get('x-dev-email')||request.headers.get('cf-access-authenticated-user-email')||env.DEV_ADMIN_EMAIL||'').trim().toLowerCase()||null;
  else if(ACCESS_HOSTS.includes(host)||env.ACCESS_AUD)
    email=await verifyAccessJwt(request,env);
  if(!email||!env.DB)return null;
  let user=await env.DB.prepare('SELECT email,name,role,active,teacher_id FROM users WHERE lower(email)=?').bind(email).first();
  const bootstrap=(env.BOOTSTRAP_ADMIN_EMAIL||'').toLowerCase();
  if(!user&&bootstrap&&email===bootstrap){
    await env.DB.prepare("INSERT OR IGNORE INTO users(email,name,role,active) VALUES(?,?, 'admin',1)").bind(email,'مدیر').run();
    user=await env.DB.prepare('SELECT email,name,role,active,teacher_id FROM users WHERE lower(email)=?').bind(email).first();
  }
  if(!user||!user.active)return null;
  return user;
}
const canWrite=u=>u&&['admin','academic','attendance','office','teacher'].includes(u.role);
const canAcademic=u=>u&&['admin','academic'].includes(u.role);
const ROLES=['admin','academic','attendance','teacher','viewer','office'];
const canAdmin=u=>u&&u.role==='admin';
const canRoster=u=>u&&['admin','academic','office'].includes(u.role); // student roster mutations
const canReadPii=u=>u&&['admin','academic','office','attendance','teacher'].includes(u.role); // not viewer
const STUDENT_STATUSES=['active','inactive','graduated','left','suspended'];
const DAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const weekdayOf=date=>DAY_NAMES[new Date(date+'T12:00:00Z').getUTCDay()];
// A session may be marked only on its scheduled weekday, inside its date
// range, for a formed class, and never on Friday -- unless a makeup
// class_sessions record exists for that date+session. Returns error or null.
async function sessionEligibility(env,date,session){
  const makeup=await env.DB.prepare("SELECT state FROM class_sessions WHERE date=? AND session_id=? AND state='makeup'").bind(date,session.id).first();
  if(makeup)return null;
  const wd=weekdayOf(date);
  if(wd==='Fri')return 'Friday is a holiday; attendance cannot be marked';
  if(session.day&&wd!==session.day)return `session is scheduled on ${session.day}, not ${wd}; create a makeup session first`;
  if(session.from_date&&date<session.from_date)return 'date is before the session start date';
  if(session.to_date&&date>session.to_date)return 'date is after the session end date';
  if(!session.formed)return 'class is not formed';
  const cls=await env.DB.prepare('SELECT status FROM classes WHERE code=?').bind(session.class_code).first();
  if(cls&&cls.status!=='formed')return 'class is '+cls.status;
  return null;
}

async function audit(env,request,user,action,entity,entityId,before,after,clientOpId=''){
  await env.DB.prepare('INSERT INTO audit_log(actor_email,action,entity,entity_id,before_json,after_json,client_op_id,ip,user_agent) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(user.email,action,entity,entityId,before?JSON.stringify(before):null,after?JSON.stringify(after):null,clientOpId||null,
      request.headers.get('cf-connecting-ip')||'',request.headers.get('user-agent')||'').run();
}

const PENDING='{"ok":false,"pending":true}';
async function claimOp(env,user,clientOpId){
  const key=user.email+'\n'+clientOpId;
  try{await env.DB.prepare('INSERT INTO sync_ops(client_op_id,actor_email,result_json) VALUES(?,?,?)').bind(key,user.email,PENDING).run();return{key};}
  catch(e){
    const prior=await env.DB.prepare('SELECT result_json,created_at FROM sync_ops WHERE client_op_id=?').bind(key).first();
    if(!prior)throw e;
    if(prior.result_json!==PENDING)return{duplicate:{...JSON.parse(prior.result_json),duplicate:true}};
    const age=Date.now()-Date.parse(String(prior.created_at).replace(' ','T')+'Z');
    if(!(age>120000))return{duplicate:{ok:false,clientOpId,pending:true,error:'operation already in progress; retry shortly'}};
    // Stale claim (crashed worker): reclaim and reprocess once.
    await env.DB.prepare('DELETE FROM sync_ops WHERE client_op_id=? AND result_json=?').bind(key,PENDING).run();
    try{await env.DB.prepare('INSERT INTO sync_ops(client_op_id,actor_email,result_json) VALUES(?,?,?)').bind(key,user.email,PENDING).run();return{key};}
    catch{return{duplicate:{ok:false,clientOpId,pending:true,error:'operation already in progress; retry shortly'}}}
  }
}
async function finishOp(env,key,result){
  if(result&&result.ok)await env.DB.prepare('UPDATE sync_ops SET result_json=? WHERE client_op_id=?').bind(JSON.stringify(result),key).run();
  else await env.DB.prepare('DELETE FROM sync_ops WHERE client_op_id=? AND result_json=?').bind(key,PENDING).run();
  return result;
}
async function withClaim(env,user,op,fn){
  const rawId=op&&op.clientOpId;
  if(typeof rawId!=='string'||!rawId.trim())return{ok:false,error:'clientOpId required'};
  if(rawId.trim().length>100)return{ok:false,clientOpId:rawId.trim().slice(0,100),error:'clientOpId too long (max 100)'};
  const clientOpId=rawId.trim();
  const claim=await claimOp(env,user,clientOpId);
  if(claim.duplicate)return claim.duplicate;
  try{return await finishOp(env,claim.key,await fn(clientOpId));}
  catch(e){await env.DB.prepare('DELETE FROM sync_ops WHERE client_op_id=? AND result_json=?').bind(claim.key,PENDING).run().catch(()=>{});throw e;}
}

async function applyOp(env,request,user,op){return withClaim(env,user,op,async clientOpId=>{
  const date=typeof op.date==='string'?op.date.trim():'',sessionId=clean(op.sessionId,100);
  const status=clean(op.status,20);
  // Validate the RAW time strings: '06:50:30' must be rejected, not truncated.
  const actualStart=typeof op.actualStart==='string'?op.actualStart.trim():'';
  const actualEnd=typeof op.actualEnd==='string'?op.actualEnd.trim():'';
  const substitute=clean(op.substitute,100),note=clean(op.note,500);
  if(!validDate(date)||!sessionId||!['','present','late','absent','leave'].includes(status)||!validTime(actualStart)||!validTime(actualEnd)||(actualStart&&actualEnd&&actualEnd<actualStart))
    return {ok:false,clientOpId,error:'invalid attendance operation'};
  const session=await env.DB.prepare('SELECT id,teacher_id,teacher,day,class_code,formed,from_date,to_date FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
  if(!session)return {ok:false,clientOpId,error:'session not found'};
  if(user.role==='teacher'&&(!user.teacher_id||session.teacher_id!==user.teacher_id))return {ok:false,clientOpId,error:'teacher can mark only own sessions'};
  if(status){const ineligible=await sessionEligibility(env,date,session);
    if(ineligible)return {ok:false,clientOpId,error:ineligible};}
  const before=await env.DB.prepare('SELECT * FROM attendance WHERE date=? AND session_id=?').bind(date,sessionId).first();
  const baseVersion=Number(op.baseVersion||0);
  if(before&&before.version!==baseVersion){
    return {ok:false,clientOpId,conflict:true,error:'version conflict',server:before};
  }
  const after={date,session_id:sessionId,status,actual_start:actualStart,actual_end:actualEnd,substitute,note,
    version:(before?.version||0)+1,updated_by:user.email,updated_at:now()};
  await env.DB.prepare(`INSERT INTO attendance(date,session_id,status,actual_start,actual_end,substitute,note,version,updated_by,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(date,session_id) DO UPDATE SET status=excluded.status,actual_start=excluded.actual_start,
    actual_end=excluded.actual_end,substitute=excluded.substitute,note=excluded.note,version=excluded.version,
    updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(date,sessionId,status,actualStart,actualEnd,substitute,note,after.version,user.email,after.updated_at).run();
  await audit(env,request,user,before?'attendance.update':'attendance.create','attendance',`${date}|${sessionId}`,before,after,clientOpId);
  return {ok:true,clientOpId,record:after};
});}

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
  const classCode=clean(b.classCode,50),name=clean(b.name,120).replace(/\s+/g,' ');
  if(!classCode||!name)return {ok:false,error:'classCode and name required'};
  const known=await env.DB.prepare('SELECT class_code FROM class_meta WHERE class_code=? UNION SELECT code FROM classes WHERE code=?').bind(classCode,classCode).first();
  if(!known)return {ok:false,error:'class not found'};
  let id=clean(b.id,100);
  const before=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
  if(!id){
    const dup=await env.DB.prepare('SELECT * FROM students WHERE class_code=? AND lower(name)=?').bind(classCode,normName(name)).first();
    if(dup)return {ok:true,student:dup,duplicate:true,classStudents:await syncClassStudentCount(env,classCode)};
    id=(globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():'stu-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
  }
  const rawStatus=clean(b.status,30);
  if(rawStatus&&!STUDENT_STATUSES.includes(rawStatus))return {ok:false,error:'invalid student status'};
  const activeGiven=b.active!==undefined&&b.active!==null;
  let status=rawStatus||before?.status||'active';
  let active=status!=='active'?0:(activeGiven?(b.active===false||b.active===0?0:1):(before?before.active:1));
  if(!active&&status==='active')status='inactive';
  const after={id,class_code:classCode,name,father_name:clean(b.fatherName??b.father_name,120),phone:clean(b.phone,40),joined_date:validDate(clean(b.joinedDate??b.joined_date,10))?clean(b.joinedDate??b.joined_date,10):'',note:clean(b.note,500),
    active,version:(before?.version||0)+1,updated_by:user.email,updated_at:now(),
    student_code:clean(b.studentCode??b.student_code,30)||before?.student_code||null,status};
  if(after.student_code){
    const clash=await env.DB.prepare('SELECT id FROM students WHERE student_code=? AND id<>?').bind(after.student_code,id).first();
    if(clash)return {ok:false,error:'student_code already in use'};
  }else{
    const c=await env.DB.prepare("SELECT max(CAST(substr(student_code,4) AS INTEGER)) n FROM students WHERE student_code LIKE 'TH-%'").first();
    after.student_code='TH-'+String((c?.n||0)+1).padStart(4,'0');
  }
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
async function applyStudentOp(env,request,user,op){return withClaim(env,user,op,async clientOpId=>{
  let result;
  if(op.type==='studentUpsert'){
    if(!canRoster(user))return {ok:false,clientOpId,error:'student roster: admin/academic/office only'};
    result=await upsertStudent(env,request,user,op.student||op,clientOpId);
    result={...result,clientOpId};
  }else{
    const date=typeof op.date==='string'?op.date.trim():'',sessionId=clean(op.sessionId,100),studentId=clean(op.studentId,100);
    const status=clean(op.status,20),note=clean(op.note,500);
    if(!validDate(date)||!sessionId||!studentId||!['','present','late','absent','leave'].includes(status))
      return {ok:false,clientOpId,error:'invalid student attendance operation'};
    const session=await env.DB.prepare('SELECT id,class_code,teacher_id,day,formed,from_date,to_date FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
    if(!session)return {ok:false,clientOpId,error:'session not found'};
    if(user.role==='teacher'&&(!user.teacher_id||session.teacher_id!==user.teacher_id))return {ok:false,clientOpId,error:'teacher can mark only own sessions'};
    const student=await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(studentId).first();
    if(!student)return {ok:false,clientOpId,error:'student not found'};
    if(student.class_code!==session.class_code)return {ok:false,clientOpId,error:'student is not in this class'};
    if(status){
      if(!student.active||(student.status&&student.status!=='active'))return {ok:false,clientOpId,error:'student is not active'};
      const ineligible=await sessionEligibility(env,date,session);
      if(ineligible)return {ok:false,clientOpId,error:ineligible};
    }
    const before=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? AND student_id=?').bind(date,sessionId,studentId).first();
    const baseVersion=Number(op.baseVersion||0);
    if(before&&before.version!==baseVersion)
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
  return result;
});}

async function upsertTeacher(env,request,user,b,clientOpId=''){
  const name=clean(b.name,120).replace(/\s+/g,' ');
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

function validateSession(b){
  const id=clean(b&&b.id,100),day=clean(b&&b.day,10),slot=clean(b&&b.slot,10),start=clean(b&&b.start,5),end=clean(b&&b.end,5);
  const students=b.students===null||b.students===''||b.students===undefined?null:Number(b.students);
  const fromDate=clean(b.fromDate,10),toDate=clean(b.toDate,10),mode=clean(b.mode,30)||'regular';
  if(!id||!clean(b.classCode,50)||!clean(b.teacher,100))return null;
  if(!['Sat','Sun','Mon','Tue','Wed','Thu'].includes(day)||!/^S00[1-7]$/.test(slot)||!start||!end||!validTime(start)||!validTime(end)||start>=end)return null;
  if(students!==null&&(!Number.isInteger(students)||students<0||students>500))return null;
  if((fromDate&&!validDate(fromDate))||(toDate&&!validDate(toDate))||(fromDate&&toDate&&fromDate>toDate))return null;
  if(!['regular','intensive','custom','online'].includes(mode))return null;
  return{id,lessonId:clean(b.lessonId,100),day,slot,teacher:clean(b.teacher,100),teacherId:clean(b.teacherId,100),
    classCode:clean(b.classCode,50),section:clean(b.section,30),program:clean(b.program,100),level:clean(b.level,100),
    skill:clean(b.skill,150),room:clean(b.room,30),start,end,mode,formed:b.formed?1:0,students,fromDate,toDate};
}
const SESSION_SQL=`INSERT INTO timetable_sessions(id,lesson_id,day,slot,teacher,teacher_id,class_code,section,program,level,skill,room,start_time,end_time,mode,formed,students,from_date,to_date,active,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET lesson_id=excluded.lesson_id,day=excluded.day,slot=excluded.slot,teacher=excluded.teacher,teacher_id=excluded.teacher_id,class_code=excluded.class_code,section=excluded.section,program=excluded.program,level=excluded.level,skill=excluded.skill,room=excluded.room,start_time=excluded.start_time,end_time=excluded.end_time,mode=excluded.mode,formed=excluded.formed,students=excluded.students,from_date=excluded.from_date,to_date=excluded.to_date,active=1,updated_at=CURRENT_TIMESTAMP`;
const sessionStmt=(env,v)=>env.DB.prepare(SESSION_SQL).bind(v.id,v.lessonId,v.day,v.slot,v.teacher,v.teacherId,v.classCode,v.section,v.program,v.level,v.skill,v.room,v.start,v.end,v.mode,v.formed,v.students,v.fromDate,v.toDate);

export async function onRequest(context){
  try{
    const {request}=context;
    if(!['GET','HEAD','OPTIONS'].includes(request.method)){
      const origin=request.headers.get('origin');
      if(origin&&new URL(origin).host!==new URL(request.url).host)return err('cross-origin request rejected',403);
    }
    return await handleRequest(context);
  }catch(e){console.error('AMS API error',e&&e.message);return err('internal error',500);}
}
async function handleRequest(context){
  const {request,env,params}=context;
  const url=new URL(request.url);
  // Preview/hash deployment hostnames are never served, even if an old
  // deployment is still reachable: only the Access-protected hostnames.
  if(!isLocalHost(url.hostname)&&!ACCESS_HOSTS.includes(url.hostname))
    return err('forbidden host',403);
  const path='/'+(Array.isArray(params.path)?params.path.join('/'):params.path||'');
  const user=await getUser(request,env);
  if(!user)return err('ورود مجاز نیست. ابتدا با Cloudflare Access وارد شوید و ایمیل شما باید در فهرست کاربران باشد.',401);
  if(!env.DB)return err('D1 binding DB is not configured',503);

  if(path==='/me'&&request.method==='GET')return json({ok:true,user,serverTime:now()});
  if(path==='/attendance'&&request.method==='GET'){
    if(!canReadPii(user))return err('اجازه ندارید.',403);
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'';
    let rows;
    const own=user.role==='teacher'?(user.teacher_id||'__no_teacher__') :null;
    if(validDate(date))rows=own!==null
      ?await env.DB.prepare('SELECT a.* FROM attendance a JOIN timetable_sessions s ON s.id=a.session_id WHERE a.date=? AND s.teacher_id=? ORDER BY a.session_id').bind(date,own).all()
      :await env.DB.prepare('SELECT * FROM attendance WHERE date=? ORDER BY session_id').bind(date).all();
    else if(validMonth(month))rows=own!==null
      ?await env.DB.prepare('SELECT a.* FROM attendance a JOIN timetable_sessions s ON s.id=a.session_id WHERE substr(a.date,1,7)=? AND s.teacher_id=? ORDER BY a.date,a.session_id').bind(month,own).all()
      :await env.DB.prepare('SELECT * FROM attendance WHERE substr(date,1,7)=? ORDER BY date,session_id').bind(month).all();
    else return err('date or month required');
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/sync'&&request.method==='POST'){
    if(!canWrite(user))return err('نقش شما اجازهٔ ثبت حاضری ندارد.',403);
    const body=await request.json().catch(()=>null);
    if(!body||!Array.isArray(body.ops))return err('ops must be an array');
    const truncated=body.ops.length>500;
    const ops=body.ops.slice(0,500);
    const results=[];
    for(const op of ops){
      try{
        if(!op||typeof op!=='object'){results.push({ok:false,error:'invalid operation'});continue}
        if(op.type==='teacherUpsert'){
          if(!canAdmin(user)){results.push({ok:false,clientOpId:clean(op.clientOpId,100),error:'teacher profiles: admin only'});continue}
          results.push(await withClaim(env,user,op,async cid=>({...(await upsertTeacher(env,request,user,op.teacher||op,cid)),clientOpId:cid})));
        }else results.push((op.type==='student'||op.type==='studentUpsert')?await applyStudentOp(env,request,user,op):await applyOp(env,request,user,op));
      }catch(e){console.error('sync op failed',e&&e.message);results.push({ok:false,clientOpId:clean(op&&op.clientOpId,100),error:'operation failed'});}
    }
    return json({ok:!truncated&&results.every(r=>r.ok),truncated,remaining:truncated?body.ops.length-500:0,results,serverTime:now()});
  }
  if(path==='/users'&&request.method==='GET'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const rows=await env.DB.prepare('SELECT email,name,role,active,teacher_id,created_at,updated_at FROM users ORDER BY role,email').all();
    return json({ok:true,users:rows.results||[]});
  }
  if(path==='/users'&&request.method==='POST'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const b=await request.json().catch(()=>({})),email=clean(b.email,200).toLowerCase(),role=clean(b.role,20),active=(b.active===false||b.active===0)?0:1;
    const teacherId=clean(b.teacherId??b.teacher_id,100)||null;
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||!ROLES.includes(role))return err('invalid user');
    if(role==='teacher'&&!teacherId)return err('teacher role requires teacherId');
    if(teacherId&&!await env.DB.prepare('SELECT id FROM teachers WHERE id=?').bind(teacherId).first())return err('teacher not found');
    const before=await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    const name=clean(b.name,100)||before?.name||'';
    if(before&&before.role==='admin'&&before.active&&(role!=='admin'||!active)){
      if(email===user.email)return err('you cannot demote or deactivate yourself');
      const admins=await env.DB.prepare("SELECT count(*) n FROM users WHERE role='admin' AND active=1").first();
      if(!admins||admins.n<=1)return err('cannot remove the last active admin');
    }
    await env.DB.prepare(`INSERT INTO users(email,name,role,active,teacher_id,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role,active=excluded.active,teacher_id=excluded.teacher_id,updated_at=CURRENT_TIMESTAMP`).bind(email,name,role,active,teacherId).run();
    const after=await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    await audit(env,request,user,'user.upsert','user',email,before,after);
    return json({ok:true,user:after});
  }
  if(path==='/audit'&&request.method==='GET'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const limit=intParam(url.searchParams.get('limit'),100,1,500);
    const rows=await env.DB.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit).all();
    return json({ok:true,audit:rows.results||[]});
  }

  if(path==='/classes'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM class_meta ORDER BY class_code').all();
    return json({ok:true,classes:rows.results||[]});
  }
  if(path==='/classes'&&request.method==='PUT'){
    if(!canRoster(user))return err('نقش شما اجازهٔ اصلاح صنف ندارد.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.classCode,50);
    // Partial update: omitted fields keep their existing values.
    const studentsGiven=!(b.students===undefined);
    const students=!studentsGiven||b.students===null||b.students===''?null:Number(b.students);
    if(!code||(students!==null&&(!Number.isInteger(students)||students<0||students>500)))return err('invalid class');
    const before=await env.DB.prepare('SELECT * FROM class_meta WHERE class_code=?').bind(code).first();
    const classRow=await env.DB.prepare('SELECT code,status FROM classes WHERE code=?').bind(code).first();
    if(!before&&!classRow)return err('class not found',404);
    const closed=classRow&&classRow.status==='closed';
    const formedGiven=b.formed!==undefined;
    if(closed&&formedGiven&&b.formed)return err('class is closed; reopen it via AMS classes first');
    const formed=closed?0:(formedGiven?(b.formed?1:0):(before?before.formed:(classRow&&classRow.status==='formed'?1:0)));
    const note=b.note!==undefined?clean(b.note,500):(before?.note||'');
    const roster=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=? AND active=1').bind(code).first();
    const rosterTotal=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=?').bind(code).first();
    const effectiveStudents=rosterTotal&&rosterTotal.n?roster.n:(studentsGiven?students:(before?before.students:null));
    await env.DB.prepare(`INSERT INTO class_meta(class_code,formed,students,note,version,updated_by,updated_at) VALUES(?,?,?,?,1,?,CURRENT_TIMESTAMP)
      ON CONFLICT(class_code) DO UPDATE SET formed=excluded.formed,students=excluded.students,note=excluded.note,version=class_meta.version+1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(code,formed,effectiveStudents,note,user.email).run();
    await env.DB.prepare('UPDATE timetable_sessions SET formed=?,students=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(formed,effectiveStudents,code).run();
    if(classRow&&!closed&&formedGiven)
      await env.DB.prepare('UPDATE classes SET status=?,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE code=?').bind(formed?'formed':'not_formed',user.email,code).run();
    const after=await env.DB.prepare('SELECT * FROM class_meta WHERE class_code=?').bind(code).first();
    await audit(env,request,user,'class.update','class',code,before,after);
    return json({ok:true,class:after});
  }
  if(path==='/timetable'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1 ORDER BY day,slot,start_time,teacher').all();
    return json({ok:true,sessions:rows.results||[]});
  }
  if(path==='/timetable/session'&&(request.method==='PUT'||request.method==='POST'||request.method==='DELETE')){
    if(!canAdmin(user))return err('ویرایش تایم‌تیبل فقط برای مدیر است.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.id,100);
    if(!id)return err('id required');
    const before=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
    if(request.method==='DELETE'){
      if(!before)return err('session not found',404);
      await env.DB.prepare('UPDATE timetable_sessions SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(id).run();
      await audit(env,request,user,'timetable.session.delete','timetable_session',id,before,{...before,active:0});
      return json({ok:true});
    }
    const v=validateSession(b);
    if(!v)return err('invalid session');
    await sessionStmt(env,v).run();
    const after=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
    await audit(env,request,user,before?'timetable.session.update':'timetable.session.create','timetable_session',id,before,after);
    return json({ok:true,session:after});
  }
  if(path==='/students'&&request.method==='GET'){
    if(!canReadPii(user))return err('اجازه ندارید.',403);
    const code=url.searchParams.get('classCode')||'';
    const rows=user.role==='teacher'
      ?await env.DB.prepare(`SELECT * FROM students WHERE class_code IN
          (SELECT DISTINCT class_code FROM timetable_sessions WHERE active=1 AND teacher_id=?)
          ${'AND (?=\'\' OR class_code=?)'} ORDER BY class_code,active DESC,name`).bind(user.teacher_id||'__no_teacher__',code,code).all()
      :code
      ?await env.DB.prepare('SELECT * FROM students WHERE class_code=? ORDER BY active DESC,name').bind(code).all()
      :await env.DB.prepare('SELECT * FROM students ORDER BY class_code,active DESC,name').all();
    return json({ok:true,students:rows.results||[]});
  }
  if(path==='/students'&&request.method==='POST'){
    if(!canRoster(user))return err('نقش شما اجازهٔ ثبت شاگرد ندارد.',403);
    const b=await request.json().catch(()=>({}));
    const r=await upsertStudent(env,request,user,b);
    return r.ok?json(r):err(r.error||'invalid student');
  }
  if(path==='/students'&&request.method==='DELETE'){
    if(!canRoster(user))return err('نقش شما اجازهٔ حذف شاگرد ندارد.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.id,100);
    const before=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
    if(!before)return err('student not found',404);
    // Soft delete: deactivate so attendance history stays intact.
    const r=await upsertStudent(env,request,user,{...before,classCode:before.class_code,active:false});
    await audit(env,request,user,'student.deactivate','student',id,before,r.student);
    return json({ok:true,student:r.student,classStudents:r.classStudents});
  }
  if(path==='/students/import'&&request.method==='POST'){
    if(!canRoster(user))return err('نقش شما اجازهٔ واردکردن شاگرد ندارد.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.classCode,50);
    let list=Array.isArray(b.students)?b.students:[];
    if(!list.length&&typeof b.text==='string')
      list=b.text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
        const parts=line.split(/[,\u060c;\t]/).map(x=>x.trim());
        return parts.length>=4?{name:parts[0],fatherName:parts[1],phone:parts[2],note:parts.slice(3).join(', ')}:{name:parts[0]||'',phone:parts[1]||'',note:parts[2]||''};});
    if(typeof b.text==='string'&&b.text.length>200000)return err('import text too large');
    if(!code||!list.length||list.length>1000)return err('classCode and students required');
    if(!await env.DB.prepare('SELECT class_code FROM class_meta WHERE class_code=? UNION SELECT code FROM classes WHERE code=?').bind(code,code).first())return err('class not found',404);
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
    if(!canReadPii(user))return err('اجازه ندارید.',403);
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'',sessionId=url.searchParams.get('sessionId')||'';
    let rows;
    const own=user.role==='teacher'?(user.teacher_id||'__no_teacher__'):null;
    if(validDate(date)&&sessionId)rows=own!==null
      ?await env.DB.prepare('SELECT a.* FROM student_attendance a JOIN timetable_sessions s ON s.id=a.session_id WHERE a.date=? AND a.session_id=? AND s.teacher_id=? ORDER BY a.student_id').bind(date,sessionId,own).all()
      :await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? ORDER BY student_id').bind(date,sessionId).all();
    else if(validDate(date))rows=own!==null
      ?await env.DB.prepare('SELECT a.* FROM student_attendance a JOIN timetable_sessions s ON s.id=a.session_id WHERE a.date=? AND s.teacher_id=? ORDER BY a.session_id,a.student_id').bind(date,own).all()
      :await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? ORDER BY session_id,student_id').bind(date).all();
    else if(validMonth(month))rows=own!==null
      ?await env.DB.prepare('SELECT a.* FROM student_attendance a JOIN timetable_sessions s ON s.id=a.session_id WHERE substr(a.date,1,7)=? AND s.teacher_id=? ORDER BY a.date,a.session_id,a.student_id').bind(month,own).all()
      :await env.DB.prepare('SELECT * FROM student_attendance WHERE substr(date,1,7)=? ORDER BY date,session_id,student_id').bind(month).all();
    else return err('date or month required');
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/student-report'&&request.method==='GET'){
    if(!canReadPii(user)||user.role==='teacher')return err('اجازه ندارید.',403);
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
    if(!canReadPii(user))return err('اجازه ندارید.',403);
    const rows=await env.DB.prepare(`SELECT t.*,
      (SELECT count(*) FROM timetable_sessions s WHERE s.active=1 AND (s.teacher_id=t.id OR s.teacher=t.name)) sessions_per_week,
      (SELECT count(DISTINCT s.class_code) FROM timetable_sessions s WHERE s.active=1 AND (s.teacher_id=t.id OR s.teacher=t.name)) classes
      FROM teachers t WHERE (? IS NULL OR t.id=?) ORDER BY t.active DESC,t.name`)
      .bind(user.role==='teacher'?(user.teacher_id||'__no_teacher__'):null,user.role==='teacher'?(user.teacher_id||'__no_teacher__'):null).all();
    return json({ok:true,teachers:rows.results||[]});
  }
  if(path==='/teachers'&&request.method==='POST'){
    if(!canAdmin(user))return err('ویرایش پروفایل استاد فقط برای مدیر است.',403);
    const b=await request.json().catch(()=>({}));
    const r=await upsertTeacher(env,request,user,b);
    return r.ok?json(r):err(r.error||'invalid teacher');
  }
  if(path==='/export'&&request.method==='GET'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const format=url.searchParams.get('format')||'json';
    if(!['json','csv','student-csv'].includes(format))return err('invalid format');
    const [users,sessions,attendance,auditRows,classMeta,students,studentAttendance,teachers,classes,classSessions,studentHistory,teacherLeave]=await Promise.all([
      env.DB.prepare('SELECT * FROM users').all(),env.DB.prepare('SELECT * FROM timetable_sessions').all(),
      env.DB.prepare('SELECT * FROM attendance ORDER BY date,session_id').all(),env.DB.prepare('SELECT * FROM audit_log ORDER BY id').all(),env.DB.prepare('SELECT * FROM class_meta').all(),env.DB.prepare('SELECT * FROM students ORDER BY class_code,name').all(),env.DB.prepare('SELECT * FROM student_attendance ORDER BY date,session_id,student_id').all(),env.DB.prepare('SELECT * FROM teachers ORDER BY name').all(),
      env.DB.prepare('SELECT * FROM classes ORDER BY code').all(),env.DB.prepare('SELECT * FROM class_sessions ORDER BY date,session_id').all(),
      env.DB.prepare('SELECT * FROM student_history ORDER BY id').all(),env.DB.prepare('SELECT * FROM teacher_leave ORDER BY id').all()]);
    const data={exportedAt:now(),exportedBy:user.email,users:users.results,sessions:sessions.results,attendance:attendance.results,audit:auditRows.results,classMeta:classMeta.results,students:students.results,studentAttendance:studentAttendance.results,teachers:teachers.results,classes:classes.results,classSessions:classSessions.results,studentHistory:studentHistory.results,teacherLeave:teacherLeave.results};
    const totalRows=Object.values(data).filter(Array.isArray).reduce((n,a)=>n+a.length,0);
    await env.DB.prepare('INSERT INTO backups(created_by,kind,rows_count,note) VALUES(?,?,?,?)').bind(user.email,format,totalRows,'manual export').run();
    await audit(env,request,user,'backup.export','backup',format,null,{rows:totalRows});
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
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const b=await request.json().catch(()=>({})),sessions=Array.isArray(b.sessions)?b.sessions:[];
    if(!sessions.length||sessions.length>2000)return err('sessions required');
    const validated=sessions.map(validateSession);
    const bad=validated.findIndex(v=>!v);
    if(bad>=0)return err('invalid session at index '+bad);
    if(new Set(validated.map(v=>v.id)).size!==validated.length)return err('duplicate session id in import');
    for(const v of validated)await sessionStmt(env,v).run();
    await audit(env,request,user,'timetable.import','timetable','sessions',null,{count:sessions.length});
    return json({ok:true,count:sessions.length});
  }

  // ===== AMS v1 (independent; no finance) =====
  if(path==='/ams/dashboard'&&request.method==='GET'){
    const dateParam=url.searchParams.get('date');
    if(dateParam!==null&&!validDate(dateParam))return err('invalid date');
    const date=dateParam||kabulToday();
    const wd=weekdayOf(date);
    // Formed classes only; cleared records (status '') never count.
    const [cls,stu,tch,sess,att,stuAtt,states,expectedRow,markedRow]=await Promise.all([
      env.DB.prepare("SELECT status,count(*) n FROM classes GROUP BY status").all(),
      env.DB.prepare("SELECT count(*) n FROM students WHERE active=1").first(),
      env.DB.prepare("SELECT count(*) n FROM teachers WHERE active=1").first(),
      env.DB.prepare("SELECT count(*) n FROM timetable_sessions WHERE active=1 AND formed=1").first(),
      env.DB.prepare("SELECT a.status,count(*) n FROM attendance a JOIN timetable_sessions s ON s.id=a.session_id AND s.active=1 AND s.formed=1 WHERE a.date=? AND a.status<>'' GROUP BY a.status").bind(date).all(),
      env.DB.prepare("SELECT a.status,count(*) n FROM student_attendance a JOIN timetable_sessions s ON s.id=a.session_id AND s.active=1 AND s.formed=1 WHERE a.date=? AND a.status<>'' GROUP BY a.status").bind(date).all(),
      env.DB.prepare("SELECT cs.state,count(*) n FROM class_sessions cs JOIN timetable_sessions s ON s.id=cs.session_id AND s.active=1 AND s.formed=1 WHERE cs.date=? GROUP BY cs.state").bind(date).all(),
      wd==='Fri'?Promise.resolve({n:0}):env.DB.prepare("SELECT count(*) n FROM timetable_sessions WHERE active=1 AND formed=1 AND day=? AND (from_date='' OR from_date<=?) AND (to_date='' OR to_date>=?)").bind(wd,date,date).first(),
      env.DB.prepare("SELECT count(DISTINCT a.session_id) n FROM attendance a JOIN timetable_sessions s ON s.id=a.session_id AND s.active=1 AND s.formed=1 WHERE a.date=? AND a.status<>''").bind(date).first()]);
    const expected=expectedRow?expectedRow.n:0,marked=markedRow?markedRow.n:0;
    return json({ok:true,date,classes:cls.results,activeStudents:stu.n,activeTeachers:tch.n,formedSessionsPerWeek:sess.n,
      expected,marked,unmarked:Math.max(0,expected-marked),
      teacherAttendanceToday:att.results,studentAttendanceToday:stuAtt.results,sessionStatesToday:states.results});
  }
  if(path==='/ams/classes'&&request.method==='GET'){
    const rows=await env.DB.prepare(`SELECT c.*,(SELECT count(*) FROM students s WHERE s.class_code=c.code AND s.active=1) roster,
      (SELECT count(DISTINCT teacher) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) teachers,
      (SELECT count(*) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) sessions_per_week
      FROM classes c ORDER BY c.status,c.code`).all();
    return json({ok:true,classes:rows.results||[]});
  }
  if(path==='/ams/classes'&&request.method==='POST'){
    if(!canAcademic(user))return err('فقط مدیر/مسئول آموزشی.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.code,50);
    if(!code)return err('code required');
    if(b.status!==undefined&&!['formed','not_formed','closed'].includes(b.status))return err('invalid status');
    const before=await env.DB.prepare('SELECT * FROM classes WHERE code=?').bind(code).first();
    // Partial update: omitted fields keep existing values; a closed class
    // stays closed unless status is explicitly changed.
    const status=b.status!==undefined?b.status:(before?before.status:'not_formed');
    const startDate=b.startDate!==undefined?clean(b.startDate,10):(before?.start_date||'');
    const endDate=b.endDate!==undefined?clean(b.endDate,10):(before?.end_date||'');
    if((startDate&&!validDate(startDate))||(endDate&&!validDate(endDate))||(startDate&&endDate&&startDate>endDate))return err('invalid class dates');
    const cap=b.capacity===undefined?(before?before.capacity:null):(b.capacity===null||b.capacity===''?null:Number(b.capacity));
    if(cap!==null&&(!Number.isInteger(cap)||cap<0||cap>500))return err('invalid capacity');
    const fld=(v,old,max)=>v!==undefined?clean(v,max):(old||'');
    await env.DB.prepare(`INSERT INTO classes(code,program,level,book,section,room,capacity,status,start_date,end_date,note,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(code) DO UPDATE SET program=excluded.program,level=excluded.level,
      book=excluded.book,section=excluded.section,room=excluded.room,capacity=excluded.capacity,status=excluded.status,
      start_date=excluded.start_date,end_date=excluded.end_date,note=excluded.note,version=classes.version+1,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(code,fld(b.program,before?.program,100),fld(b.level,before?.level,100),fld(b.book,before?.book,150),
        fld(b.section,before?.section,30),fld(b.room,before?.room,30),cap,status,
        startDate,endDate,fld(b.note,before?.note,500),user.email).run();
    await env.DB.prepare('INSERT INTO class_meta(class_code,formed,updated_by) VALUES(?,?,?) ON CONFLICT(class_code) DO UPDATE SET formed=excluded.formed,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP')
      .bind(code,status==='formed'?1:0,user.email).run();
    await env.DB.prepare('UPDATE timetable_sessions SET formed=?,updated_at=CURRENT_TIMESTAMP WHERE class_code=?').bind(status==='formed'?1:0,code).run();
    const after=await env.DB.prepare('SELECT * FROM classes WHERE code=?').bind(code).first();
    await audit(env,request,user,before?'class.ams.update':'class.ams.create','class',code,before,after);
    return json({ok:true,class:after});
  }
  if(path==='/ams/students/move'&&request.method==='POST'){
    if(!canAcademic(user))return err('فقط مدیر/مسئول آموزشی.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.studentId,100),to=clean(b.toClass,50);
    if(b.kind!==undefined&&!['transfer','promote','status'].includes(b.kind))return err('invalid kind');
    const kind=b.kind||'transfer';
    const stu=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
    if(!stu)return err('student not found',404);
    let target=null;
    if(kind!=='status'){
      if(!to)return err('toClass required');
      target=await env.DB.prepare('SELECT code,status,capacity FROM classes WHERE code=?').bind(to).first();
      if(!target)return err('target class not found');
      if(target.status==='closed')return err('target class is closed');
    }
    const newStatus=clean(b.status,30)||stu.status||'active';
    if(!STUDENT_STATUSES.includes(newStatus))return err('invalid student status');
    await env.DB.prepare('UPDATE students SET class_code=?,status=?,active=?,version=version+1,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .bind(kind==='status'?stu.class_code:to,newStatus,newStatus==='active'?1:0,user.email,id).run();
    await env.DB.prepare('INSERT INTO student_history(student_id,kind,from_class,to_class,detail,actor_email) VALUES(?,?,?,?,?,?)')
      .bind(id,kind,stu.class_code,kind==='status'?stu.class_code:to,clean(b.detail,500),user.email).run();
    await syncClassStudentCount(env,stu.class_code); if(to&&to!==stu.class_code)await syncClassStudentCount(env,to);
    const after=await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first();
    await audit(env,request,user,'student.'+kind,'student',id,stu,after);
    let capacityWarning=null;
    if(target&&target.capacity!==null&&newStatus==='active'){
      const roster=await env.DB.prepare('SELECT count(*) n FROM students WHERE class_code=? AND active=1').bind(to).first();
      if(roster&&roster.n>target.capacity)capacityWarning=`class roster ${roster.n} exceeds capacity ${target.capacity}`;
    }
    return json({ok:true,student:after,capacityWarning});
  }
  if(path==='/ams/students/history'&&request.method==='GET'){
    if(!canReadPii(user)||user.role==='teacher')return err('اجازه ندارید.',403);
    const id=url.searchParams.get('studentId')||'';
    const rows=id?await env.DB.prepare('SELECT * FROM student_history WHERE student_id=? ORDER BY id DESC').bind(id).all()
      :await env.DB.prepare('SELECT * FROM student_history ORDER BY id DESC LIMIT 200').all();
    return json({ok:true,history:rows.results||[]});
  }
  if(path==='/ams/sessions'&&request.method==='GET'){
    const date=url.searchParams.get('date')||'';
    if(!validDate(date))return err('date required');
    const rows=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? ORDER BY session_id').bind(date).all();
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/ams/sessions'&&request.method==='POST'){
    if(!canWrite(user))return err('اجازه ندارید.',403);
    const b=await request.json().catch(()=>({})),date=clean(b.date,10),sid=clean(b.sessionId,100);
    if(b.state!==undefined&&!['held','cancelled','incomplete','makeup'].includes(b.state))return err('invalid state');
    const state=b.state||'held';
    if(!validDate(date)||!sid)return err('date and sessionId required');
    const sess=await env.DB.prepare('SELECT id,teacher_id,day,class_code,formed,from_date,to_date FROM timetable_sessions WHERE id=? AND active=1').bind(sid).first();
    if(!sess)return err('session not found',404);
    if(user.role==='teacher'&&(!user.teacher_id||sess.teacher_id!==user.teacher_id))return err('teacher: own sessions only',403);
    if(state!=='makeup'){const ineligible=await sessionEligibility(env,date,sess);
      if(ineligible)return err(ineligible);}
    const before=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? AND session_id=?').bind(date,sid).first();
    await env.DB.prepare(`INSERT INTO class_sessions(date,session_id,state,actual_teacher,topic,note,version,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(date,session_id) DO UPDATE SET state=excluded.state,
      actual_teacher=excluded.actual_teacher,topic=excluded.topic,note=excluded.note,version=class_sessions.version+1,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(date,sid,state,clean(b.actualTeacher,100),clean(b.topic,300),clean(b.note,500),user.email).run();
    const after=await env.DB.prepare('SELECT * FROM class_sessions WHERE date=? AND session_id=?').bind(date,sid).first();
    await audit(env,request,user,'session.state','class_session',date+'|'+sid,before,after);
    return json({ok:true,record:after});
  }
  if(path==='/ams/teacher-leave'&&request.method==='GET'){
    if(!canReadPii(user)||user.role==='teacher')return err('اجازه ندارید.',403);
    const rows=await env.DB.prepare('SELECT * FROM teacher_leave ORDER BY from_date DESC LIMIT 200').all();
    return json({ok:true,leave:rows.results||[]});
  }
  if(path==='/ams/teacher-leave'&&request.method==='POST'){
    if(!canAcademic(user))return err('فقط مدیر/مسئول آموزشی.',403);
    const b=await request.json().catch(()=>({}));
    const teacherId=clean(b.teacherId,100),fromDate=clean(b.fromDate,10),toDate=clean(b.toDate,10),kind=clean(b.kind,30)||'leave';
    if(!teacherId||!validDate(fromDate)||!validDate(toDate)||fromDate>toDate||!['leave','sick','official','other'].includes(kind))return err('invalid leave');
    const teacher=await env.DB.prepare('SELECT id,name FROM teachers WHERE id=?').bind(teacherId).first();
    if(!teacher)return err('teacher not found',404);
    const dup=await env.DB.prepare('SELECT id FROM teacher_leave WHERE teacher_id=? AND from_date=? AND to_date=? AND kind=?').bind(teacherId,fromDate,toDate,kind).first();
    if(dup)return json({ok:true,id:dup.id,duplicate:true});
    const r=await env.DB.prepare('INSERT INTO teacher_leave(teacher_id,teacher_name,from_date,to_date,kind,reason,approved_by,created_by) VALUES(?,?,?,?,?,?,?,?)')
      .bind(teacherId,teacher.name,fromDate,toDate,kind,clean(b.reason,500),user.email,user.email).run();
    await audit(env,request,user,'teacher.leave','teacher',teacherId,null,{teacherId,fromDate,toDate,kind,reason:clean(b.reason,500)});
    return json({ok:true,id:r.meta?.last_row_id});
  }
  if(path==='/ams/conflicts'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1 AND formed=1 ORDER BY day,start_time').all();
    const list=rows.results||[],conflicts=[];
    const overlap=(a,b)=>a.day===b.day&&a.start_time<b.end_time&&b.start_time<a.end_time
      &&(!a.from_date||!b.to_date||a.from_date<=b.to_date)&&(!b.from_date||!a.to_date||b.from_date<=a.to_date);
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j]; if(!overlap(a,b))continue;
      if((a.teacher_id&&b.teacher_id?a.teacher_id===b.teacher_id:a.teacher&&a.teacher===b.teacher))conflicts.push({kind:'teacher',day:a.day,teacher:a.teacher,a:a.id,b:b.id,classA:a.class_code,classB:b.class_code,time:a.start_time+'-'+a.end_time+' / '+b.start_time+'-'+b.end_time});
      if(a.room&&a.room===b.room)conflicts.push({kind:'room',day:a.day,room:a.room,a:a.id,b:b.id,classA:a.class_code,classB:b.class_code,time:a.start_time+'-'+a.end_time+' / '+b.start_time+'-'+b.end_time});
    }
    return json({ok:true,scope:'formed classes only',conflicts});
  }
  if(path==='/ams/report/teacher'&&request.method==='GET'){
    if(!canReadPii(user))return err('اجازه ندارید.',403);
    const month=url.searchParams.get('month')||'';
    if(!validMonth(month))return err('month required');
    // From the teachers table so teachers with zero sessions still appear.
    const rows=await env.DB.prepare(`SELECT t.id teacher_id,t.name teacher,
      coalesce(sum(CASE WHEN a.status='present' THEN 1 ELSE 0 END),0) present,
      coalesce(sum(CASE WHEN a.status='late' THEN 1 ELSE 0 END),0) late,
      coalesce(sum(CASE WHEN a.status='absent' THEN 1 ELSE 0 END),0) absent,
      coalesce(sum(CASE WHEN a.status='leave' THEN 1 ELSE 0 END),0) leave_count,
      count(a.status) marked,
      coalesce(sum(CASE WHEN a.status IN ('present','late') AND a.actual_start<>'' AND a.actual_start>s.start_time
        THEN (strftime('%s','2000-01-01 '||a.actual_start)-strftime('%s','2000-01-01 '||s.start_time))/60 ELSE 0 END),0) late_minutes
      FROM teachers t
      LEFT JOIN timetable_sessions s ON s.active=1 AND (s.teacher_id=t.id OR (coalesce(s.teacher_id,'')='' AND s.teacher=t.name))
      LEFT JOIN attendance a ON a.session_id=s.id AND substr(a.date,1,7)=? AND a.status<>''
      WHERE (? IS NULL OR t.id=?) GROUP BY t.id,t.name ORDER BY t.name`)
      .bind(month,user.role==='teacher'?(user.teacher_id||'__no_teacher__'):null,user.role==='teacher'?(user.teacher_id||'__no_teacher__'):null).all();
    if(url.searchParams.get('format')==='csv'){
      const cols=['teacher','present','late','absent','leave_count','marked','late_minutes'];
      const text=[cols.join(','),...(rows.results||[]).map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n');
      return new Response('\ufeff'+text,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="teacher-report-'+month+'.csv"'}});
    }
    return json({ok:true,month,rows:rows.results||[]});
  }
  if(path==='/ams/report/absences'&&request.method==='GET'){
    if(!canReadPii(user)||user.role==='teacher')return err('اجازه ندارید.',403);
    const min=intParam(url.searchParams.get('min'),3,2,30);
    const rows=await env.DB.prepare(`SELECT s.id student_id,s.name,s.class_code,a.date,a.status
      FROM student_attendance a JOIN students s ON s.id=a.student_id
      WHERE a.status IN ('absent','present','late','leave') ORDER BY s.id,a.date,a.session_id`).all();
    // Distinct dates only: several sessions on one date count once, and any
    // present/late/leave that date breaks the streak.
    const byStudent={};
    for(const r of rows.results||[]){(byStudent[r.student_id]??={student_id:r.student_id,name:r.name,class_code:r.class_code,dates:[],streak:0,maxStreak:0,_days:{}});
      const o=byStudent[r.student_id];
      if(r.status==='absent'){if(o._days[r.date]===undefined)o._days[r.date]=true}
      else o._days[r.date]=false}
    for(const o of Object.values(byStudent)){
      let cur=[];
      for(const date of Object.keys(o._days).sort()){
        if(o._days[date]){cur.push(date);if(cur.length>o.maxStreak){o.maxStreak=cur.length;o.dates=[...cur]}}
        else cur=[]}
      o.streak=cur.length;delete o._days}
    const alerts=Object.values(byStudent).filter(o=>o.maxStreak>=min);
    return json({ok:true,min,alerts});
  }
  return err('not found',404);
}
