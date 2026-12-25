const assert=require('node:assert/strict')
const Advice=require('./advice')

// The left side of this bipartite graph is the set of original deadlines,
// the right side the fixed arrivals. Find a maximum matching by augmenting
// paths, without sorting, for either on-time or late edges.
function matching(deadlines,slots,late){
 const held=slots.map(()=>-1)
 function place(i,seen){
  for(let j=0;j<slots.length;j++){
   if(seen.has(j)||((slots[j]>(deadlines[i]??Infinity))!==late))continue
   seen.add(j)
   if(held[j]<0||place(held[j],seen)){
    held[j]=i
    return true
   }
  }
  return false
 }
 return deadlines.filter((_,i)=>place(i,new Set())).length
}
function check(before,after){
 const {minimum,maximum,witness}=Advice.tieBounds(before,after)
 assert.equal(minimum,before.length-matching(before,after,false))
 assert.equal(maximum,matching(before,after,true))
 if(witness){
  assert.equal(witness.due,before.filter(t=>t<=witness.time).length)
  assert.equal(witness.available,after.filter(t=>t<=witness.time).length)
  assert.equal(witness.due-witness.available,minimum)
 }
 return {minimum,maximum,witness}
}
let seed=14637
function draw(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%13}
for(let i=0;i<500;i++){
 const before=Array.from({length:1+draw()},()=>draw()||undefined)
 check(before,before.map(draw))
}
assert.throws(()=>Advice.tieBounds([1],[undefined]),RangeError)
const rows=Array.from({length:Advice.size+1},(_,k)=>Advice.evaluate(k))
const C=require('./corridor')
const platform=C.compare().wait.riders.filter(r=>{
 const stage=C.position(r,C.noon)
 return stage.kind==='queue'&&stage.line==='L'
})
for(const row of rows){
 const group=platform.slice(platform.length-row.k)
 const changed=new Map(row.changes.map(c=>[c.id,c.to]))
 assert.deepEqual(row.ties,check(group.map(r=>r.finish),group.map(r=>changed.has(r.id)?changed.get(r.id):r.finish)))
 assert(row.ties.minimum<=row.advisedLater&&row.advisedLater<=row.ties.maximum)
 assert.equal(row.advisedLater,row.changes.filter(c=>c.told&&c.from<c.to).length)
 assert(row.changes.filter(c=>c.told).length<=row.k)
}
assert.equal(Advice.best(rows).k,41)
assert.equal(Advice.best(rows,true).k,12)
assert.deepEqual(rows[41].ties,{minimum:29,maximum:41,witness:{time:46320,due:41,available:12}})
assert.equal(rows[12].ties.maximum,0)
assert.equal(rows[121].ties.minimum,105)
assert.equal(rows[29].pin,45930)
assert.equal(rows[30].pin,46410)
console.log('500 independent matching comparisons and all 122 bulletin sizes passed')
