/* The offline edition stores 258 independent shift packets produced by the
   Python engine. Each includes the actual boarding lists of all 55 options.
   Expand only the selected packet. Rebuild each rider's record from that list. */
const packets=JSON.parse(document.getElementById("packets").textContent);
let currentKey,openPacket;
async function unpack(key){
  const packed=Uint8Array.from(atob(packets[key]),c=>c.charCodeAt(0));
  const text=new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(text).text())
}
async function call(path,payload){
  if(path==='coverage')return packets["coverage-"+payload.rules.capacity];
  const key=payload.rules.capacity+"-"+payload.seed;
  if(currentKey!==key){
    currentKey=key;
    openPacket=unpack(key);
  }
  const data=await openPacket;
  const {alternatives,...shared}=data;
  if(path==="preview")return {base:shared.base,config:alternatives[0].config,options:shared.options.map(actionOf)};
  const idx=shared.options.findIndex(a=>a.loop===payload.action.loop&&a.depart===payload.action.depart);
  const {trips,...selected}=alternatives[idx];
  const riders={};
  for(const [id,r] of Object.entries(shared.base.riders)){
    riders[id]={...r,trip:null,depart:null,arrive:null,on:false}
  }
  for(const trip of trips){
    for(const id of trip.board){
      Object.assign(riders[id],{trip:trip.id,depart:trip.depart,arrive:trip.arrive,on:trip.arrive<=60})
    }
  }
  return {...shared,...selected,branch:{riders,trips}}
}
