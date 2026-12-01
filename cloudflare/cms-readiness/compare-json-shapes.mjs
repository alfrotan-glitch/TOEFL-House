/*
 * Offline structural comparison, NOT a public-content classifier.
 * No network, persistence, logging, hashes, paths, field names or values leave
 * this function. Use only in an appropriately restricted environment: even
 * aggregate counts from real private records may themselves be sensitive.
 *
 * Array items are aggregated into a union of their observed paths/types; this
 * cannot establish per-item completeness, semantic correctness, publication
 * authority, consumer compatibility or that any value is safe to publish.
 */
const MAX_BYTES = 2_000_000;
const MAX_NODES = 50_000;
const MAX_DEPTH = 32;
const MAX_PATHS = 20_000;
const MAX_ARRAY_LENGTH = 10_000;

function fail(code){return Object.freeze({status:'not-compared',reason:code});}

function shape(json){
 if(typeof json!=='string')return {error:'INVALID_INPUT'};
 if(Buffer.byteLength(json,'utf8')>MAX_BYTES)return {error:'INPUT_TOO_LARGE'};
 let root;
 try{root=JSON.parse(json);}catch{return {error:'INVALID_JSON'};}
 const paths=new Map();
 const stack=[{value:root,path:[],depth:0}];
 let nodes=0;
 while(stack.length){
  const {value,path,depth}=stack.pop();
  if(++nodes>MAX_NODES||depth>MAX_DEPTH)return {error:'STRUCTURE_LIMIT'};
  let type;
  if(value===null)type='null';
  else if(Array.isArray(value))type='array';
  else type=typeof value;
  if(!['null','array','object','string','number','boolean'].includes(type)||
     (type==='number'&&!Number.isFinite(value)))return {error:'INVALID_SHAPE'};
  const key=JSON.stringify(path);
  let types=paths.get(key);
  if(!types){
   if(paths.size>=MAX_PATHS)return {error:'STRUCTURE_LIMIT'};
   types=new Set();paths.set(key,types);
  }
  types.add(type);
  if(type==='array'){
   if(value.length>MAX_ARRAY_LENGTH||nodes+stack.length+value.length>MAX_NODES)return {error:'STRUCTURE_LIMIT'};
   const next=path.concat([['item']]);
   for(const child of value)stack.push({value:child,path:next,depth:depth+1});
  }else if(type==='object'){
   const names=Object.keys(value);
   if(nodes+stack.length+names.length>MAX_NODES)return {error:'STRUCTURE_LIMIT'};
   for(const name of names){
    stack.push({value:value[name],path:path.concat([['field',name]]),depth:depth+1});
   }
  }
 }
 return {paths};
}

/** Compare shape only; neither input is returned. `referenceJson` must not be
 * mistaken for an approved public schema merely because it can be parsed. */
export function compareJsonShapes(referenceJson,candidateJson){
 const reference=shape(referenceJson);
 if(reference.error)return fail(reference.error);
 const candidate=shape(candidateJson);
 if(candidate.error)return fail(candidate.error);
 let addedPaths=0,missingPaths=0,changedTypeSets=0;
 for(const [key,types] of candidate.paths){
  const expected=reference.paths.get(key);
  if(!expected){addedPaths++;continue;}
  if(types.size!==expected.size||[...types].some(type=>!expected.has(type)))changedTypeSets++;
 }
 for(const key of reference.paths.keys())if(!candidate.paths.has(key))missingPaths++;
 return Object.freeze({status:'shape-compared',addedPaths,missingPaths,changedTypeSets});
}
