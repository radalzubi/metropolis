const assert=require('node:assert/strict')
global.window={}
require('./harbor')
const {blocks,ground,towers,bank,piers}=window.NYHarbor
assert.equal(blocks.length,605)
assert.equal(piers.length,42)
assert.equal(ground.length,115)
assert(bank.length>0)
for(const [id,z,h,...ring] of blocks){
 assert([id,z,h,...ring].every(Number.isFinite))
 assert(h>0&&ring.length>=6&&ring.length%2===0)
}
const wtc=blocks.filter(b=>b[0]===1114961)
assert.equal(wtc.length,1)
assert.equal(wtc[0].length,11)
assert.equal(wtc[0][2],429)
assert(wtc[0][2]<1776*.3048)
assert(Math.abs(Math.hypot(...towers[0].map((n,i)=>n-towers[1][i]))-1595.5*.3048)<3)
const city=require('./model')
const event=city.parse('Close the Brooklyn Bridge at 8am for six hours').events
const [base,shock,bus]=city.compare(event,1)
const crossings=r=>r.frames.slice(8,14).reduce((a,f)=>a+f.links.Bridge.used,0)
assert.equal(Math.round(crossings(base)),25305)
assert.equal(crossings(shock),0)
assert.equal(shock.frames[14].links.Bridge.used,base.frames[14].links.Bridge.used)
assert.equal(Math.round(bus.total.hours-shock.total.hours),1166)
const {bridge}=require('./evidence')
const volumes=base.frames.slice(0,24).map(f=>f.links.Bridge.used/city.occupancy)
assert.equal(Math.round(volumes.reduce((a,v,i)=>a+Math.abs(v-bridge.holdout[i]),0)/24),2187)

// Look down the bridge axis at the near tower. Depth is inverse distance.
// A hole in the masonry must expose a background ray at deck and arch height.
const {geometry,raster}=require('./skyline')
for(const low of [true,false]){
 const mesh=geometry(window.NYHarbor,low)
 assert.equal(mesh.deck(mesh.L/2)-3,135*.3048)
 assert(mesh.deck(-480)>10)
 const origin=mesh.P(mesh.L,0),forward=mesh.P(mesh.L+1,0),right=mesh.P(mesh.L,1)
 const coord=(p,d)=>[0,1].reduce((v,i)=>v+(p[i]-origin[i])*(d[i]-origin[i]),0)
 const project=p=>[100+4*coord(p,right),340-4*p[2],32-coord(p,forward)]
 const depth=raster(null,mesh,{w:200,h:340,haze:[0,0,0],sun:1,project})
 const near=(u,z)=>depth[(340-4*z)*200+Math.floor(100+4*u)]>1/45
 for(const z of [44,51,60]){
  for(const u of [-7.7,7.7])assert(!near(u,z),'blocked aperture '+u+' at '+z)
  for(const u of [-15,0,15])assert(near(u,z),'missing jamb '+u+' at '+z)
 }
 for(const u of [-7.7,7.7]){
  assert(near(u,73))
  assert(near(u,18))
 }
}

const fs=require('node:fs'),path=require('node:path')
const bytes=['harbor.js','skyline.js','river.css'].reduce((total,name)=>total+fs.statSync(path.join(__dirname,name)).size,0)
assert(bytes<100*1024)
console.log('East River assets',bytes,'bytes')
