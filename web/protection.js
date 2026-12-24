/* Keep every score tied to a server-computed pair of identical shifts. */
'use strict';
const Coverage = (() => {
  const cache=new Map();
  let lastKey=null,lastLimit=6;
  const fixed=n=>n.toFixed(2);
  const gain=n=>(n>0?'+':'')+fixed(n);
  const entry=(title,act)=>{
    const value=x=>'<td><strong>'+gain(x.net)+'</strong><br><small>'+fixed(x.harmed)+' newly late</small></td>';
    return '<tr><th scope="row">'+title+'<br><small>'+nameOf(act)+'</small></th>'+value(act.fresh)+value(act.surge)+'</tr>'
  };
  async function open(played){
    const box=$('coverage');
    if(!box||box.dataset.status)return;
    box.dataset.status='pending';
    box.textContent='Matching decisions across 64 shifts…';
    const rules=played.config.rules;
    const key=JSON.stringify(rules);
    try{
      let d=cache.get(key);
      if(!d){
        d=await call('coverage',{rules});
        if(cache.size>=8) cache.delete(cache.keys().next().value);
        cache.set(key,d);
      }
      if(played!==forecast||!box.isConnected)return;
      const yours=d.actions.find(a=>a.loop===played.user.loop&&a.depart===played.user.depart);
      if(!yours)throw Error('Reopen the shift to match the chosen action.');
      box.innerHTML='<div class="cover-top"><div><span class="tag">Delay allowance · 64 additional shifts</span>'+
        '<h2>How much time can you afford to lose?</h2>'+
        '<p>Allow a longer drive and see when the planner would leave earlier. Every choice faces the same 32 regular days and the same 32 surges.</p></div>'+
        '<div class="cover-choice"><label for="buffer">Spare delay limit</label><output id="bound" for="buffer"></output>'+
        '<input type="range" id="buffer" min="0" max="12" step="1" value="6">'+
        '<div class="split"><small>0 min</small><small>12 min</small></div></div></div>'+
        '<div id="advice" role="status"></div><div class="scroll" tabindex="0"><table>'+
        '<caption>Mean change in on-time riders vs regular service</caption><thead><tr><th>Decision</th><th>Fresh days</th><th>Surges</th></tr></thead>'+
        '<tbody id="compare"></tbody></table></div><p id="tail" class="detail"></p><div class="replays" id="races"></div>'+
        '<details><summary>How this decision is tested</summary>'+
        '<p>Training uses the original 32 shifts, with the spare delayed up to the selected limit. The queue order stays fixed, so the longest drive gives the fewest on-time arrivals. We optimize that total and break ties by minimizing new late arrivals. Staffing covers the nominal run plus the larger of three minutes or the selected limit plus two road minutes.</p>'+
        '<p>The slider only changes the plan. Realized delays in these synthetic tests can exceed the limit. Fresh seeds 2100–2131 and surge seeds 2300–2331 were held apart from training. Regular service adds zero riders and makes nobody newly late. Compare the trade-off before choosing a limit. Reproduce the full paired rows with protection.py.</p></details>';
      if(lastKey===key)$('buffer').value=lastLimit;
      const update=()=>{
        lastKey=key;lastLimit=Number($('buffer').value);
        const b=d.bounds[Number($('buffer').value)],pick=d.actions[b.index],active=pick.loop===yours.loop&&pick.depart===yours.depart;
        $('bound').textContent=b.cap+' min';
        $('buffer').setAttribute('aria-valuetext',b.cap+' minutes');
        $('advice').innerHTML='<div><small>Choice under this limit</small><strong>'+nameOf(pick)+'</strong></div>'+
          (active?'<span>Already your choice</span>':'<button data-plan="'+b.index+'">Try on this shift →</button>');
        $('compare').innerHTML=entry('Your call',yours)+entry('Original planner',d.actions[d.frozen])+entry('Under this limit',pick);
        const v=pick.surge;
        const button=(l,seed)=>'<button data-panel-seed="'+seed+'" data-pick="'+b.index+'">'+l+' '+seed+' ↗</button>';
        $('races').innerHTML=button('Worst surge',v.seed)+button('Worst fresh day',pick.fresh.seed)+
          (v.over_budget.length?button('Over budget',v.over_budget[0]):'');
        $('tail').textContent='Duty budget exceeded on '+pick.fresh.over_budget.length+'/32 fresh days and '+v.over_budget.length+'/32 surges. Surges · '+v.losses+' of 32 shifts did worse than regular service. Worst net change '+signed(v.worst)+' on seed '+v.seed+'. A net gain can still hide newly late riders.';
      };
      $('buffer').oninput=update;
      box.dataset.status='ready';
      update();
    }catch(err){
      if(played!==forecast||!box.isConnected)return;
      delete box.dataset.status;
      box.replaceChildren();
      const retry=document.createElement('button');
      retry.textContent='Try comparison again';
      retry.onclick=()=>open(played);
      box.append('Comparison unavailable. ',retry);
    }
  }
  return {open}
})();
