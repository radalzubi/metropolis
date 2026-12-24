/* Optional integration test. Real V8 DOM handlers, native canvas and stdin dispatch.
   Does not attempt to emulate a layout engine or actual browser networking. */
'use strict';
const {JSDOM}=require('jsdom');
const {createCanvas}=require('@napi-rs/canvas');
const fs=require('node:fs'), {Script}=require('node:vm'), assert=require('node:assert/strict');
const {spawn}=require('node:child_process'), {createInterface}=require('node:readline');
const {setTimeout:wait}=require('node:timers/promises');
const processAPI=spawn('python3',['-B','-u','-c',`
import sys,json
from app import dispatch
for line in sys.stdin:
    path,payload=json.loads(line)
    try: print(json.dumps([True,dispatch(path,payload,"test")]))
    except ValueError as e: print(json.dumps([False,{"error":str(e)}]))
`],{cwd:__dirname,stdio:['pipe','pipe','inherit']});
const replies=createInterface({input:processAPI.stdout})[Symbol.asyncIterator]();
const dom=new JSDOM(fs.readFileSync(__dirname+'/web/index.html','utf8'),
  {runScripts:'outside-only',url:'http://127.0.0.1:8712/'});
const w=dom.window;
const $=q=>w.document.querySelector(q);
let width=840,height=634,frame,requests=0;
const map=$('#map');
const native=createCanvas(width,height);
const el=w.document.createElement.bind(w.document);
w.document.createElement=(name,...args)=>name==='canvas'?createCanvas(300,150):el(name,...args);
map.getBoundingClientRect=()=>({width,height});
map.getContext=()=>{if(native.width!==width)native.width=width;if(native.height!==height)native.height=height;return native.getContext('2d')};
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.matchMedia=()=>({matches:true});w.ResizeObserver=class {constructor(fn){frame=fn}observe(){}};
w.requestAnimationFrame=()=>0;w.cancelAnimationFrame=()=>{};
let download;
w.Blob=Blob;w.URL.createObjectURL=blob=>{download=blob;return 'blob:local'};
w.HTMLAnchorElement.prototype.click=()=>{};w.URL.revokeObjectURL=()=>{};
w.fetch=async(path,options)=>{
  requests++;assert.equal(options.headers['X-Local'],'1');
  processAPI.stdin.write(JSON.stringify([path,JSON.parse(options.body)])+'\n');
  const {value}=await replies.next();const [ok,result]=JSON.parse(value);
  return {ok,json:async()=>result}
};
function click(q){assert.ok($(q)&&!$(q).disabled,q);$(q).click()}
function change(q,v,type='change'){const node=$(q);if(typeof v==='boolean')node.checked=v;else node.value=v;node.dispatchEvent(new w.Event(type,{bubbles:true}))}
async function settled(){
  for(let i=0;i<300&&$('#race').disabled&&$('#message').hidden;i++)await wait(10);
  assert.ok($('#message').hidden,$('#message').textContent);assert.ok(!$('#race').disabled);
}
async function test(){
  for(const file of ['map','protection','dispatch'])new Script(fs.readFileSync(__dirname+'/web/'+file+'.js','utf8'),{filename:file+'.js'}).runInContext(dom.getInternalVMContext());
  await settled();assert.match($('#constraint').textContent,/54 feasible/);
  if(process.env.DOM_AXE) await require("./accessibility.cjs")(dom,__dirname,"city screen 1");
  click('#race');await settled();assert.match($('#outcome').textContent,/133/);assert.match($('#rider').textContent,/2 min after/);
  assert.match($('#rider').textContent,/08:03/);assert.match($('#rider').textContent,/07:53/);
  if(process.env.DOM_AXE) await require("./accessibility.cjs")(dom,__dirname,"city screen 2");
  change('#scrub','41','input');
  if(process.env.MAP_OUTPUT)fs.writeFileSync(process.env.MAP_OUTPUT+'-large.png',native.toBuffer('image/png'));
  width=350;height=270;frame();
  if(process.env.MAP_OUTPUT)fs.writeFileSync(process.env.MAP_OUTPUT+'-small.png',native.toBuffer('image/png'));
  click('[data-act="export"]');const doc=JSON.parse(await download.text());assert.equal(doc.user.on,133);
  click('[data-act="detour"]');await settled();
  assert.match($('#outcome').textContent,/22 newly late/);assert.match($('#rider').textContent,/longer run/);
  click('[data-tab="fleet"]');click('[data-trip="0"]');click('[data-person]');assert.ok(!$('#rider').hidden);
  click('[data-act="risk"]');
  for(let i=0;i<300&&!$('#buffer');i++)await wait(10);
  assert.ok($('#buffer'));change('#buffer','9','input');
  assert.match($('#advice').textContent,/07:32/);assert.match($('#compare').textContent,/10.13/);
  click('#races button');await settled();assert.match($('#fork').textContent,/SURGE.*23/);
  click('[data-act="risk"]');await wait(5);assert.equal($('#buffer').value,'9');
  change('#buffer','12','input');assert.match($('#advice').textContent,/Keep the spare/);
  click('#advice button');await settled();assert.match($('#outcome').textContent,/Keep the spare/);
  click('[data-act="risk"]');click('[data-sample="1315"]');await settled();
  assert.match($('#outcome').textContent,/22 newly late/);assert.match($('#fork').textContent,/1315/);
  click('[data-tab="plans"]');click('[data-plan="0"]');await settled();
  assert.match($('#fork').textContent,/1315/);assert.match($('#outcome').textContent,/Keep the spare/);
  click('[data-act="quiet"]');await settled();click('#race');await settled();assert.match($('#outcome').textContent,/No gain/);
  click('#reset');await settled();change('#driver',false);await settled();assert.ok($('#timing').hidden);
  click('#race');await settled();assert.match($('#outcome').textContent,/111/);
  click('#reset');await settled();change('#scrub','38','input');click('#branch');await settled();
  assert.equal($('#clock').textContent,'07:44');
  change('#seed','1');await settled();assert.equal($('#fork').textContent,'07:38  /  DECISION');
  console.log('Metropolis DOM + canvas · '+requests+' requests · passed')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{processAPI.stdin.end();dom.window.close()});
