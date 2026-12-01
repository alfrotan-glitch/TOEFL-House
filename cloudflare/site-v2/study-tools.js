(function(){"use strict";
/* Study tools: all calculations stay strictly in page memory; zero storage or network requests. */
var BAND_MAP={
 "1.0":["A1","5–6","foundation"],
 "1.5":["A1","5–6","foundation"],
 "2.0":["A2","5–6","foundation"],
 "2.5":["A2","5–6","foundation"],
 "3.0":["B1","5–7","foundation"],
 "3.5":["B1","5–7","academic"],
 "4.0":["B2","6–8","academic"],
 "4.5":["B2","6–8","academic"],
 "5.0":["C1","8–10","advanced"],
 "5.5":["C1","8–10","advanced"],
 "6.0":["C2","10–12","advanced"]
};
var planner=document.querySelector("[data-toefl-planner]");
if(planner){
 var selects=[...planner.querySelectorAll("[data-toefl-skill]")];
 var presets=[...planner.querySelectorAll("[data-toefl-preset]")];
 var overallEl=planner.querySelector("[data-toefl-overall]");
 var metaEl=planner.querySelector("[data-toefl-meta]");
 var adviceEl=planner.querySelector("[data-toefl-advice]");
 var resultEl=planner.querySelector("[data-toefl-result]");
 var fallbackEl=planner.querySelector("[data-toefl-fallback]");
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
  if(metaEl){
   // Preserve bidi isolation after updates, not just in the server-rendered default.
   var level=document.createElement("bdi"),hours=document.createElement("bdi");
   level.dir=hours.dir="ltr";level.textContent=info[0];hours.textContent=info[1];
   metaEl.replaceChildren(document.createTextNode(d.cefrLabel+": "),level,
    document.createTextNode(" · "+d.studyLabel+": "),hours,document.createTextNode(" "+d.hoursUnit));
  }
  if(adviceEl){
   var key=info[2]==="foundation"?d.adviceFoundation:info[2]==="advanced"?d.adviceAdvanced:d.adviceAcademic;
   if(key)adviceEl.textContent=key;
  }
 };
 if(selects.length===4&&overallEl&&metaEl&&adviceEl&&resultEl&&fallbackEl){
  selects.forEach(function(s){s.addEventListener("change",renderPlanner);});
  presets.forEach(function(btn){
   btn.addEventListener("click",function(){
    var t=btn.getAttribute("data-toefl-preset");
    if(!BAND_MAP[t])return;
    selects.forEach(function(s){s.value=t;});
    renderPlanner();
   });
  });
  // Enable only after the first calculation succeeds. Otherwise the static
  // score table and the explanatory fallback remain available.
  renderPlanner();
  selects.forEach(function(s){s.disabled=false;});
  presets.forEach(function(btn){btn.disabled=false;});
  resultEl.hidden=false;fallbackEl.hidden=true;
 }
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
 var advisorResult=advisor.querySelector("[data-advisor-result]");
 var advisorFallback=advisor.querySelector("[data-advisor-fallback]");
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
 if(comfortEl&&goalEl&&formatEl&&titleEl&&reasonEl&&courseLink&&applyLink&&advisorResult&&advisorFallback){
 [comfortEl,goalEl,formatEl].forEach(function(el){el.addEventListener("change",renderAdvisor);});
 if(applyLink){
  applyLink.addEventListener("click",function(event){
   // Keep standard open-in-new-tab/window and modified-click behavior.
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   var form=document.getElementById("v2-enquiry-form");
   var progSelect=form&&form.querySelector("#v2-program");
   var fmtSelect=form&&form.querySelector("#v2-format");
   if(!form||!progSelect||!form.getClientRects().length)return;
   var targetProg=applyLink.dataset.chosenProgram||"general-english";
   var targetFmt=applyLink.dataset.chosenFormat||"campus";
   if(Array.prototype.some.call(progSelect.options,function(o){return o.value===targetProg&&!o.disabled;})){
    event.preventDefault();
    progSelect.value=targetProg;
    // Program change first releases the online-only format constraint. Setting
    // the requested format before it would be overwritten by the prior value.
    progSelect.dispatchEvent(new Event("change",{bubbles:true}));
    if(fmtSelect&&Array.prototype.some.call(fmtSelect.options,function(o){return o.value===targetFmt&&!o.disabled;})){
     fmtSelect.value=targetFmt;
     fmtSelect.dispatchEvent(new Event("change",{bubbles:true}));
    }
    var box=document.getElementById("assessment-form");
    if(box&&typeof box.scrollIntoView==="function")box.scrollIntoView({block:"start"});
    progSelect.focus();
   }
  });
 }
 renderAdvisor();
 [comfortEl,goalEl,formatEl].forEach(function(el){el.disabled=false;});
 advisorResult.hidden=false;advisorFallback.hidden=true;
 }
}
})();
