/* Linux network-namespace synthetic smoke harness, not Cloudflare isolation or
 * release qualification. Invoke via run-network-isolated-smoke.sh, which strips
 * credentials and creates a new user/network namespace. Requires a prebuilt
 * Worker, Playwright, axe and Chromium. The preview still substitutes data and
 * rewrites HTML/CSP; never enter real data or attach production resources.
 */
import {spawn,execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import net from 'node:net';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
// sysfs may remain mounted from the host; netlink reflects this namespace,
// including links without assigned IP addresses.
const interfaces=JSON.parse(execFileSync('ip',['-j','link','show'],{encoding:'utf8'})).map(x=>x.ifname).sort();
assert.deepEqual(interfaces,['lo'],'Only loopback may exist in this test namespace');
const routes=(await readFile('/proc/net/route','utf8')).trim().split('\n').slice(1);
assert.ok(routes.every(line=>line.trim().split(/\s+/)[0]==='lo'),'Unexpected IPv4 route');
const routes6=(await readFile('/proc/net/ipv6_route','utf8')).trim().split('\n');
assert.ok(routes6.every(line=>line.trim().split(/\s+/).at(-1)==='lo'),'Unexpected IPv6 route');
for(const host of ['192.0.2.1','2001:db8::1'])await new Promise((resolve,reject)=>{
 const socket=net.connect({host,port:443});
 socket.setTimeout(3000,()=>{socket.destroy();reject(Error('Outbound test timed out instead of failing closed'));});
 socket.once('connect',()=>{socket.destroy();reject(Error('Unexpected outbound connection'));});
 socket.once('error',error=>error.code==='ENETUNREACH'?resolve():reject(Error('Unexpected outbound failure mode')));
});
const env={...process.env,HOST:'127.0.0.1',PORT:'0',TOEFL_ARENA_PREVIEW_IFRAME:'0'};
const server=spawn(process.execPath,[join(here,'preview-server.mjs')],{env,stdio:['ignore','pipe','inherit']});
try{
 const port=await new Promise((resolve,reject)=>{
  let text='';const timer=setTimeout(()=>reject(Error('Synthetic server startup timed out')),10000);
  server.stdout.on('data',chunk=>{
   text+=chunk.toString();
   for(const line of text.split('\n'))try{
    const value=JSON.parse(line);
    if(value.status==='listening'){
     assert.equal(value.host,'127.0.0.1');assert.equal(value.contentSource,'synthetic fixtures');assert.equal(value.serverNetwork,'disabled');
     clearTimeout(timer);resolve(value.port);return;
    }
   }catch(error){if(!(error instanceof SyntaxError)){clearTimeout(timer);reject(error);return;}}
  });
  server.once('exit',code=>{clearTimeout(timer);reject(Error('Synthetic server exited: '+code));});
 });
 console.log(JSON.stringify({kind:'synthetic-network-namespace',interfaces,externalTcp:'ENETUNREACH',preview:'fixture-only'}));
 const qaEnv={...env,TOEFL_QA_BASE:'http://127.0.0.1:'+port,TOEFL_QA_CANONICAL:'https://toeflhouse.com',TOEFL_QA_REQUIRE_TOOLS_FALLBACK:'1',TOEFL_QA_REQUIRE_PRACTICAL_GUIDES:'1'};
 for(const script of ['synthetic-preview-browser.cjs','production-full-acceptance.mjs','final-production-navigation.mjs','general-english-live-acceptance.mjs','accessibility-audit.cjs']){
  console.log('Running fixture-only check: '+script);
  const child=spawn(process.execPath,[join(here,script)],{env:qaEnv,stdio:'inherit'});
  const [code]=await once(child,'exit');
  if(code!==0)throw Error('Synthetic check failed: '+script);
 }
}finally{
 server.kill('SIGTERM');
 if(server.exitCode===null)await once(server,'exit');
}
