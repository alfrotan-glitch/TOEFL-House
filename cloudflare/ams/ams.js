// TOEFL House Academic Management System — AMS panel (classes, sessions, conflicts, reports)
(function(){
 const $=id=>document.getElementById(id);
 async function api(path,opts){const r=await fetch('/api'+path,{headers:{'content-type':'application/json'},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||r.status);return d}
 function esc(v){return String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
 async function loadAms(){
  const box=$('amsBox'); if(!box)return;
  try{
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kabul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),month=today.slice(0,7);box.setAttribute('aria-busy','true');
   const settled=await Promise.allSettled([
     api('/ams/dashboard?date='+today),api('/ams/classes'),api('/ams/conflicts'),
     api('/ams/report/absences?min=3'),api('/ams/report/teacher?month='+month)]);
   const val=(i,f)=>settled[i].status==='fulfilled'?settled[i].value:f;
   const dash=val(0,{classes:[]}),cls=val(1,{classes:[]}),conf=val(2,{conflicts:[]}),abs=val(3,{alerts:[]}),rep=val(4,{rows:[]});
   if(settled.every(x=>x.status==='rejected'))throw settled[0].reason;
   const formed=(dash.classes.find(c=>c.status==='formed')||{}).n||0;
   box.innerHTML=`<div class="stats">
     <div class="stat"><b>${formed}</b><span>صنف تشکیل‌شده</span></div>
     <div class="stat"><b>${dash.activeStudents??'—'}</b><span>شاگرد فعال</span></div>
     <div class="stat"><b>${dash.activeTeachers??'—'}</b><span>استاد فعال</span></div>
     <div class="stat"><b>${conf.conflicts.length}</b><span>تداخل (تشکیل‌شده)</span></div>
     <div class="stat"><b>${abs.alerts.length}</b><span>غیبت متوالی ≥۳</span></div><div class="stat"><b>${dash.unmarked??'—'}</b><span>ثبت‌نشدهٔ امروز از ${dash.expected??'—'}</span></div></div>
    <h3>صنف‌ها</h3><div class="tablewrap"><table><tr><th scope="col">کد</th><th scope="col">برنامه/سطح</th><th scope="col">کتاب</th><th scope="col">اتاق</th><th scope="col">ظرفیت</th><th scope="col">شاگرد</th><th scope="col">وضعیت</th></tr>
    ${cls.classes.map(c=>`<tr><td>${esc(c.code)}</td><td>${esc(c.program)} ${esc(c.level)}</td><td>${esc(c.book)||'—'}</td><td>${esc(c.room)}</td><td>${c.capacity??'—'}</td><td>${c.roster}</td><td>${c.status==='formed'?'تشکیل‌شده':c.status==='closed'?'بسته':'تشکیل‌نشده'}</td></tr>`).join('')}</table></div>
    <h3>تداخل‌های زمانی</h3>${conf.conflicts.length?conf.conflicts.map(c=>`<p class="note">${c.kind==='teacher'?'استاد '+esc(c.teacher):'اتاق '+esc(c.room)} · ${esc(c.day)} · ${esc(c.classA)} ↔ ${esc(c.classB)} · ${esc(c.time)}</p>`).join(''):'<p class="note">تداخلی در صنف‌های تشکیل‌شده نیست.</p>'}
    <h3>هشدار غیبت متوالی شاگردان</h3>${abs.alerts.length?abs.alerts.map(a=>`<p class="note">${esc(a.name)} · ${esc(a.class_code)} · ${a.maxStreak} غیبت متوالی</p>`).join(''):'<p class="note">هشداری نیست.</p>'}
    <h3>گزارش ماهانهٔ استادان (${month})</h3><div class="tablewrap"><table><tr><th scope="col">استاد</th><th scope="col">حاضر</th><th scope="col">تأخیر</th><th scope="col">غایب</th><th scope="col">رخصتی</th><th scope="col">دقیقهٔ تأخیر</th></tr>
    ${rep.rows.map(r=>`<tr><td>${esc(r.teacher)}</td><td>${r.present}</td><td>${r.late}</td><td>${r.absent}</td><td>${r.leave_count}</td><td>${Math.round(r.late_minutes||0)}</td></tr>`).join('')}</table></div>
    <div class="toolbar no-print"><a class="secondary" href="/api/ams/report/teacher?month=${month}&format=csv">خروجی Excel/CSV استادان</a>
    <button type="button" class="secondary" onclick="window.print()">چاپ / PDF</button>
    <button type="button" class="secondary" onclick="loadAms()">تازه‌سازی</button></div>`;
  }catch(e){box.innerHTML='<p class="note">بخش مدیریت آموزشی پس از ورود سروری (Cloudflare Access) فعال می‌شود. '+esc(e.message||'')+'</p>'}finally{box.removeAttribute('aria-busy')}
 }
 window.loadAms=loadAms;
 document.addEventListener('DOMContentLoaded',()=>{
   const main=document.getElementById('view-dashboard')||document.querySelector('main'); if(!main)return;
   const sec=document.createElement('section');sec.className='panel';sec.id='view-ams';
   sec.innerHTML='<h2>مدیریت آموزشی (AMS)</h2><div id="amsBox" aria-live="polite"><p class="note">در حال بارگذاری…</p></div>';
   main.appendChild(sec);
   const app=document.getElementById('app');
   if(!app||!app.classList.contains('hidden'))loadAms();
   else{const mo=new MutationObserver(()=>{if(!app.classList.contains('hidden')){mo.disconnect();loadAms()}});mo.observe(app,{attributes:true,attributeFilter:['class']})}
 });
})();
