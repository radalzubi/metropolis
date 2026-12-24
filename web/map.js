/* North-up, 1 unit ≈ 4.21 m. Anchor points are historical station coordinates.
   Street linework is an original generalized illustration, not routable geometry. */
'use strict';
const CityMap = (() => {
  const W=840,H=634, atlas=document.createElement('canvas');
  const point=(lat,lon)=>[(lon+74)*20000,(40.7065-lat)*26400];
  const york=point(40.701397,-73.986751), high=point(40.699337,-73.990531),
        atlantic=point(40.684460,-73.976890), jay=point(40.692338,-73.987342),
        yard=[592,205];
  const gold='#ffbc3e', mint='#64ecce', white='#f5f6ec', ink='#112630';
  const routes=[
    [york,[301,136],[323,142],[387,143],[401,151],[402,192],[454,193],[485,219],[557,184],yard],
    [atlantic,[486,563],[681,535],[649,249],[647,214],yard]
  ];
  const walk=[high,[194,163],[253,161],york];
  function path(c,pts,color,width=1,fill=false){
    c.beginPath(); pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.strokeStyle=color; c.lineWidth=width;
    if(fill){c.fillStyle=color;c.closePath();c.fill()}else c.stroke();
  }
  function text(c,label,x,y,size=15,color=white,bg=ink,align='left',weight=600){
    c.save();c.font=weight+' '+size+'px -apple-system, Helvetica, Arial, sans-serif';
    c.textAlign=align;c.textBaseline='middle';c.lineJoin='round';
    if(bg){c.lineWidth=5;c.strokeStyle=bg;c.strokeText(label,x,y)}
    c.fillStyle=color;c.fillText(label,x,y);c.restore();
  }
  function disc(c,p,r,color){
    c.fillStyle=color;c.beginPath();c.arc(...p,r,0,2*Math.PI);c.fill();
  }
  function rect(c,x,y,w,h,r,color){
    c.fillStyle=color;c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    c.fill();
  }
  const labels=[];
  function street(c,pts,label,xy,angle=0){
    path(c,pts,'#152b35',8);path(c,pts,'#42555a',4);
    if(label)labels.push([label,xy,angle])
  }
  function blocks(c,x,y,n,m,dx,dy,angle){
    c.save();c.translate(x,y);c.rotate(angle);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      rect(c,i*dx,j*dy,dx-4,dy-4,2,(i+j)%3?'#233940':'#21363d');
      path(c,[[i*dx+3,j*dy+3],[i*dx+dx-8,j*dy+3]],'#293f45',2)
    }
    c.restore()
  }
  let compact=false;
  function drawAtlas(small){
    labels.length=0;compact=small;atlas.width=W*2;atlas.height=H*2;
    const c=atlas.getContext('2d');c.scale(2,2);c.lineJoin='round';c.lineCap='round';
    c.fillStyle='#0c202b';c.fillRect(0,0,W,H);
    for(let i=-300;i<1000;i+=13)path(c,[[i,0],[i-280,340]],'#14303d',1);
    const coast=[[-10,238],[73,190],[98,120],[127,73],[202,69],[207,43],[370,35],[385,58],[391,112],[430,116],[465,45],[476,51],[446,121],[463,130],[492,86],[505,94],[485,135],[512,147],[518,154],[548,136],[594,179],[614,162],[559,110],[571,100],[627,148],[645,127],[570,61],[580,51],[651,109],[668,90],[591,18],[603,5],[692,84],[726,50],[694,-10],[860,-10],[860,648],[-10,648]];
    c.save();path(c,coast,'#32484e',1,true);c.clip();
    blocks(c,-15,232,11,16,37,52,.33);blocks(c,141,58,10,16,34,32,.03);
    blocks(c,385,232,17,12,33,56,-.12);blocks(c,661,90,10,9,35,49,-.54);
    blocks(c,483,157,6,3,31,21,-.5);
    path(c,[[396,139],[503,55],[667,40],[704,132],[731,199],[710,251],[409,239]],'#34474a',1,true);
    for(let i=0;i<7;i++){
      c.save();c.translate(421+i*38,170+(i%2)*41);c.rotate(-.58);
      rect(c,0,0,31,16,1,'#4e5f5d');rect(c,0,0,31,3,1,'#63706a');c.restore()
    }
    c.restore();
    path(c,coast,'#51646a',2);
    path(c,[[460,382],[550,370],[562,449],[465,461]],'#29524a',1,true);
    path(c,[[497,400],[501,410],[518,420],[511,442]],'#497265',2);
    path(c,[[143,214],[184,212],[169,266],[123,259]],'#284b44',1,true);
    street(c,[[-6,403],[180,397],[283,396],[389,468],[582,567],[820,674]],'Fulton St',[330,446],.54);
    street(c,[[278,40],[256,204],[253,402],[247,513]],'Jay St',[241,315],-1.54);
    street(c,[[199,62],[190,234],[136,394],[113,452]],'Adams St',[163,325],-1.26);
    street(c,[[72,186],[220,189],[428,194]],'Sands St',[325,179],.02);
    street(c,[[135,132],[304,136],[390,143],[403,150]],'York St',[337,113],.02);
    street(c,[[149,97],[385,102]]);
    street(c,[[402,137],[402,356],[432,393],[450,543]],'Navy St',[389,330],-1.57);
    street(c,[[233,247],[394,245],[746,256],[842,237]],'Flushing Ave',[558,263],.03);
    street(c,[[119,308],[341,299],[405,302],[845,307]],'Tillary St',[301,290],-.02);
    street(c,[[122,352],[403,356],[846,375]],'Myrtle Ave',[742,356],.04);
    street(c,[[188,458],[411,471],[835,447]],'DeKalb Ave',[601,477],-.05);
    street(c,[[100,566],[398,586],[839,577]],'Atlantic Ave',[325,567],.05);
    street(c,[[435,562],[840,512]],'Lafayette Ave',[589,573],-.13);
    street(c,[[650,226],[691,623]],'Clinton Ave',[706,414],1.465);
    street(c,[[561,251],[613,634]],'Carlton Ave',[569,382],1.44);
    street(c,[[59,-2],[215,131],[285,238],[340,371],[384,469],[535,650]],'Flatbush Ave',[355,388],1.136);
    street(c,[[-5,55],[102,161],[175,272],[203,316]]);
    path(c,[[69,142],[175,166],[277,212],[388,282],[509,296],[844,318]],'#162933',10);
    path(c,[[69,142],[175,166],[277,212],[388,282],[509,296],[844,318]],'#506267',4);
    c.setLineDash([4,5]);path(c,[[390,116],[403,240],[704,251],[744,196],[651,80]],'#adc0aa',1.5);c.setLineDash([]);
    if(!small){
      for(const [label,xy,angle] of labels){
        c.save();c.translate(...xy);c.rotate(angle);text(c,label,0,0,13,'#b0c3c6',ink,'center',500);c.restore()
      }
      text(c,'E A S T   R I V E R',89,40,13,'#668a99',null);
      text(c,'WALLABOUT  BAY',505,57,12,'#6e949f',null,'center');
      text(c,'V I N E G A R   H I L L',316,77,12,'#9aafb4',ink,'center');
      text(c,'D O W N T O W N',172,425,16,'#869da3',ink,'center');
      text(c,'B R O O K L Y N',172,447,16,'#869da3',ink,'center');
      text(c,'FORT GREENE',506,414,12,'#a9c6b7','#29524a','center');
      text(c,'PARK',506,431,12,'#a9c6b7','#29524a','center');
      text(c,'CLINTON HILL',753,498,12,'#8ca1a3',ink,'center');
      text(c,'SERVICE AREA',722,235,11,'#b9c8bc',ink,'center');
      disc(c,jay,5,white);text(c,'Jay St',241,384,14,white,ink,'right');
    }
    c.setLineDash([3,6]);path(c,walk,'#eddbbc',3);c.setLineDash([]);
    routes.forEach((p,i)=>{path(c,p,ink,12);path(c,p,i?mint:gold,small?7:5)});
    const s=small?27:17;
    [[york,gold],[atlantic,mint],[high,white],[yard,white]].forEach(([p,col])=>{
      disc(c,p,small?13:10,ink);disc(c,p,small?10:7,col);disc(c,p,3,ink)
    });
    text(c,'DUMBO',241,107,s+4,gold,ink,'right',800);
    text(c,'York St',241,131,s,white,ink,'right');
    text(c,'High St',169,211,s,white,ink,'right');
    text(c,'Atlantic Terminal',490,603,s+2,mint,ink,'left',700);
    text(c,'Navy Yard',577,small?126:139,s+4,white,ink,'center',800);
    text(c,'08:00  /  SHIFT',577,small?154:161,small?20:13,white,ink,'center');
    path(c,[[793,33],[785,56],[793,51],[801,56]],white,1,true);text(c,'N',793,72,14,white,ink,'center');
    path(c,[[38,583],[38,589],[157,589],[157,583]],white,2);
    text(c,'500 m',97,572,small?21:14,white,ink,'center');
  }
  function along(pts,f){
    const lengths=pts.slice(1).map(([x,y],i)=>Math.hypot(x-pts[i][0],y-pts[i][1]));
    let remain=lengths.reduce((a,b)=>a+b,0)*Math.min(1,Math.max(f,0));
    for(let i=0;i<lengths.length;i++){
      if(remain<=lengths[i]){
        const [x,y]=pts[i],dx=pts[i+1][0]-x,dy=pts[i+1][1]-y;
        return [x+dx*remain/lengths[i],y+dy*remain/lengths[i],Math.atan2(dy,dx)]
      }
      remain-=lengths[i]
    }
    return [...pts.at(-1),0]
  }
  function draw(canvas,run,t,focus,capacity){
    const box=canvas.getBoundingClientRect(), ratio=Math.min(2,window.devicePixelRatio||1);
    if(!box.width||!box.height)return;
    const small=box.width<525;
    if(!atlas.width||small!==compact||atlas.width===300)drawAtlas(small);
    const w=Math.round(box.width*ratio),h=Math.round(box.height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    const c=canvas.getContext('2d'), z=Math.min(w/W,h/H);
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
    c.setTransform(z,0,0,z,(w-W*z)/2,(h-H*z)/2);c.drawImage(atlas,0,0,W,H);
    const q=[0,0];let selected;
    for(const [id,r] of Object.entries(run.riders)){
      const i=+(r.loop!=='DUMBO'),color=i?mint:gold;
      if(t>=r.transfer&&t<r.ready&&r.delay>0){
        const [x,y]=along(walk,(t-r.transfer)/r.walk);
        disc(c,[x,y],id===focus?6:2.5,'#fff3da')
      }
      if(t>=r.ready&&(r.depart==null||t<r.depart)){
        const [x,y]=i?atlantic:york, n=q[i]++;
        const p=[x+(n%10)*7-32,y+(i?-1:1)*(20+Math.floor(n/10)*7)];
        disc(c,p,2.7,color);if(id===focus)selected=p
      }
    }
    for(const trip of run.trips){
      if(t<trip.depart||t>=trip.arrive)continue;
      const i=+(trip.loop!=='DUMBO'),[x,y,ang]=along(routes[i],(t-trip.depart)/(trip.arrive-trip.depart));
      const color=i?mint:gold, flagged=trip.board.includes(focus);
      c.save();c.translate(x,y);c.rotate(ang);
      if(trip.spare||flagged)disc(c,[0,0],22,'#ffffff42');
      if(small)c.scale(1.25,1.25);
      rect(c,-16,-10,32,20,6,ink);rect(c,-13,-7,26,14,4,trip.spare?white:color);
      rect(c,6,-5,4,10,1,ink);rect(c,-11,-3,15,6,1,ink);
      rect(c,-11,-3,15*(trip.board.length/capacity),6,1,white);
      c.restore();
      if(flagged)selected=[x,y];
      if(trip.spare)text(c,'+1',x,y-24,small?23:16,white,ink,'center');
    }
    if(selected){const [x,y]=selected;text(c,focus,x,y+27,small?21:15,white,ink,'center',800)}
    return q
  }
  return {draw}
})();
