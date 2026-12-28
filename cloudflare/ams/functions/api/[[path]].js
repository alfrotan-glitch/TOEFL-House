const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const err=(message,status=400)=>json({ok:false,error:message},status);
const now=()=>new Date().toISOString();
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
const validTime=v=>v===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"';

export async function getUser(request,env){
  let email=(request.headers.get('cf-access-authenticated-user-email')||'').toLowerCase();
  // Local development only. Never set ALLOW_DEV_AUTH in production.
  if(!email&&env.ALLOW_DEV_AUTH==='1')email=(request.headers.get('x-dev-email')||env.DEV_ADMIN_EMAIL||'').toLowerCase();
  if(!email)return null;
  let user=await env.DB.prepare('SELECT email,name,role,active,teacher_id FROM users WHERE lower(email)=?').bind(email).first();
  const bootstrap=(env.BOOTSTRAP_ADMIN_EMAIL||'').toLowerCase();
  if(!user&&bootstrap&&email===bootstrap){
    await env.DB.prepare("INSERT INTO users(email,name,role,active) VALUES(?,?, 'admin',1)").bind(email,'مدیر').run();
    user={email,name:'مدیر',role:'admin',active:1};
  }
  if(!user||!user.active)return null;
  return user;
}
const canWrite=u=>u&&['admin','academic','attendance','office','teacher'].includes(u.role);
const canAcademic=u=>u&&['admin','academic'].includes(u.role);
const ROLES=['admin','academic','attendance','teacher','viewer','office'];
const canAdmin=u=>u&&u.role==='admin';

async function audit(env,request,user,action,entity,entityId,before,after,clientOpId=''){
  await env.DB.prepare('INSERT INTO audit_log(actor_email,action,entity,entity_id,before_json,after_json,client_op_id,ip,user_agent) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(user.email,action,entity,entityId,before?JSON.stringify(before):null,after?JSON.stringify(after):null,clientOpId||null,
      request.headers.get('cf-connecting-ip')||'',request.headers.get('user-agent')||'').run();
}

