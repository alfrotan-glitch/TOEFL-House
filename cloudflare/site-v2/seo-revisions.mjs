// Only actual public-content revision dates backed by an editorial record.
export function reviewedRevisions(records,routes,asOf){
 if(!records||typeof records!=="object"||Array.isArray(records))throw Error("Invalid SEO revision records");
 const allowed=new Set(routes),result={};
 for(const [path,record] of Object.entries(records)){
  if(!allowed.has(path))throw Error("Unknown revision route: "+path);
  const date=record?.date;
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>asOf||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error("Invalid revision date: "+path);
  if(typeof record.evidence!=="string"||!record.evidence.trim())throw Error("Missing editorial evidence: "+path);
  result[path]=date;
 }
 return result;
}
