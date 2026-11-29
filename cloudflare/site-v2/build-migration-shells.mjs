// Generates deliberately UNAPPROVED replacement shells from the exact compiled
// Worker using only empty synthetic bindings. No historical bytes are claimed.
// These shells depend on the Worker and its local JS/CSS endpoints; full tools,
// routing, actual content, privacy and release compatibility remain separate gates.
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import worker from './dist/_worker.js';

export async function buildMigrationShells(output){
 const pages=[['index.html','/tools/'],['fa/index.html','/fa/tools/'],['ps/index.html','/ps/tools/']];
 const built=[];
 for(const [file,route] of pages){
  const request=new Request('https://candidate.toeflhouse.pages.dev'+route);
  // No CMS, ASSETS, legacy service, real network, or production bindings.
  const response=await worker.fetch(request,{TOOLS_PLANNER_PREVIEW:'1'});
  const html=await response.text();
  if(response.status!==200||!response.headers.get('x-robots-tag')?.includes('noindex')||!html.includes('data-score-planner')||!html.includes('data-advisor')||!html.includes('/__th/v2/score-planner.js'))throw Error('Replacement shell generation failed: '+file);
  built.push({file,html,sha256:createHash('sha256').update(html).digest('hex')});
 }
 const root=resolve(output);await mkdir(root); // Refuse to overwrite previous evidence.
 for(const page of built){const path=join(root,page.file);await mkdir(dirname(path),{recursive:true});await writeFile(path,page.html,{flag:'wx'});}
 return {status:'UNAPPROVED replacement shells, synthetic empty CMS only',files:built.map(({file,sha256})=>({path:'/'+file,sha256}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv.length!==3)throw Error('Usage: node build-migration-shells.mjs NEW_OUTPUT_DIRECTORY');
 console.log(JSON.stringify(await buildMigrationShells(process.argv[2]),null,2));
}