async function applyOp(env,request,user,op){
  const clientOpId=clean(op.clientOpId,100);
  if(!clientOpId)return {ok:false,error:'clientOpId required'};
  const prior=await env.DB.prepare('SELECT result_json FROM sync_ops WHERE client_op_id=?').bind(clientOpId).first();
  if(prior)return {...JSON.parse(prior.result_json),duplicate:true};
  const date=clean(op.date,10),sessionId=clean(op.sessionId,100);
  const status=clean(op.status,20),actualStart=clean(op.actualStart,5),actualEnd=clean(op.actualEnd,5);
  const substitute=clean(op.substitute,100),note=clean(op.note,500);
  if(!validDate(date)||!sessionId||!['','present','late','absent','leave'].includes(status)||!validTime(actualStart)||!validTime(actualEnd))
    return {ok:false,clientOpId,error:'invalid attendance operation'};
  const session=await env.DB.prepare('SELECT id,teacher_id,teacher FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
  if(!session)return {ok:false,clientOpId,error:'session not found'};
  if(user.role==='teacher'&&user.teacher_id&&session.teacher_id!==user.teacher_id)return {ok:false,clientOpId,error:'teacher can mark only own sessions'};
  const before=await env.DB.prepare('SELECT * FROM attendance WHERE date=? AND session_id=?').bind(date,sessionId).first();
  const baseVersion=Number(op.baseVersion||0);
  if(before&&baseVersion&&before.version!==baseVersion){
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
  const result={ok:true,clientOpId,record:after};
  await env.DB.prepare('INSERT INTO sync_ops(client_op_id,actor_email,result_json) VALUES(?,?,?)').bind(clientOpId,user.email,JSON.stringify(result)).run();
  return result;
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
  if(!id){
    const dup=await env.DB.prepare('SELECT * FROM students WHERE class_code=? AND lower(name)=?').bind(classCode,normName(name)).first();
    if(dup)return {ok:true,student:dup,duplicate:true,classStudents:await syncClassStudentCount(env,classCode)};
    id=(globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():'stu-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
  }
  const after={id,class_code:classCode,name,father_name:clean(b.fatherName??b.father_name,120),phone:clean(b.phone,40),joined_date:validDate(clean(b.joinedDate??b.joined_date,10))?clean(b.joinedDate??b.joined_date,10):'',note:clean(b.note,500),
    active:b.active===false||b.active===0?0:1,version:(before?.version||0)+1,updated_by:user.email,updated_at:now(),
    student_code:clean(b.studentCode??b.student_code,30)||before?.student_code||null,status:clean(b.status,30)||before?.status||'active'};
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
  const prior=await env.DB.prepare('SELECT result_json FROM sync_ops WHERE client_op_id=?').bind(clientOpId).first();
  if(prior)return {...JSON.parse(prior.result_json),duplicate:true};
  let result;
  if(op.type==='studentUpsert'){
    result=await upsertStudent(env,request,user,op.student||op,clientOpId);
    result={...result,clientOpId};
  }else{
    const date=clean(op.date,10),sessionId=clean(op.sessionId,100),studentId=clean(op.studentId,100);
    const status=clean(op.status,20),note=clean(op.note,500);
    if(!validDate(date)||!sessionId||!studentId||!['','present','late','absent','leave'].includes(status))
      return {ok:false,clientOpId,error:'invalid student attendance operation'};
    const session=await env.DB.prepare('SELECT id,class_code FROM timetable_sessions WHERE id=? AND active=1').bind(sessionId).first();
    if(!session)return {ok:false,clientOpId,error:'session not found'};
    const student=await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(studentId).first();
    if(!student)return {ok:false,clientOpId,error:'student not found'};
    if(student.class_code!==session.class_code)return {ok:false,clientOpId,error:'student is not in this class'};
    const before=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? AND student_id=?').bind(date,sessionId,studentId).first();
    const baseVersion=Number(op.baseVersion||0);
    if(before&&baseVersion&&before.version!==baseVersion)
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
  if(result.ok)await env.DB.prepare('INSERT INTO sync_ops(client_op_id,actor_email,result_json) VALUES(?,?,?)').bind(clientOpId,user.email,JSON.stringify(result)).run();
  return result;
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

export async function onRequest(context){
  const {request,env,params}=context;
  if(!env.DB)return err('D1 binding DB is not configured',503);
  const url=new URL(request.url);
  const path='/'+(Array.isArray(params.path)?params.path.join('/'):params.path||'');
  const user=await getUser(request,env);
  if(!user)return err('ورود مجاز نیست. ابتدا با Cloudflare Access وارد شوید و ایمیل شما باید در فهرست کاربران باشد.',401);

  if(path==='/me'&&request.method==='GET')return json({ok:true,user,serverTime:now()});
  if(path==='/attendance'&&request.method==='GET'){
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'';
    let rows;
    if(validDate(date))rows=await env.DB.prepare('SELECT * FROM attendance WHERE date=? ORDER BY session_id').bind(date).all();
    else if(/^\d{4}-\d{2}$/.test(month))rows=await env.DB.prepare('SELECT * FROM attendance WHERE substr(date,1,7)=? ORDER BY date,session_id').bind(month).all();
    else return err('date or month required');
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/sync'&&request.method==='POST'){
    if(!canWrite(user))return err('نقش شما اجازهٔ ثبت حاضری ندارد.',403);
    const body=await request.json().catch(()=>({}));
    const ops=Array.isArray(body.ops)?body.ops.slice(0,500):[];
    const results=[];
    for(const op of ops){
      if(op&&op.type==='teacherUpsert'){
        if(!canAdmin(user)){results.push({ok:false,clientOpId:clean(op.clientOpId,100),error:'teacher profiles: admin only'});continue}
        const cid=clean(op.clientOpId,100);
        const prior=cid?await env.DB.prepare('SELECT result_json FROM sync_ops WHERE client_op_id=?').bind(cid).first():null;
        if(prior){results.push({...JSON.parse(prior.result_json),duplicate:true});continue}
        const r={...(await upsertTeacher(env,request,user,op.teacher||op,cid)),clientOpId:cid};
        if(r.ok&&cid)await env.DB.prepare('INSERT INTO sync_ops(client_op_id,actor_email,result_json) VALUES(?,?,?)').bind(cid,user.email,JSON.stringify(r)).run();
        results.push(r);
      }else results.push(op&&(op.type==='student'||op.type==='studentUpsert')?await applyStudentOp(env,request,user,op):await applyOp(env,request,user,op));
    }
    return json({ok:results.every(r=>r.ok),results,serverTime:now()});
  }
  if(path==='/users'&&request.method==='GET'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const rows=await env.DB.prepare('SELECT email,name,role,active,created_at,updated_at FROM users ORDER BY role,email').all();
    return json({ok:true,users:rows.results||[]});
  }
  if(path==='/users'&&request.method==='POST'){
    if(!canAdmin(user))return err('فقط مدیر.',403);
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
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit')||100)));
    const rows=await env.DB.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit).all();
    return json({ok:true,audit:rows.results||[]});
  }

  if(path==='/classes'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM class_meta ORDER BY class_code').all();
    return json({ok:true,classes:rows.results||[]});
  }
  if(path==='/classes'&&request.method==='PUT'){
    if(!canWrite(user))return err('نقش شما اجازهٔ اصلاح صنف ندارد.',403);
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
    const day=clean(b.day,10),slot=clean(b.slot,10),start=clean(b.start,5),end=clean(b.end,5);
    if(!['Sat','Sun','Mon','Tue','Wed','Thu'].includes(day)||!/^S00[1-7]$/.test(slot)||!validTime(start)||!validTime(end)||start>=end)return err('invalid session time/day/slot');
    await env.DB.prepare(`INSERT INTO timetable_sessions(id,lesson_id,day,slot,teacher,teacher_id,class_code,section,program,level,skill,room,start_time,end_time,mode,formed,students,from_date,to_date,active,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET lesson_id=excluded.lesson_id,day=excluded.day,slot=excluded.slot,teacher=excluded.teacher,teacher_id=excluded.teacher_id,class_code=excluded.class_code,section=excluded.section,program=excluded.program,level=excluded.level,skill=excluded.skill,room=excluded.room,start_time=excluded.start_time,end_time=excluded.end_time,mode=excluded.mode,formed=excluded.formed,students=excluded.students,from_date=excluded.from_date,to_date=excluded.to_date,active=1,updated_at=CURRENT_TIMESTAMP`)
      .bind(id,clean(b.lessonId,100),day,slot,clean(b.teacher,100),clean(b.teacherId,100),clean(b.classCode,50),clean(b.section,30),clean(b.program,100),clean(b.level,100),clean(b.skill,150),clean(b.room,30),start,end,clean(b.mode,30),b.formed?1:0,b.students??null,clean(b.fromDate,10),clean(b.toDate,10)).run();
    const after=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE id=?').bind(id).first();
    await audit(env,request,user,before?'timetable.session.update':'timetable.session.create','timetable_session',id,before,after);
    return json({ok:true,session:after});
  }
  if(path==='/students'&&request.method==='GET'){
    const code=url.searchParams.get('classCode')||'';
    const rows=code
      ?await env.DB.prepare('SELECT * FROM students WHERE class_code=? ORDER BY active DESC,name').bind(code).all()
      :await env.DB.prepare('SELECT * FROM students ORDER BY class_code,active DESC,name').all();
    return json({ok:true,students:rows.results||[]});
  }
  if(path==='/students'&&request.method==='POST'){
    if(!canWrite(user))return err('نقش شما اجازهٔ ثبت شاگرد ندارد.',403);
    const b=await request.json().catch(()=>({}));
    const r=await upsertStudent(env,request,user,b);
    return r.ok?json(r):err(r.error||'invalid student');
  }
  if(path==='/students'&&request.method==='DELETE'){
    if(!canWrite(user))return err('نقش شما اجازهٔ حذف شاگرد ندارد.',403);
    const b=await request.json().catch(()=>({})),id=clean(b.id,100);
    const before=id?await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first():null;
    if(!before)return err('student not found',404);
    // Soft delete: deactivate so attendance history stays intact.
    const r=await upsertStudent(env,request,user,{...before,classCode:before.class_code,active:false});
    await audit(env,request,user,'student.deactivate','student',id,before,r.student);
    return json({ok:true,student:r.student,classStudents:r.classStudents});
  }
  if(path==='/students/import'&&request.method==='POST'){
    if(!canWrite(user))return err('نقش شما اجازهٔ واردکردن شاگرد ندارد.',403);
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
    const date=url.searchParams.get('date')||'',month=url.searchParams.get('month')||'',sessionId=url.searchParams.get('sessionId')||'';
    let rows;
    if(validDate(date)&&sessionId)rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? AND session_id=? ORDER BY student_id').bind(date,sessionId).all();
    else if(validDate(date))rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE date=? ORDER BY session_id,student_id').bind(date).all();
    else if(/^\d{4}-\d{2}$/.test(month))rows=await env.DB.prepare('SELECT * FROM student_attendance WHERE substr(date,1,7)=? ORDER BY date,session_id,student_id').bind(month).all();
    else return err('date or month required');
    return json({ok:true,records:rows.results||[]});
  }
  if(path==='/student-report'&&request.method==='GET'){
    const month=url.searchParams.get('month')||'';
    if(!/^\d{4}-\d{2}$/.test(month))return err('month required');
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
    const [users,sessions,attendance,auditRows,classMeta,students,studentAttendance,teachers]=await Promise.all([
      env.DB.prepare('SELECT * FROM users').all(),env.DB.prepare('SELECT * FROM timetable_sessions').all(),
      env.DB.prepare('SELECT * FROM attendance ORDER BY date,session_id').all(),env.DB.prepare('SELECT * FROM audit_log ORDER BY id').all(),env.DB.prepare('SELECT * FROM class_meta').all(),env.DB.prepare('SELECT * FROM students ORDER BY class_code,name').all(),env.DB.prepare('SELECT * FROM student_attendance ORDER BY date,session_id,student_id').all(),env.DB.prepare('SELECT * FROM teachers ORDER BY name').all()]);
    const data={exportedAt:now(),exportedBy:user.email,users:users.results,sessions:sessions.results,attendance:attendance.results,audit:auditRows.results,classMeta:classMeta.results,students:students.results,studentAttendance:studentAttendance.results,teachers:teachers.results};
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
    if(!canAdmin(user))return err('فقط مدیر.',403);
    const b=await request.json().catch(()=>({})),sessions=Array.isArray(b.sessions)?b.sessions:[];
    if(!sessions.length||sessions.length>2000)return err('sessions required');
    for(const s of sessions){
      await env.DB.prepare(`INSERT INTO timetable_sessions(id,lesson_id,day,slot,teacher,teacher_id,class_code,section,program,level,skill,room,start_time,end_time,mode,formed,students,from_date,to_date,active,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET lesson_id=excluded.lesson_id,day=excluded.day,slot=excluded.slot,teacher=excluded.teacher,teacher_id=excluded.teacher_id,class_code=excluded.class_code,section=excluded.section,program=excluded.program,level=excluded.level,skill=excluded.skill,room=excluded.room,start_time=excluded.start_time,end_time=excluded.end_time,mode=excluded.mode,formed=excluded.formed,students=excluded.students,from_date=excluded.from_date,to_date=excluded.to_date,active=1,updated_at=CURRENT_TIMESTAMP`)
      .bind(clean(s.id,100),clean(s.lessonId,100),clean(s.day,10),clean(s.slot,10),clean(s.teacher,100),clean(s.teacherId,100),clean(s.classCode,50),clean(s.section,30),clean(s.program,100),clean(s.level,100),clean(s.skill,150),clean(s.room,30),clean(s.start,5),clean(s.end,5),clean(s.mode,30),s.formed?1:0,s.students??null,clean(s.fromDate,10),clean(s.toDate,10)).run();
    }
    await audit(env,request,user,'timetable.import','timetable','sessions',null,{count:sessions.length});
    return json({ok:true,count:sessions.length});
  }

  // ===== AMS v1 (independent; no finance) =====
  if(path==='/ams/dashboard'&&request.method==='GET'){
    const date=validDate(url.searchParams.get('date')||'')?url.searchParams.get('date'):new Date().toISOString().slice(0,10);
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
      (SELECT count(DISTINCT teacher) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) teachers,
      (SELECT count(*) FROM timetable_sessions t WHERE t.class_code=c.code AND t.active=1) sessions_per_week
      FROM classes c ORDER BY c.status,c.code`).all();
    return json({ok:true,classes:rows.results||[]});
  }
  if(path==='/ams/classes'&&request.method==='POST'){
    if(!canAcademic(user))return err('فقط مدیر/مسئول آموزشی.',403);
    const b=await request.json().catch(()=>({})),code=clean(b.code,50);
    if(!code)return err('code required');
    const status=['formed','not_formed','closed'].includes(b.status)?b.status:'not_formed';
    const cap=b.capacity===null||b.capacity===''||b.capacity===undefined?null:Number(b.capacity);
    if(cap!==null&&(!Number.isInteger(cap)||cap<0||cap>500))return err('invalid capacity');
    const before=await env.DB.prepare('SELECT * FROM classes WHERE code=?').bind(code).first();
    await env.DB.prepare(`INSERT INTO classes(code,program,level,book,section,room,capacity,status,start_date,end_date,note,updated_by,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(code) DO UPDATE SET program=excluded.program,level=excluded.level,
      book=excluded.book,section=excluded.section,room=excluded.room,capacity=excluded.capacity,status=excluded.status,
      start_date=excluded.start_date,end_date=excluded.end_date,note=excluded.note,version=classes.version+1,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(code,clean(b.program,100),clean(b.level,100),clean(b.book,150),clean(b.section,30),clean(b.room,30),cap,status,
        validDate(clean(b.startDate,10))?clean(b.startDate,10):'',validDate(clean(b.endDate,10))?clean(b.endDate,10):'',clean(b.note,500),user.email).run();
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
    const state=['held','cancelled','incomplete','makeup'].includes(b.state)?b.state:'held';
    if(!validDate(date)||!sid)return err('date and sessionId required');
    const sess=await env.DB.prepare('SELECT id,teacher_id FROM timetable_sessions WHERE id=? AND active=1').bind(sid).first();
    if(!sess)return err('session not found',404);
    if(user.role==='teacher'&&user.teacher_id&&sess.teacher_id!==user.teacher_id)return err('teacher: own sessions only',403);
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
    const rows=await env.DB.prepare('SELECT * FROM teacher_leave ORDER BY from_date DESC LIMIT 200').all();
    return json({ok:true,leave:rows.results||[]});
  }
  if(path==='/ams/teacher-leave'&&request.method==='POST'){
    if(!canAcademic(user))return err('فقط مدیر/مسئول آموزشی.',403);
    const b=await request.json().catch(()=>({}));
    if(!clean(b.teacherId,100)||!validDate(clean(b.fromDate,10))||!validDate(clean(b.toDate,10))||b.fromDate>b.toDate)return err('invalid leave');
    const r=await env.DB.prepare('INSERT INTO teacher_leave(teacher_id,teacher_name,from_date,to_date,kind,reason,approved_by,created_by) VALUES(?,?,?,?,?,?,?,?)')
      .bind(clean(b.teacherId,100),clean(b.teacherName,100),b.fromDate,b.toDate,clean(b.kind,30)||'leave',clean(b.reason,500),user.email,user.email).run();
    await audit(env,request,user,'teacher.leave','teacher',clean(b.teacherId,100),null,b);
    return json({ok:true,id:r.meta?.last_row_id});
  }
  if(path==='/ams/conflicts'&&request.method==='GET'){
    const rows=await env.DB.prepare('SELECT * FROM timetable_sessions WHERE active=1 AND formed=1 ORDER BY day,start_time').all();
    const list=rows.results||[],conflicts=[];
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
    if(!/^\d{4}-\d{2}$/.test(month))return err('month required');
    const rows=await env.DB.prepare(`SELECT s.teacher,
      sum(CASE WHEN a.status='present' THEN 1 ELSE 0 END) present,
      sum(CASE WHEN a.status='late' THEN 1 ELSE 0 END) late,
      sum(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) absent,
      sum(CASE WHEN a.status='leave' THEN 1 ELSE 0 END) leave_count,
      count(a.status) marked,
      sum(CASE WHEN a.status IN ('present','late') AND a.actual_start<>'' AND a.actual_start>s.start_time
        THEN (strftime('%s','2000-01-01 '||a.actual_start)-strftime('%s','2000-01-01 '||s.start_time))/60 ELSE 0 END) late_minutes
      FROM timetable_sessions s LEFT JOIN attendance a ON a.session_id=s.id AND substr(a.date,1,7)=? AND a.status<>''
      WHERE s.active=1 GROUP BY s.teacher ORDER BY s.teacher`).bind(month).all();
    if(url.searchParams.get('format')==='csv'){
      const cols=['teacher','present','late','absent','leave_count','marked','late_minutes'];
      const text=[cols.join(','),...(rows.results||[]).map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n');
      return new Response('\ufeff'+text,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="teacher-report-'+month+'.csv"'}});
    }
    return json({ok:true,month,rows:rows.results||[]});
  }
  if(path==='/ams/report/absences'&&request.method==='GET'){
    const min=Math.max(2,Number(url.searchParams.get('min')||3));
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
