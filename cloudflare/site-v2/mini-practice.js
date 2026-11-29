(function(){"use strict";
/* Mini-practice: answers stay in this page only. */
var practice=document.querySelector("[data-ge-practice]");
if(practice){
const find=(el,key)=>el.querySelector("[data-ge-"+key+"]");
const questions=[...practice.querySelectorAll("[data-ge-question]")],d=practice.dataset,outcomes=new Map(),resets=[];
const update=()=>{find(practice,"progress").textContent=d.progressLabel+": "+outcomes.size+"/"+questions.length+" · "+d.scoreLabel+": "+[...outcomes.values()].filter(Boolean).length+"/"+questions.length;};
questions.forEach(q=>{
const check=find(q,"check"),feedback=find(q,"feedback"),answer=find(q,"answer"),inputs=q.querySelectorAll("input");
find(q,"controls").hidden=false;find(q,"fallback").hidden=true;answer.hidden=true;
q.addEventListener("change",()=>{if(!outcomes.has(q))check.disabled=!q.querySelector("input:checked");});
check.addEventListener("click",()=>{
const selected=q.querySelector("input:checked");
if(!selected||outcomes.has(q))return;
const correct=selected.value===q.dataset.correct;
outcomes.set(q,correct);feedback.textContent=correct?d.correctLabel:d.incorrectLabel;
answer.hidden=false;answer.open=true;check.disabled=true;inputs.forEach(i=>i.disabled=true);update();
});
resets.push(()=>{inputs.forEach(i=>{i.checked=i.disabled=false;});check.disabled=true;feedback.textContent="";answer.open=false;answer.hidden=true;});
});
find(practice,"result").hidden=false;update();
find(practice,"reset").addEventListener("click",()=>{outcomes.clear();resets.forEach(reset=>reset());update();questions[0].querySelector("input").focus();});
}

})();
