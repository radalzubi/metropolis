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
