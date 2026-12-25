// Work in short slices so the first case and slider stay usable during search.
const $=id=>document.getElementById(id)
let back
const slider=$('recipients')
slider.max=Advice.size
function restore(){
 const state=new URLSearchParams(location.hash.slice(1))
 back=state.get('trip')
 $('return').href=back?'trip.html#'+back:'trip.html#decision=noon&via=M'
 const given=Number(state.get('last'))
 slider.value=state.has('last')&&Number.isInteger(given)&&given>=0&&given<=Advice.size?given:Advice.size
}
restore()
$('stay').textContent=Corridor.fmt(Advice.stay)
$('solo').textContent=Corridor.fmt(Advice.solo)
const rows=new Array(Advice.size+1)
const fmt=Corridor.fmt
const mins=s=>(Math.abs(s)/60).toLocaleString('en-US',{maximumFractionDigits:1})
const time=s=>s===undefined?'—':fmt(s)
const row=k=>rows[k]??(rows[k]=Advice.evaluate(k))
function explain(delta){
 return delta?mins(delta)+' min '+(delta>0?'earlier':'later'):'Same time'
}
function share(){
 const params=new URLSearchParams({last:slider.value})
 if(back)params.set('trip',back)
 $('link').value=location.href.split('#')[0]+'#'+params
}
const places=Array.from({length:Advice.size},(_,i)=>{
 const span=document.createElement('span')
 if(i+1===Advice.rank)span.id='you'
 $('platform').append(span)
 return span
})
function tieProof({k,ties:{minimum,maximum,witness}}){
 $('ties').hidden=!k
 $('bounds').textContent=minimum===maximum?
   (minimum?minimum+' later under every assignment':'No delays under any assignment'):
   'Between '+minimum+' and '+maximum+' recipients arrive later'
 $('proof').replaceChildren()
 if(!witness){
  $('deadline').textContent='Sort recipients by their old arrival times. The new slots can match every deadline.'
  return
 }
 const {time,due,available}=witness
 $('deadline').textContent='By '+fmt(time)+', '+due+' recipients had reached work without advice. Only '+available+' detour arrivals fit by then. Even the best reshuffle leaves '+minimum+' later.'
 for(const [label,n] of [['Due by then',due],['Available',available]]){
  const line=document.createElement('div')
  line.innerHTML='<span>'+label+'</span><i style="width:'+100*n/k+'%"></i><b>'+n+'</b>'
  $('proof').append(line)
 }
}
function show(){
 const k=+slider.value
 const r=row(k)
 tieProof(r)
 places.forEach((place,i)=>place.classList.toggle('told',i>=Advice.size-k))
 $('group').value=k+' of '+Advice.size
 $('arrival').textContent=fmt(r.pin)
 $('summary').textContent=(Advice.stay===r.pin?'Unchanged from no bulletin. ':explain(Advice.stay-r.pin)+' than no bulletin. ')+(Advice.rank>Advice.size-k?'You switch.':'You stay on the L.')
 if(k&&r.advisedLater===k)$('summary').textContent+=' All '+k+' recipients arrive later.'
 else if(k&&!r.later&&!r.failed)$('summary').textContent+=' Nobody arrives later.'
 $('rides').textContent=r.rides.map(t=>t.line+' at '+fmt(t.from)+' · place '+t.place).join(' → ')
 $('total').textContent=mins(r.seconds)+' minutes '+(r.seconds<0?'lost':'saved')
 const changed=r.earlier+r.later
 $('strip').innerHTML=changed?'<span style="flex:'+r.earlier+'"></span><span style="flex:'+r.later+'"></span>':''
 $('split').textContent=r.earlier+' earlier · '+r.later+' later. '+r.rescued+' more finish, '+r.failed+' newly time out. Minutes compare only riders who finish both times.'
 $('recipientsCost').textContent=k?r.advisedLater+' of '+k+' recipients arrive later. Recipients '+(r.advisedSeconds<0?'lose ':'save ')+mins(r.advisedSeconds)+' minutes combined.':'The original platform queue stays intact.'
 const m=r.M,six=r[6]
 $('bottleneck').textContent=m.left?m.left+' miss the first M':six.left?six.left+' miss the first 6':k?'Both departures fit':'No riders redirected'
 $('manifest').innerHTML=[['M',m],['6',six]].map(([name,t])=>'<p><b>'+name+' · '+fmt(t.time)+'</b><br>'+t.waiting+' waiting · '+t.boarded+' board · '+t.left+' left</p>').join('')
 for(const key of ['safe','most','all']){
  const button=$(key)
  button.setAttribute('aria-pressed',String(+button.dataset.k===k))
 }
 if($('cursor'))$('cursor').setAttribute('x',k*660/rows.length)
 if(!$('link').hidden)share()
 if($('audit').open)ledger()
}
function ledger(){
 const r=row(+slider.value)
 $('changes').innerHTML=r.changes.map(t=>'<tr'+(t.id===Advice.id?' data-pin':'')+'><td>'+t.id+'</td><td>'+(t.told?'Yes':'No')+'</td><td>'+time(t.from)+'</td><td>'+time(t.to)+'</td></tr>').join('')
}
function preset(id,k){
 const button=$(id)
 button.dataset.k=k
 button.disabled=false
 button.onclick=()=>{slider.value=k;show()}
}
function results(){
 const most=Advice.best(rows),safe=Advice.best(rows,true)
 preset('most',most.k)
 preset('safe',safe.k)
 const high=Math.max(...rows.map(r=>r.seconds))
 const low=Math.min(...rows.map(r=>r.seconds))
 const scale=186/(high-low)
 const zero=7+scale*high,step=660/rows.length
 const points=rows.map(r=>{
  const y=zero-r.seconds*scale
  const fill=r.rescued||r.failed?'#81878c':r.seconds<0?'#a93d25':'#12684e'
  return '<rect x="'+r.k*step+'" y="'+Math.min(y,zero)+'" width="'+step*.85+'" height="'+Math.abs(zero-y)+'" fill="'+fill+'"/>'
 }).join('')
 $('curve').innerHTML=points+'<path stroke="#102435" d="M0 '+zero+'H660"/><rect id="cursor" width="'+step+'" height="200" fill="#ffad49" stroke="#102435"/>'
 const loss=rows.find(r=>r.seconds<0)
 $('finding').textContent='Peak at '+most.k+' recipients. The best no-delay plan tells '+safe.k+'. '+(loss?'The first net loss comes at '+loss.k+'.':'')
 $('progress').textContent=rows.length+' sizes checked. Each bar is a rider. You’re #'+Advice.rank+' in navy. Orange gets the message.'
 show()
}
window.addEventListener('hashchange',()=>{restore();show()})
$('audit').ontoggle=()=>{if($('audit').open)ledger()}
$('share').onclick=()=>{$('link').hidden=false;share();$('link').select()}
slider.oninput=show
preset('all',Advice.size)
show()
let next=0
function scan(){
 const until=performance.now()+14
 do{row(next++)}while(next<rows.length&&performance.now()<until)
 if(next<rows.length){
  $('progress').textContent='Checking '+next+' of '+rows.length+' sizes…'
  setTimeout(scan,8)
 }else results()
}
setTimeout(scan,0)
