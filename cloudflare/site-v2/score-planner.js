// Private, local target planning only: no storage, network or form submission.
(function(){
 var planner=document.querySelector('[data-score-planner]');
 if(!planner)return;
 var fields=Array.from(planner.querySelectorAll('select[data-skill]'));
 var result=planner.querySelector('[data-score-result]');
 if(fields.length!==4||!result)return;
 function update(){
  var values=fields.map(function(field){return Number(field.value);});
  if(values.some(function(value){return !Number.isFinite(value)||value<1||value>6||value*2!==Math.round(value*2);})){result.textContent='—';return;}
  result.textContent=(Math.round(values.reduce(function(sum,value){return sum+value;},0)/2)/2).toFixed(1);
 }
 fields.forEach(function(field){field.addEventListener('change',update);});
 planner.querySelectorAll('button[data-target]').forEach(function(button){
  button.addEventListener('click',function(){
   var value=button.getAttribute('data-target');
   if(!['3','4','4.5','5','5.5'].includes(value))return;
   fields.forEach(function(field){field.value=value;});update();
  });
 });
 update();planner.hidden=false;
})();
// The advisor only navigates to choices currently present in the page's CMS snapshot.
(function(){
 var form=document.querySelector('[data-advisor]');if(!form)return;
 var goal=form.querySelector('#advisor-goal'),format=form.querySelector('#advisor-format');
 var speaking=form.querySelector('#advisor-speaking'),reading=form.querySelector('#advisor-reading');
 var result=form.querySelector('[data-advisor-result]'),name=form.querySelector('[data-advisor-name]');
 var recommend=form.querySelector('[data-advisor-recommend]'),uncertain=form.querySelector('[data-advisor-uncertain]');
 var details=form.querySelector('[data-advisor-details]'),contact=form.querySelector('[data-advisor-contact]');
 var prefix=form.getAttribute('data-prefix');
 if(!['/','/fa/','/ps/'].includes(prefix))return;
 form.addEventListener('submit',function(event){
  event.preventDefault();if(!form.reportValidity())return;
  var id=goal.value,category={'general-english':'beginner','academic-english':'academic','toefl-preparation':'toefl'}[id];
  if(category||id==='undecided'){
   var counts={beginner:0,intermediate:0,academic:0,toefl:0};
   [speaking.value,reading.value,category].forEach(function(answer){if(Object.hasOwn(counts,answer))counts[answer]++;});
   // Conservative tie-break, rather than assuming higher proficiency.
   var order=['beginner','intermediate','academic','toefl'];
   var winner=order.reduce(function(best,value){return counts[value]>counts[best]?value:best;},order[0]);
   id={beginner:'general-english',intermediate:'general-english',academic:'academic-english',toefl:'toefl-preparation'}[winner];
  }
  var option=Array.from(goal.options).find(function(item){return item.value===id;});
  var isCourse=!!option&&/^(general-english|academic-english|toefl-preparation|special-speaking|professional-writing|teacher-training)$/.test(id)&&option.hasAttribute('data-name');
  var query=new URLSearchParams();
  if(isCourse)query.set('program',id);
  if(['campus','online'].includes(format.value))query.set('format',format.value);
  contact.href=prefix+'admissions/'+(query.size?'?'+query.toString():'');
  recommend.hidden=!isCourse;uncertain.hidden=isCourse;details.hidden=!isCourse;
  name.textContent=isCourse?option.getAttribute('data-name'):'';
  if(isCourse)details.href=prefix+'courses/'+id+'/';else details.removeAttribute('href');
  result.hidden=false;
 });
 function clear(){result.hidden=true;recommend.hidden=true;uncertain.hidden=true;name.textContent='';details.removeAttribute('href');contact.href=prefix+'admissions/';}
 form.addEventListener('reset',function(){clear();speaking.focus();});
 form.addEventListener('change',clear);
 form.hidden=false;
})();
// Explicit same-tab transfer: a target is never sent automatically.
(function(){
 var key='th_score_target',planner=document.querySelector('[data-score-planner]');
 var valid=function(value){return /^(?:[1-5]\.0|[1-5]\.5|6\.0)$/.test(value);};
 if(planner){
  var carry=planner.querySelector('[data-score-carry]'),result=planner.querySelector('[data-score-result]');
  carry.addEventListener('click',function(){
   var score=result.textContent,prefix=carry.getAttribute('data-prefix');
   if(!valid(score)||!['/','/fa/','/ps/'].includes(prefix))return;
   var sections=Array.from(planner.querySelectorAll('[data-skill]'),function(field){return Number(field.value).toFixed(1);});
   if(sections.length!==4||!sections.every(valid))return;
   try{sessionStorage.setItem(key,JSON.stringify({overall:score,sections:sections}));location.assign(prefix+'admissions/');}
   catch(_){planner.querySelector('[data-score-transfer-error]').hidden=false;}
  });
 }
 var handoff=document.querySelector('[data-score-handoff]');if(!handoff)return;
 var data=null;try{var stored=sessionStorage.getItem(key);sessionStorage.removeItem(key);data=JSON.parse(stored);}catch(_){}
 if(!data||!valid(data.overall)||!Array.isArray(data.sections)||data.sections.length!==4||!data.sections.every(valid))return;
 if((Math.round(data.sections.reduce(function(sum,value){return sum+Number(value);},0)/2)/2).toFixed(1)!==data.overall)return;
 handoff.querySelector('[data-score-value]').textContent=data.overall;
 data.sections.forEach(function(value,i){handoff.querySelector('[data-score-section="'+i+'"]') .textContent=value;});
 var checkbox=handoff.querySelector('[data-score-include]');checkbox.value=data.overall;
 checkbox.setAttribute('data-sections',data.sections.join(','));handoff.hidden=false;
})();
