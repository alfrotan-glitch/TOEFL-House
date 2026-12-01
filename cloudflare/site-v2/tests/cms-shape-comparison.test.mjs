import test from 'node:test';
import assert from 'node:assert/strict';
import {compareJsonShapes} from '../../cms-readiness/compare-json-shapes.mjs';

const encode=JSON.stringify;

test('reports aggregated added, missing and changed paths without exposing names or values',()=>{
 const ref={catalog:{programs:[{id:'synthetic-a',title:'old value',hours:3}]}},
  next={catalog:{programs:[{id:'synthetic-b',title:42,private_name_canary:'PRIVATE_VALUE_CANARY'}]}};
 const before=[encode(ref),encode(next)];
 const result=compareJsonShapes(...before);
 assert.deepEqual(result,{status:'shape-compared',addedPaths:1,missingPaths:1,changedTypeSets:1});
 assert.equal(Object.isFrozen(result),true);
 assert.doesNotMatch(encode(result),/private_name_canary|PRIVATE_VALUE_CANARY|synthetic|title|hours/);
 assert.deepEqual([encode(ref),encode(next)],before);
});

test('equal shapes do not imply equal values, publication authority or per-item completeness',()=>{
 const ref={items:[{name:'public fixture'},{id:'synthetic'}]};
 const next={items:[{name:'UNCLASSIFIED_VALUE',id:'synthetic'}]};
 const result=compareJsonShapes(encode(ref),encode(next));
 assert.deepEqual(result,{status:'shape-compared',addedPaths:0,missingPaths:0,changedTypeSets:0});
 assert.doesNotMatch(encode(result),/UNCLASSIFIED_VALUE/);
});

test('array item types are combined; object field named item cannot collide with array traversal',()=>{
 const ref={a:[1,2],b:{item:'fixture'},'__proto__':'not an own literal property'};
 const next=JSON.parse('{"a":[1,"two"],"b":{"item":"fixture"},"__proto__":"synthetic"}');
 const result=compareJsonShapes(encode(ref),encode(next));
 assert.equal(result.changedTypeSets,1);assert.equal(result.addedPaths,1);
 const different=compareJsonShapes(encode({a:[{item:1}]}),encode({a:{item:{item:1}}}));
 assert.ok(different.addedPaths>0&&different.missingPaths>0);
});

test('invalid, oversized, too-deep and numerically invalid inputs fail without echoing input',()=>{
 for(const [left,right,reason] of [
  [null,'{}','INVALID_INPUT'],['{"PRIVATE_MARKER":','{}','INVALID_JSON'],
  [' '.repeat(2_000_001),'{}','INPUT_TOO_LARGE'],['{"n":1e999}','{}','INVALID_SHAPE'],
  [encode(Array(10_001).fill(1)),'{}','STRUCTURE_LIMIT'],
  [encode(Array(50_001).fill(1)),'{}','STRUCTURE_LIMIT'],
  [encode(Array.from({length:9},()=>Array(6_000).fill(1))),'{}','STRUCTURE_LIMIT'],
  [encode(Object.fromEntries(Array.from({length:20_001},(_,i)=>['key'+i,0]))),'{}','STRUCTURE_LIMIT'],
  [encode(Array.from({length:1},()=>{let n=null;for(let i=0;i<35;i++)n={child:n};return n;})[0]),'{}','STRUCTURE_LIMIT']
 ]){
  const result=compareJsonShapes(left,right);
  assert.deepEqual(result,{status:'not-compared',reason});
  assert.doesNotMatch(encode(result),/PRIVATE_MARKER|child|key0/);
 }
 assert.deepEqual(compareJsonShapes('{}','not JSON PRIVATE_VALUE'),{status:'not-compared',reason:'INVALID_JSON'});
});

test('comparison never accesses network and does not echo synthetic names or values',()=>{
 const original=globalThis.fetch;
 globalThis.fetch=()=>{throw Error('Unexpected network');};
 try{
  for(let i=0;i<100;i++){
   const name='private_fixture_key_'+i,value='private_fixture_value_'+i;
   const result=compareJsonShapes('{}',encode({[name]:value}));
   assert.equal(result.status,'shape-compared');assert.equal(result.addedPaths,1);
   assert.doesNotMatch(encode(result),/private_fixture/);
  }
 }finally{globalThis.fetch=original;}
});
