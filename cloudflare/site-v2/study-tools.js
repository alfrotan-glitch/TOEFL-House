(function(){"use strict";
/* Study tools: all calculations stay strictly in page memory; zero storage or network requests. */
var BAND_MAP={
 "1.0":["A1","5–6 hrs / wk","foundation"],
 "1.5":["A1","5–6 hrs / wk","foundation"],
 "2.0":["A2","5–6 hrs / wk","foundation"],
 "2.5":["A2","5–6 hrs / wk","foundation"],
 "3.0":["B1","5–7 hrs / wk","foundation"],
 "3.5":["B1","5–7 hrs / wk","academic"],
 "4.0":["B2","6–8 hrs / wk","academic"],
 "4.5":["B2","6–8 hrs / wk","academic"],
 "5.0":["C1","8–10 hrs / wk","advanced"],
 "5.5":["C1","8–10 hrs / wk","advanced"],
 "6.0":["C2","10–12 hrs / wk","advanced"]
};
var planner=document.querySelector("[data-toefl-planner]");
if(planner){
 var selects=[...planner.querySelectorAll("[data-toefl-skill]")];
 var presets=[...planner.querySelectorAll("[data-toefl-preset]")];
 var overallEl=planner.querySelector("[data-toefl-overall]");
 var metaEl=planner.querySelector("[data-toefl-meta]");
 var adviceEl=planner.querySelector("[data-toefl-advice]");
 var d=planner.dataset;
 var renderPlanner=function(){
  if(!selects.length)return;
  var sum=0,allEqual=selects[0]?selects[0].value:"";
  for(var i=0;i<selects.length;i++){
   var v=parseFloat(selects[i].value);
   sum+=isFinite(v)?v:4.5;
   if(selects[i].value!==allEqual)allEqual="";
  }
  presets.forEach(function(btn){
   btn.setAttribute("aria-pressed",allEqual&&btn.getAttribute("data-toefl-preset")===allEqual?"true":"false");
  });
  var rounded=(Math.round((sum/selects.length)*2)/2).toFixed(1);
  var info=BAND_MAP[rounded]||BAND_MAP["4.5"];
  if(overallEl)overallEl.textContent=rounded+" / 6.0";
  if(metaEl)metaEl.textContent=d.cefrLabel+": "+info[0]+" · "+d.legacyLabel+": "+info[1];
  if(adviceEl){
   var key=info[2]==="foundation"?d.adviceFoundation:info[2]==="advanced"?d.adviceAdvanced:d.adviceAcademic;
   if(key)adviceEl.textContent=key;
  }
 };
 selects.forEach(function(s){s.addEventListener("change",renderPlanner);});
 presets.forEach(function(btn){
  btn.addEventListener("click",function(){
   var t=btn.getAttribute("data-toefl-preset");
   if(!BAND_MAP[t])return;
   selects.forEach(function(s){s.value=t;});
   renderPlanner();
  });
 });
 renderPlanner();
}

var advisor=document.querySelector("[data-pathway-advisor]");
if(advisor){
 var comfortEl=advisor.querySelector("[data-advisor-comfort]");
 var goalEl=advisor.querySelector("[data-advisor-goal]");
 var formatEl=advisor.querySelector("[data-advisor-format]");
 var titleEl=advisor.querySelector("[data-advisor-title]");
 var reasonEl=advisor.querySelector("[data-advisor-reason]");
 var courseLink=advisor.querySelector("[data-advisor-course]");
 var applyLink=advisor.querySelector("[data-advisor-apply]");
 var ad=advisor.dataset;
 var renderAdvisor=function(){
  if(!comfortEl||!goalEl||!formatEl)return;
  var comfort=comfortEl.value;
  var goal=goalEl.value||"general-english";
  var format=formatEl.value||"campus";
  var chosenId=goal;
  var chosenName=(goalEl.selectedOptions&&goalEl.selectedOptions[0]&&goalEl.selectedOptions[0].getAttribute("data-program-name"))||ad.generalName;
  var reason=ad.reasonDirect;
  if(format==="online"){
   chosenId="online-individual-zoom";
   chosenName=ad.onlineName;
   reason=ad.reasonOnline;
  }else if(comfort==="beginner"&&goal!=="general-english"){
   chosenId="general-english";
   chosenName=ad.generalName;
   reason=ad.reasonFoundation;
  }else if(comfort==="everyday"&&(goal==="toefl-preparation"||goal==="teacher-training")){
   chosenId="academic-english";
   chosenName=ad.academicName||chosenName;
   reason=ad.reasonBridge||reason;
  }
  var prefix=ad.prefix||"/";
  if(titleEl)titleEl.textContent=chosenName;
  if(reasonEl)reasonEl.textContent=reason;
  if(courseLink)courseLink.setAttribute("href",prefix+"courses/"+chosenId+"/");
  if(applyLink){
   var q="?program="+encodeURIComponent(chosenId)+(format==="online"?"&format=online":"");
   applyLink.setAttribute("href",prefix+"admissions/"+q);
   applyLink.dataset.chosenProgram=chosenId;
   applyLink.dataset.chosenFormat=format==="online"?"online":"campus";
  }
 };
 [comfortEl,goalEl,formatEl].forEach(function(el){if(el)el.addEventListener("change",renderAdvisor);});
 if(applyLink){
  applyLink.addEventListener("click",function(event){
   var form=document.getElementById("v2-enquiry-form");
   var progSelect=form&&form.querySelector("#v2-program");
   var fmtSelect=form&&form.querySelector("#v2-format");
   if(!form||!progSelect)return;
   var targetProg=applyLink.dataset.chosenProgram||"general-english";
   var targetFmt=applyLink.dataset.chosenFormat||"campus";
   if(Array.prototype.some.call(progSelect.options,function(o){return o.value===targetProg;})){
    event.preventDefault();
    progSelect.value=targetProg;
    if(fmtSelect&&Array.prototype.some.call(fmtSelect.options,function(o){return o.value===targetFmt;})){
     fmtSelect.value=targetFmt;
    }
    progSelect.dispatchEvent(new Event("change",{bubbles:true}));
    var box=document.getElementById("assessment-form");
    if(box&&typeof box.scrollIntoView==="function")box.scrollIntoView({block:"start"});
    progSelect.focus();
   }
  });
 }
 renderAdvisor();
}

/* Search is local to the library. No requests, storage or tracking. */
var library=document.querySelector("[data-library-search]");
if(library){
 var query=library.querySelector("#library-query"),topic=library.querySelector("#library-topic"),status=library.querySelector("[data-library-status]");
 var groups=Array.from(document.querySelectorAll(".learning-path,.book-library"));
 var entries=groups.flatMap(function(group){
  var key=group.id||group.querySelector("h2").id;
  return Array.from(group.querySelectorAll(".growth-card")).map(function(card){return {group:group,key:key,card:card,text:normalizeLibraryText(card.textContent+" "+card.getAttribute("href")+" "+(group.querySelector("h2,h3")||group).textContent)};});
 });
 function normalizeLibraryText(s){return s.normalize("NFKC").toLowerCase().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\u064b-\u065f\u0670\u0640]/g,"").replace(/[\u200c\u200d]/g," ").trim();}
 function renderLibrary(){
  var tokens=normalizeLibraryText(query.value).split(/\s+/).filter(Boolean),count=0;
  var visible=new Set();
  entries.forEach(function(e){
   var match=(!topic.value||e.key===topic.value)&&tokens.every(function(t){return e.text.includes(t);});
   e.card.hidden=!match;
   if(match){visible.add(e.group);count++;}
  });
  groups.forEach(function(g){g.hidden=!visible.has(g);});
  status.textContent=count?library.dataset.countLabel+": "+new Intl.NumberFormat(document.documentElement.lang).format(count):library.dataset.emptyLabel;
 }
 query.addEventListener("input",renderLibrary);
 topic.addEventListener("change",renderLibrary);
 library.querySelector("[data-library-clear]").addEventListener("click",function(){query.value="";topic.value="";renderLibrary();query.focus();});
 document.querySelectorAll(".guide-index-nav a").forEach(function(a){a.addEventListener("click",function(){query.value="";topic.value=a.hash.slice(1);renderLibrary();});});
 library.hidden=false;
 renderLibrary();
}
})();
