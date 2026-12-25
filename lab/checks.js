// Counts are read from the same versioned evidence as the assignment.
(()=>{
 const {bridge,g}=evidence
 const sum=a=>a.reduce((a,b)=>a+b,0)
 const n=x=>Math.round(x).toLocaleString('en-US')
 const observed=g.filter(r=>r[4]!==null)
 const mae=i=>sum(observed.map(r=>Math.abs(r[i]-r[4])))/observed.length
 const terminal=g.find(r=>r[0]===289)
 const section=document.getElementById('field')
 section.innerHTML='<small>OUT-OF-SAMPLE CHECKS / HISTORICAL</small><h2>How far off were we?</h2>'+
 '<h3>Brooklyn Bridge · both directions</h3><p>Fit two weekdays, November 5–6, 2025. The highest complete hour carried '+n(bridge.cap)+' vehicles, a capacity proxy. On November 18 the hourly average profile predicted '+n(sum(bridge.hourly))+' vehicles versus '+n(sum(bridge.holdout))+' counted. Mean absolute error was '+n(sum(bridge.hourly.map((v,i)=>Math.abs(v-bridge.holdout[i])))/24)+' vehicles per hour.</p>'+
 '<p id="dispatched"></p><label>Inspect hour <input type="range" id="count-hour" min="0" max="23" value="8"></label> <output id="count-value"></output>'+
 '<div class="volume" aria-hidden="true">'+bridge.hourly.map((v,i)=>'<div><i style="height:'+100*v/bridge.cap+'%"></i><b style="height:'+100*bridge.holdout[i]/bridge.cap+'%"></b></div>').join('')+'</div>'+
 '<small>00:00 &nbsp; · &nbsp; LIME FIT &nbsp; / &nbsp; BLUE OBSERVED &nbsp; · &nbsp; 23:00</small>'+
 '<h3>G train · the transfer assumption failed</h3><p>During the <a href="https://www.mta.info/map/34261">July 2024 G suspension</a> the B98 replaced service between Court Square and Bedford–Nostrand. We expected displaced riders bound for five southern stops to re-enter at Bedford–Nostrand. The model predicted '+n(terminal[3])+' entries there. MTA recorded '+n(terminal[4])+', below June’s '+n(terminal[2])+'.</p>'+
 '<p>Station entries, 7–10 am. Six Tuesdays through Thursdays in June versus six in July. Across '+observed.length+' complete stations, the transfer rule missed by '+n(mae(3))+' entries on average versus '+n(mae(2))+' for unchanged demand. The other six stations lack full coverage. These are separate checks of counts, not validation of individual routes.</p>'+
 '<details><summary>Show stations and coverage</summary><div style="overflow:auto"><table><thead><tr><th>Complex</th><th>June</th><th>Predicted</th><th>July</th><th>Hours</th></tr></thead><tbody>'+g.map(([id,name,b,p,a,k])=>'<tr><td>'+name+'</td><td>'+n(b)+'</td><td>'+n(p)+'</td><td>'+(a===null?'Unscored':n(a))+'</td><td>'+k+'/18</td></tr>').join('')+'</tbody></table></div></details>'+
 '<p><a href="https://github.com/radalzubi/metropolis/blob/main/public/README.md">Inputs and misses</a> · <a href="https://github.com/radalzubi/metropolis/blob/main/public/evidence.py">Reproduce</a> · <a href="https://data.cityofnewyork.us/d/7ym2-wayt">DOT counts</a> · <a href="https://data.ny.gov/d/wujg-7c2s">MTA entries</a></p>'
 const hour=document.getElementById('count-hour')
 hour.oninput=()=>{
  const h=+hour.value
  document.getElementById('count-value').textContent=h+':00 · '+n(bridge.hourly[h])+' fit / '+n(bridge.holdout[h])+' observed'
  section.querySelectorAll('.volume div').forEach((el,i)=>el.classList.toggle('picked',i===h))
 }
 hour.oninput()
})()
