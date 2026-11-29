// Engineering budgets, not Cloudflare platform limits. See the architecture audit.
import {readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {buildStyles} from './build-styles.mjs';
const here=dirname(fileURLToPath(import.meta.url));
// CSS budgets apply to emitted bytes, not indentation or comments in source.
// Worker and client budgets allow the localized informal advisor and its consent-gated tools script.
export const BUDGETS=Object.freeze({workerRaw:460000,workerGzip:140000,cssRaw:84000,cssGzip:17000,clientRaw:10600,plannerClientRaw:7000});
export function checkBudgets(measures){
 return Object.entries(BUDGETS).filter(([name,max])=>!Number.isSafeInteger(measures[name])||measures[name]>=max).map(([name,max])=>`${name}: ${measures[name]} must be less than ${max}`);
}
export async function measureBudgets(){
 const [worker,client,planner,styles]=await Promise.all([readFile(join(here,'dist/_worker.js')),readFile(join(here,'site.js')),readFile(join(here,'score-planner.js')),buildStyles()]);
 return {workerRaw:worker.length,workerGzip:gzipSync(worker,{level:9}).length,cssSource:styles.sourceBytes,cssRaw:Buffer.byteLength(styles.css),cssGzip:gzipSync(Buffer.from(styles.css),{level:9}).length,clientRaw:client.length,plannerClientRaw:planner.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const measures=await measureBudgets(),failures=checkBudgets(measures);
 console.log(JSON.stringify({measures,budgets:BUDGETS,failures},null,2));
 if(failures.length)process.exitCode=1;
}
