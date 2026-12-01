import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import http from 'node:http';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('../preview-server.mjs',import.meta.url));

function request(port,path,{method='GET',headers={}}={}){
 return new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,path,method,headers},res=>{
   const chunks=[];res.on('data',chunk=>chunks.push(chunk));
   res.on('end',()=>{const raw=Buffer.concat(chunks);resolve({status:res.statusCode,headers:res.headers,body:raw.toString(),raw});});
  });req.on('error',reject);req.end();
 });
}

test('synthetic preview does not trust host headers, hydrate live content or allow writes',async()=>{
 const child=spawn(process.execPath,[script],{env:{...process.env,HOST:'127.0.0.1',PORT:'0'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',data=>output+=data);child.stderr.on('data',data=>output+=data);
 try{
  const port=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('preview did not start')),10000);
   child.stdout.on('data',()=>{
    for(const line of output.split('\n'))try{
     const info=JSON.parse(line);
     if(info.status==='listening'){clearTimeout(timer);assert.equal(info.contentSource,'synthetic fixtures');assert.equal(info.serverNetwork,'disabled');resolve(info.port);return;}
    }catch{}
   });
   child.once('exit',code=>{clearTimeout(timer);reject(Error('preview exited: '+code));});
  });
  for(const host of ['toeflhouse.com','www.toeflhouse.com','toeflhouse.pages.dev','preview.invalid']){
   for(const path of ['/','/fa/','/ps/']){
    const res=await request(port,path,{headers:{host,'x-forwarded-host':'toeflhouse.com','x-forwarded-proto':'https',cookie:'private=fixture',authorization:'Bearer fixture'}});
    assert.equal(res.status,200,host+path);
    assert.match(res.headers['x-robots-tag']||'',/noindex/);
    assert.match(res.headers['x-synthetic-preview']||'',/fixture-only/);
    assert.match(res.body,/__synthetic-preview-guard\.js/);
    assert.doesNotMatch(res.body,/data-cf-beacon/);
    assert.match(res.headers['content-security-policy']||'',/connect-src 'self'(?:;|$)/);
    assert.match(res.headers['content-security-policy']||'',/form-action 'self'(?:;|$)/);
    assert.doesNotMatch(res.headers['content-security-policy']||'',/toefl-house-conversions/);
   }
   for(const method of ['POST','PUT','PATCH','DELETE']){
    const res=await request(port,'/api/admin/content',{method,headers:{host}});
    assert.equal(res.status,403,host+' '+method);
    assert.match(res.headers['cache-control']||'',/no-store/);
   }
  }
  for(const path of ['//toeflhouse.com/path','/\\toeflhouse.com/path','/path\\evil']){
   const bad=await request(port,path);assert.equal(bad.status,400,path);
  }
  const guard=await request(port,'/__synthetic-preview-guard.js');
  assert.equal(guard.status,200);assert.match(guard.body,/preventDefault/);
  const handlers={};
  vm.runInNewContext(guard.body,{URL,location:{href:'https://preview.example/fa/',origin:'https://preview.example'},document:{addEventListener(type,fn,capture){assert.equal(capture,true);handlers[type]=fn;}}});
  for(const [href,blocked] of [['https://wa.me/93794357509',true],['tel:+93745651844',true],['https://preview.example/fa/admissions/',false]]){
   let prevented=false;handlers.click({target:{closest(){return {href};}},preventDefault(){prevented=true;}});
   assert.equal(prevented,blocked,href);
  }
  for(const [action,blocked] of [['https://wa.me/93794357509',true],['https://preview.example/admissions/',false]]){
   let prevented=false;handlers.submit({target:{action},preventDefault(){prevented=true;}});
   assert.equal(prevented,blocked,action);
  }

  const font=await request(port,'/__th/v2/font/vazirmatn-33.003.woff2');
  assert.equal(font.status,200);assert.match(font.headers['content-type'],/font\/woff2/);
  const gzip=await request(port,'/fa/',{headers:{'accept-encoding':'gzip'}});
  assert.equal(gzip.headers['content-encoding'],'gzip');assert.match(gunzipSync(gzip.raw).toString(),/__synthetic-preview-guard\.js/);
  const head=await request(port,'/fa/',{method:'HEAD',headers:{host:'toeflhouse.com'}});
  assert.equal(head.status,200);assert.equal(head.body,'');assert.match(head.headers['x-robots-tag'],/noindex/);
 }finally{
  child.kill('SIGTERM');if(child.exitCode===null)await once(child,'exit');
 }
});
