import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../study-tools.js',import.meta.url),'utf8');

// Model the form's online-only constraint independently of the advisor.
function scenario({visible=true}={}){
 const callbacks={},changes=[];
 const selector=(value,options=[])=>({value,options,addEventListener(){},dispatchEvent(event){changes.push([event.type,this.value]);if(this===program){
  const campus=format.options.find(o=>o.value==='campus');
  if(this.value==='online-individual-zoom'){campus.disabled=true;format.value='online';}
  else {campus.disabled=false;format.value='online';} // Previous flexible preference was online.
 }}});
 const program=selector('online-individual-zoom',[{value:'online-individual-zoom',disabled:false},{value:'academic-english',disabled:false}]);
 const format=selector('online',[{value:'campus',disabled:true},{value:'online',disabled:false}]);
 const comfort=selector('academic'),goal=selector('academic-english'),choice=selector('campus');
 goal.selectedOptions=[{getAttribute(){return 'Academic English';}}];
 const link={dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){callbacks[k]=fn;}};
 const fields={'[data-advisor-comfort]':comfort,'[data-advisor-goal]':goal,'[data-advisor-format]':choice,'[data-advisor-apply]':link,
  '[data-advisor-title]':{},'[data-advisor-reason]':{},'[data-advisor-course]':{setAttribute(){}},'[data-advisor-result]':{hidden:true},'[data-advisor-fallback]':{hidden:false}};
 const advisor={dataset:{prefix:'/fa/',generalName:'General English',academicName:'Academic English',onlineName:'Online',reasonDirect:'direct'},querySelector(s){return fields[s]||null;}};
 const form={querySelector(s){return {'#v2-program':program,'#v2-format':format}[s]||null;},getClientRects(){return visible?[{}]:[];}};
 let focused=false;program.focus=()=>{focused=true;};
 const document={querySelector(s){return s==='[data-pathway-advisor]'?advisor:null;},getElementById(id){return id==='v2-enquiry-form'?form:id==='assessment-form'?{scrollIntoView(){}}:null;}};
 class Event {constructor(type,options){this.type=type;this.bubbles=options.bubbles;}}
 runInNewContext(source,{document,Event,encodeURIComponent});
 function click(extra={}){const event={button:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};callbacks.click(event);return event;}
 return {program,format,link,changes,click,get focused(){return focused;}};
}

test('advisor switches online-only enrollment back to the selected campus format and synchronizes state',()=>{
 const x=scenario();assert.equal(x.link.attrs.href,'/fa/admissions/?program=academic-english');
 assert.equal(x.click().defaultPrevented,true);
 assert.equal(x.program.value,'academic-english');assert.equal(x.format.value,'campus');
 assert.equal(x.format.options[0].disabled,false);assert.equal(x.focused,true);
 assert.deepEqual(x.changes,[['change','academic-english'],['change','campus']]);
});

test('advisor leaves modified clicks and hidden form to native link navigation',()=>{
 for(const extra of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1},{defaultPrevented:true}]){
  const x=scenario();const event=x.click(extra);assert.equal(event.defaultPrevented,!!extra.defaultPrevented);assert.deepEqual(x.changes,[]);
 }
 const x=scenario({visible:false});assert.equal(x.click().defaultPrevented,false);assert.deepEqual(x.changes,[]);
});
