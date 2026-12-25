const $=id=>document.getElementById(id)
const fmt=n=>Math.round(n).toLocaleString('en-US')
const stamp=t=>'D'+(1+Math.floor(t/24))+' · '+String(t%24).padStart(2,'0')+':00'
const cases=[$('scenario').value,'Severe storm in Queens at 6am for 10 hours and blackout in Brooklyn for 4 hours','Add 30000 homes in Queens and 20000 jobs in Manhattan','Concert with 90000 fans in Bronx at 6pm for 3 hours and transit shutdown in Bronx for two hours']
const colors=['#255266','#258785','#56b992','#d9cd60','#ff944f','#ff5946']
let runs,scenario,report,timer
const map=$('map')
const pos=id=>districts.find(d=>d[0]===id).slice(1,3)
districts.forEach(([id,x,y,path])=>{
 $('district').add(new Option(City.names[Math.floor(id/100)]+' CD '+id,id))
 map.insertAdjacentHTML('beforeend','<path fill-rule="evenodd" id="d'+id+'" d="'+path+'"><title></title></path>')
 $('d'+id).onclick=()=>{$('district').value=id;draw()}
})
$('district').value=302
map.insertAdjacentHTML('beforeend','<g id="lines"></g>'+[[166,226,'MANHATTAN'],[407,52,'BRONX'],[324,432,'BROOKLYN'],[490,320,'QUEENS'],[35,530,'STATEN IS.']].map(([x,y,s])=>'<text x="'+x+'" y="'+y+'">'+s+'</text>').join(''))
City.plans.forEach((s,i)=>$('plan').add(new Option(s,i)))
$('plan').value=1
function draw(){
 const t=+$('hour').value,p=+$('plan').value,k=$('layer').value
 const {rows,links}=runs[p].frames[t]
 const peak=Math.max(...rows.map(r=>r[k]))
 $('time').textContent=stamp(t)
 $('key').innerHTML='0 '+colors.map(c=>'<span style="color:'+c+'">■</span>').join('')+' '+fmt(peak)
 rows.forEach((r,i)=>{
  const path=$('d'+r.id)
  path.setAttribute('fill',colors[peak?Math.ceil(5*Math.sqrt(r[k]/peak)):0])
  path.classList.toggle('chosen',r.id===$('district').value*1)
  path.firstChild.textContent=$('district').options[i].text+' · '+fmt(r[k])+' '+$('layer').selectedOptions[0].text
 })
 $('lines').innerHTML=Object.entries(links).map(([key,l])=>{
  const [a,b]=City.routes[key].map(pos)
  return '<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke-width="'+(l.cap?1+3*l.used/l.cap:5)+'" class="'+(l.cap?'':'closed')+'"/>'+(l.cap?'':'<text x="'+(a[0]+b[0])/2+'" y="'+(a[1]+b[1])/2+'">×</text>')
 }).join('')
 const i=$('district').selectedIndex,r=rows[i],delta=r[k]-runs[0].frames[t].rows[i][k]
 $('change').textContent=fmt(r[k])+' ('+(delta>0?'+':'')+fmt(delta)+' vs base)'
 $('local').textContent=fmt(r.served)+' of '+fmt(r.trips)+' trips served · '+fmt(r.reroute)+' rerouted · '+fmt(r.freight)+' loads lost · '+fmt(r.off*100)+'% power loss'
 const v=runs[p].total
 $('impact').innerHTML='<small>'+City.plans[p].toUpperCase()+' / ALL 72 HOURS</small><strong>'+fmt(v.missed)+' missed trips</strong>'+fmt(v.hours-runs[0].total.hours)+' additional burden hours vs baseline'
 document.querySelectorAll('tbody tr').forEach((tr,i)=>{tr.classList.toggle('active',i===p);tr.querySelector('button').setAttribute('aria-pressed',i===p)})
}
function simulate(reset=true){
 scenario=$('scenario').value
 const {events,skipped}=City.parse(scenario)
 const scale=+$('scale').value/100
 $('pct').textContent=$('scale').value+'%'
 const assumptions=events.map(e=>({Bridge:'Brooklyn Bridge closed',L:'L train closed',transit:'Transit closed',storm:'Severe storm',power:'Power outage'}[e.kind]||fmt(e.amount)+' '+e.kind)+' · '+(e.id?'CD '+e.id:City.names[e.b])+' · '+stamp(e.start)+' – '+(e.end===72?'end':stamp(e.end)))
 $('parsed').textContent=[...assumptions,...skipped.map(s=>'Unsupported, ignored — '+s),...(!events.length?['No events applied.']:[])].join('\n')
 if(reset)$('hour').value=events[0]?.start??8
 runs=City.plans.map((_,i)=>City.run(events,i,scale))
 const keys=['missed','hours','freight','offline','shift','cost']
 document.querySelector('tbody').innerHTML=runs.map(({total},i)=>'<tr><td><button>'+City.plans[i]+'</button></td>'+keys.map(k=>'<td>'+fmt(total[k])+'</td>').join('')+'</tr>').join('')
 document.querySelectorAll('tbody button').forEach((button,i)=>button.onclick=()=>{$('plan').value=i;draw()})
 const best=k=>runs.slice(1).reduce((a,r,j)=>r.total[k]<runs[a].total[k]?j+1:a,1)
 const win=best('missed'),freight=best('freight')
 const diff=k=>runs[win].total[k]-runs[1].total[k]
 const advice=(win===1?'No tested response cuts missed trips.':City.plans[win]+(win===2?' avoid ':' avoids ')+fmt(-diff('missed'))+' missed trips at $'+fmt(diff('cost'))+' with '+fmt(Math.abs(diff('freight')))+(diff('freight')>0?' more':' fewer')+' lost loads versus shock alone.')+' '+(freight===1?'No intervention improves freight service.':City.plans[freight]+' minimizes unserved freight.')+' Ties favor the first listed option.'
 $('advice').textContent=advice
 const summary=$('parsed').textContent,percent=$('pct').textContent
 report=()=>['METROPOLIS / 72 HOUR CONSULTANT BRIEF','Illustrative model. No live feeds.\n',scenario,summary,'Travel demand '+percent,advice,'\nPlan | '+keys.join(' | '),...runs.map(({total},i)=>[City.plans[i],...keys.map(k=>fmt(total[k]))].join(' | ')),'\nSensitivity — missed trips at 90% and 110% of selected commuter demand',...City.plans.slice(1).map((n,j)=>n+' '+[.9,1.1].map(x=>fmt(City.run(events,j+1,scale*x).total.missed)).join(' / ')),document.querySelector('footer h2:last-of-type + p').textContent,'Method and sources https://github.com/radalzubi/metropolis/blob/main/CITY.md'].join('\n')
 draw()
}
$('save').onclick=()=>{
 const a=document.createElement('a')
 a.download='Metropolis-brief.txt'
 a.href=URL.createObjectURL(new Blob([report()],{type:'text/plain'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('run').onclick=()=>simulate()
$('scale').onchange=()=>simulate(false)
$('scale').oninput=()=>$('pct').textContent=$('scale').value+'%'
$('scenario').oninput=()=>{$('parsed').textContent='Run to apply edits. Results still use the last run.'}
;['hour','district','layer','plan'].forEach(id=>$(id).oninput=draw)
document.querySelectorAll('#examples button').forEach((b,i)=>b.onclick=()=>{$('scenario').value=cases[i];simulate()})
$('play').onclick=()=>{
 if(timer){clearInterval(timer);timer=null;$('play').textContent='▶ Play'}
 else{timer=setInterval(()=>{$('hour').value=(+$('hour').value+1)%72;draw()},750);$('play').textContent='Ⅱ Pause'}
}
simulate()
