import test from "node:test";
import assert from "node:assert/strict";
import {FRAME,evaluate} from "../qa/excellence/quality-evidence.mjs";
const sha="a".repeat(40);
const fixture=()=>({commit:sha,criteria:Object.fromEntries(FRAME.criteria.map(x=>[x.id,{score:100,reviewer:"Fixture reviewer",evidence:["fixture-report.json"]}])),mandatory:Object.fromEntries(FRAME.mandatory.map(x=>[x,{status:"pass",evidence:["fixture-report.json"]}]))});
test("Excellence X rubric totals exactly 1000",()=>{assert.equal(FRAME.criteria.reduce((s,c)=>s+c.weight,0),1000);assert.equal(FRAME.threshold,950)});
test("Evidence score fails closed for absent, stale, or invalid evidence",()=>{
 assert.equal(evaluate({},sha).ready_on_declared_evidence,false);
 assert.equal(evaluate(fixture(),"b".repeat(40)).ready_on_declared_evidence,false);
 for(const invalid of [NaN,Infinity,-1,101,"100",true]){const f=fixture();f.criteria.visual.score=invalid;assert.equal(evaluate(f,sha).ready_on_declared_evidence,false)}
 const f=fixture();f.criteria.visual.reviewer="TODO";assert.equal(evaluate(f,sha).ready_on_declared_evidence,false);
});
test("All mandatory checks and threshold required, even with high score",()=>{
 const f=fixture();assert.equal(evaluate(f,sha).documented_points,1000);assert.equal(evaluate(f,sha).ready_on_declared_evidence,true);
 f.mandatory.admissions.status="pending";assert.equal(evaluate(f,sha).ready_on_declared_evidence,false);
 f.mandatory.admissions.status="pass";f.criteria.visual.score=50;assert.equal(evaluate(f,sha).documented_points,925);assert.equal(evaluate(f,sha).ready_on_declared_evidence,false);
});
