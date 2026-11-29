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
