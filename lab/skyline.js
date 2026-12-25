/* East River · coordinates in metres east, north, up. No tile service. */
(()=>{
'use strict'
const TAU=Math.PI*2, clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
function rnd(i){const x=Math.sin(i*451.793)*16843.91;return x-Math.floor(x)}
const unpack=a=>Array.from({length:a.length/2},(_,i)=>[a[2*i],a[2*i+1]])
function geometry(data,low){
 const faces=[],lights=[]
 const face=(pts,kind=0,id=0)=>{
  const [a,b]=pts,dx=b[0]-a[0],dy=b[1]-a[1],w=Math.hypot(dx,dy)||1
  faces.push({pts,kind,id,side:(dy*.48+dx*.87)/w,w})
 }
 function layer(p,z){return p.map(([x,y])=>[x,y,z])}
 function shell(lo,hi,kind,id){
  for(let i=0;i<lo.length;i++){
   const j=(i+1)%lo.length
   face([lo[i],lo[j],hi[j],hi[i]],kind,id)
  }
 }
 function prism(p,z,h,kind,id,top=0){
  shell(layer(p,z),layer(p,h),kind,id)
  face(layer(p,h),top,id)
 }
 function bar(a,b,w,kind){
  let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1
  if(d<.01){dx=1;dy=0}
  const side=(p,s)=>[p[0]+s*dy/d,p[1]-s*dx/d,p[2]]
  const up=(p,s)=>[p[0],p[1],p[2]+s]
  face([side(a,w),side(b,w),side(b,-w),side(a,-w)],kind)
  if(Math.abs(a[2]-b[2])<d*2)face([up(a,-w),up(b,-w),up(b,w),up(a,w)],kind)
  else face([[a[0]-w,a[1],a[2]],[a[0]+w,a[1],a[2]],[b[0]+w,b[1],b[2]],[b[0]-w,b[1],b[2]]],kind)
 }
 function rect(x,y,w,d){return [[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]]}
 // Waterfront bulkhead, hydrographic land edge, mapped piers and a low esplanade.
 for(const p of data.ground)face(layer(unpack(p),2),0)
 for(const p of data.piers)prism(unpack(p),-.4,3,5,1,6)
 for(const chain of data.bank){
  const line=unpack(chain)
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i]
   face([[...a,-1],[...b,-1],[...b,4],[...a,4]],5)
   bar([...a,4],[...b,4],.45,7)
   const n=Math.floor(Math.hypot(b[0]-a[0],b[1]-a[1])/17)
   for(let j=0;j<n;j++){
    const pt=mix(a,b,j/n)
    lights.push([[...pt,7.2],1.4,0])
    if(!low)bar([...pt,3],[...pt,7.2],.35,6)
   }
  }
 }
 for(const [id,z,h,...ring] of data.blocks){
  if(low&&h<24)continue
  const p=unpack(ring)
  const x=p.reduce((s,a)=>s+a[0],0)/p.length,y=p.reduce((s,a)=>s+a[1],0)/p.length
  const scaled=(k,points=p)=>points.map(([u,v])=>[x+k*(u-x),y+k*(v-y)])
  const top=h+z
  if(id===1114961){
   // One WTC. Rotate the smaller roof 45° relative to the podium.
   const lower=layer(p,59)
   const upper=layer(p.map((a,i)=>mix(a,p[(i+1)%4],.5)),top)
   prism(p,2,59,3,id)
   for(let i=0;i<4;i++){
    const j=(i+1)%4
    face([lower[i],lower[j],upper[i]],4,id)
    face([upper[i],upper[j],lower[j]],4,id+2)
    bar(upper[i],upper[j],.9,10)
    bar(lower[j],upper[i],.6,3)
   }
   prism(scaled(.72,upper),top,top+6,3,id)
   for(let i=0;i<16;i++){
    const rim=a=>[x+15*Math.cos(a),y+15*Math.sin(a),top+12]
    bar(rim(i*TAU/16),rim((i+1)*TAU/16),1,3)
   }
   const apex=z+1776*.3048
   for(const [a,b,r] of [[top,top+32,3.3],[top+32,apex-22,2.1],[apex-22,apex,1.2]])bar([x,y,a],[x,y,b],r,10)
   lights.push([[x,y,apex],2.2,1])
   continue
  }
  const glass=id>=1000000&&h>95
  const steps=glass?(h>200?[.16,.74,1]:[.24,1]):h>140?[.22,.52,.79,.94,1]:h>58?[.64,.94,1]:[1]
  let prev=1
  for(let j=0;j<steps.length;j++){
   const k=glass?[1,.88,.79][j]:[1,.85,.72,.60,.42][j]
   const height=z+h*steps[j]
   prism(scaled(k),prev,height,glass?2:1,id)
   prev=height
  }
  if(h>65){
   prism(scaled(.26),top,top+Math.min(6,h*.024),3,id)
   if(h>165)lights.push([[x,y,top+6],.85,1])
  }
  // 40 Wall Street and 70 Pine have distinctive, tapered crowns.
  if(id===178750||id===671705){
   shell(layer(scaled(.43),top),layer(scaled(.07),top+19),3,id)
   bar([x,y,top+18],[x,y,top+33],.85,6)
  }
 }
 // Brooklyn Bridge. Project the survey axis onto the DOT main span.
 const [a,b]=data.towers,L=1595.5*.3048
 const heading=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(heading),s=Math.sin(heading)
 const P=(t,u,z=0)=>[(a[0]+b[0])/2+(t-L/2)*c-u*s,(a[1]+b[1])/2+(t-L/2)*s+u*c,z]
 const deck=t=>135*.3048+3-5.3*Math.pow(2*t/L-1,2)
 const box=(t,u,w,d,z,h,kind)=>prism(rect(t,u,w,d).map(([i,j])=>P(i,j)),z,h,kind,t+u,kind)
 for(const t of [0,L]){
  box(t,0,10.3,20,-1,4,5)
  box(t,0,9.4,18.8,4,9,8)
  box(t,0,8.6,18.3,9,36.2,8)
  for(const z of [5,9,34.5,37])box(t,0,9.6,19,z,z+.85,9)
  for(const u of [-15.4,0,15.4]){
   box(t,u,8,2.8,36,77,8)
   box(t,u,8.6,3.1,72,78.5,9)
   box(t,u,8,2.7,78.5,80,8)
   lights.push([P(t,u,80.2),1.4,1])
  }
  // Build the masonry above four pointed half-arches, leaving the openings empty.
  for(const u of [-7.7,7.7])for(const sign of [-1,1]){
   const arch=q=>[u+sign*5.0*(1-Math.pow(q,2.15)),52.2+16.6*q]
   for(let j=0;j<12;j++){
    const [x,z]=arch(j/12),[xx,zz]=arch((j+1)/12)
    const edge=k=>[P(t+k,x,z),P(t+k,xx,zz),P(t+k,xx,73),P(t+k,x,73)]
    for(const k of [-8,8]){
     face(edge(k),8,t)
     bar(P(t+k*1.02,x,z),P(t+k*1.02,xx,zz),.48,9)
    }
    face([P(t-8,x,z),P(t+8,x,z),P(t+8,xx,zz),P(t-8,xx,zz)],5)
   }
  }
  box(t,0,8.4,18,72,75,8)
  box(t,0,8.9,18.4,74.6,75.5,9)
  for(let j=-8;j<=8;j++)box(t,j*2,8.45,.24,71.8,74.6,9)
  bar(P(t,0,78),P(t,0,86),.14,6)
  for(const d of [-1,1])for(const u of [-15.4,0,15.4]){
   bar(P(t+d*8.1,u,41),P(t+d*8.1,u,64),.17,7)
  }
 }
 // Cross-bracing, stays, vertical suspenders and four main cable runs.
 const step=L/70
 for(let i=-71;i<119;i++){
  const t=i*step,v=t+step,y=deck(t),z=deck(v)
  face([P(t,-13,y),P(v,-13,z),P(v,13,z),P(t,13,y)],6)
  for(const side of [-1,1]){
   const u=13*side
   face([P(t,u,y-3),P(v,u,z-3),P(v,u,z),P(t,u,y)],5)
   for(const h of [-3,.15,2.1])bar(P(t,u,y+h),P(v,u,z+h),.26,6)
   bar(P(t,u,y-2.8),P(v,u,z+1.8),.17,9)
   if(!low)bar(P(v,u,z-2.8),P(t,u,y+1.8),.13,6)
   if(i%4===0){
    bar(P(t,u,y),P(t,u,y+5.7),.12,6)
    lights.push([P(t,u,y+5.7),1.15,0])
   }
  }
  if((i<-39||i>107)&&i%5===0)box(t,0,2.5,12.4,0,y-2,8)
 }
 const height=t=>t<0||t>L?78-54*Math.pow(Math.min(1,Math.max(-t,t-L)/280),.78):47+31*(2*t/L-1)**2
 for(const u of [-14,-2,2,14]){
  if(low&&Math.abs(u)===2)continue
  for(let i=-40;i<110;i++){
   const t=i*step,v=t+step
   bar(P(t,u,height(t)),P(v,u,height(v)),.39,6)
   if(i%2===0||!low)bar(P(t,u,deck(t)+.3),P(t,u,height(t)),.095,6)
   if(i%3===0&&Math.abs(u)===14)lights.push([P(t,u,height(t)+.45),.85,0])
  }
  for(const t of [0,L])for(const side of [-1,1]){
   for(let i=1;i<=12;i++){
    const v=t+side*(i*10+4)
    bar(P(t,u,76),P(v,u,deck(v)),.13,6)
   }
  }
 }
 return {faces,lights,P,deck,L}
}
const vs=`
attribute vec3 location3;
attribute vec4 wall;
attribute float distanceAlong;
uniform vec4 cam;
uniform vec4 lens;
varying vec4 mat;
varying vec4 loc;
void main(){
 vec3 diff=location3-cam.xyz;
 float depth=dot(diff.xy,vec2(-cos(cam.w),sin(cam.w)));
 float across=dot(diff.xy,vec2(sin(cam.w),cos(cam.w)));
 gl_Position=vec4(across*lens.x,diff.z*lens.y+depth*lens.z,depth*1.0004-2.0,depth);
 loc=vec4(distanceAlong,location3.z,depth,location3.x+location3.y);
 mat=wall;
}`
const fs=`
precision highp float;
varying vec4 mat;
varying vec4 loc;
uniform float sun;
uniform vec3 haze;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
void main(){
 float type=floor(mat.x+.5),id=mat.y;
 float side=mat.z*.5+.5;
 float height=loc.y;
 float mist=smoothstep(280.,3200.,loc.z);
 vec3 ink=mix(vec3(.033,.067,.115),vec3(.18,.26,.33),sun);
 vec3 color=ink;
 if(type==1.||type==2.||type==4.){
   bool glass=type>1.;
   float group=hash(vec2(id,2.));
   float tilt=side*side;
   vec3 sky=mix(vec3(.19,.36,.55),vec3(.69,.84,.96),sun);
   vec3 brick=mix(vec3(.095,.106,.155),vec3(.57,.46,.39),sun);
   color=glass?mix(ink,sky,.12+tilt*.66):mix(ink,brick,side*.7+group*.3);
   if(type==4.)color=mix(ink,sky,side*.92+.07);
   color+=.022*(group-.4);
   vec2 w=vec2(loc.x/(glass?2.65:3.15),height/(glass?3.98:3.4));
   vec2 cell=floor(w);
   vec2 uv=fract(w);
   float floorLight=hash(vec2(cell.y,id));
   float cluster=hash(vec2(floor(cell.x*.25)+id,cell.y));
   float bulb=hash(cell+id);
   float on=step(.28,floorLight)*step(.56+.3*group,cluster)*step(.23,bulb);
   float pane=step(.14,uv.x)*step(.15,uv.y)*step(uv.x,.87)*step(uv.y,.79);
   vec3 glow=mix(vec3(.63,.82,1.),vec3(1.,.76,.45),step(.28,cluster+floorLight-.7));
   color*=1.-pane*(glass?.06:.37);
   color+=glow*on*pane*(.48+bulb*.65)*(1.-sun*.85);
   if(glass){
    color*=.84+.16*step(.08,uv.x)*step(.12,uv.y);
    color+=.12*sky*step(.965,fract(w.x*.19));
   }
   if(type==4.)color+=vec3(.1,.13,.19)*step(.95,fract(height/23.));
 }else if(type==3.){
  color=ink+vec3(.06,.11,.16)*side;
 }else if(type==5.)color=ink*.62;
 else if(type==6.)color=ink*.45+vec3(.042,.045,.063)*side;
 else if(type==7.)color=vec3(.98,.59,.25)*(.95-sun*.4);
 else if(type==8.||type==9.){
   vec2 blocks=vec2(loc.w/2.3+mod(floor(height/.85),2.)*.5,height/.85);
   float d=hash(floor(blocks));
   vec3 stone=mix(vec3(.23,.20,.21),vec3(.73,.66,.55),sun);
   color=mix(ink,stone,.35+.40*side+.16*d);
   color+=vec3(.42,.23,.065)*(1.-sun)*max(0.,1.-abs(height-45.)/24.)*(.25+.75*side);
   if(type==9.)color*=1.35;
   else color*=.77+.23*step(.07,fract(blocks.y))*step(.04,fract(blocks.x));
 }else if(type==10.)color=vec3(.85,.91,1.);
 color=mix(color,haze,.47*mist+.08*smoothstep(500.,1700.,loc.z)*(1.-smoothstep(0.,160.,height)));
 gl_FragColor=vec4(color,1.);
}`
function gpu(gl,mesh){
 const prog=gl.createProgram()
 for(const [k,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const sh=gl.createShader(k)
  gl.shaderSource(sh,src);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
  gl.attachShader(prog,sh)
 }
 gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog)
 const n=mesh.faces.reduce((s,f)=>s+(f.pts.length-2)*3,0)
 const arr=new Float32Array(n*8)
 let j=0
 for(const f of mesh.faces){
  function vertex(i){
   const [x,y,z]=f.pts[i]
   arr[j++]=x;arr[j++]=y;arr[j++]=z
   arr[j++]=f.kind;arr[j++]=f.id%997;arr[j++]=f.side;arr[j++]=f.w
   arr[j++]=(i===1||i===2)?f.w:0
  }
  for(let i=1;i<f.pts.length-1;i++){vertex(0);vertex(i);vertex(i+1)}
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW)
 for(const [name,count,start] of [['location3',3,0],['wall',4,3],['distanceAlong',1,7]]){
  const l=gl.getAttribLocation(prog,name)
  gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,count,gl.FLOAT,false,32,start*4)
 }
 const uni=k=>gl.getUniformLocation(prog,k)
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
 return ({cam,f,w,h,level,sun,haze})=>{
  gl.viewport(0,0,w,h)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform4fv(uni('cam'),cam)
  gl.uniform4f(uni('lens'),2*f/w,2*f/h,1-2*level/h,0)
  gl.uniform1f(uni('sun'),sun);gl.uniform3fv(uni('haze'),haze)
  gl.drawArrays(gl.TRIANGLES,0,n)
 }
}
function fallback(ctx,mesh,{project,w,h,sun}){
 const list=[]
 for(const face of mesh.faces){
  const pts=face.pts.map(project)
  if(pts.some(p=>p[2]<5)||pts.every(p=>p[0]<0)||pts.every(p=>p[0]>w))continue
  list.push({...face,pts,d:pts.reduce((s,p)=>s+p[2],0)/pts.length})
 }
 list.sort((a,b)=>b.d-a.d)
 ctx.clearRect(0,0,w,h)
 for(const {pts,kind,id,side,d} of list){
  const [a,b,c]=pts,lit=side*.5+.5
  const glass=kind===2||kind===4
  const tone=kind===7?65:kind===10?90:kind===8||kind===9?20+lit*11+sun*32:
   (glass?14+18*lit:6+7*lit)+clamp(d/3000)*19+sun*22
  ctx.fillStyle='hsl('+(kind===7||kind===8||kind===9?32:211)+' '+(kind===7?90:glass?42:28)+'% '+tone+'%)'
  ctx.beginPath();ctx.moveTo(a[0],a[1])
  for(const p of pts.slice(1))ctx.lineTo(p[0],p[1])
  ctx.closePath();ctx.fill()
  if(kind===6){ctx.strokeStyle='#0a1628';ctx.lineWidth=.55;ctx.stroke()}
  if(kind>=1&&kind<=2&&Math.abs(a[0]-b[0])>3&&b[1]-c[1]>5){
   const count=Math.abs(a[0]-b[0])/2.5,rows=(b[1]-c[1])/2.8
   ctx.fillStyle='rgba(255,205,129,'+(.74-.5*sun)+')'
   for(let j=1;j<rows;j++){
    if(rnd(j+id)<.42)continue
    for(let i=1;i<count;i++)if(rnd(id+j*31+i)>.65){
     const u=i/count,v=j/rows
     ctx.fillRect(a[0]*(1-u)+b[0]*u,((1-u)*a[1]+u*b[1])*(1-v)+((1-u)*pts[3][1]+u*c[1])*v,1.4,1.2)
    }
   }
  }
 }
}
const palette={
 blue:['#091733','#244e89','#906e99','#faad88','#152c47',0],
 dawn:['#273656','#ae7d9b','#ffa293','#ffda9c','#524262',.32],
 day:['#3684ba','#84b8dc','#adcbe0','#f4dcc0','#30638c',1],
 night:['#02081a','#0a1635','#143053','#3c425e','#061023',0]
}
const create=()=>document.createElement('canvas')
function skyline(host){
 const view=host.querySelector('canvas'),ctx=view.getContext('2d',{alpha:false})
 const surface=create(),still=create(),base=still.getContext('2d')
 const forced=location.search.includes('flat=1')
 const gl=!forced&&surface.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true})
 const mesh=geometry(window.NYHarbor,!gl)
 let render=null
 if(gl)try{render=gpu(gl,mesh)}catch(e){console.warn('Using simplified skyline',e.message)}
 const flat=create()
 const label=host.querySelector('[data-view]')
 const metrics={renderer:render?'WebGL':'Canvas',faces:mesh.faces.length,frames:[],intervals:[],builds:[]}
 host.metrics=metrics
 let phase=host.querySelector('[data-light]')?.value||'blue' ,pan=0,zoom=1,down=null,shown=false,closed=host.dataset.closed==="true"
 let w,h,level,f,cam,project,current,paused=matchMedia('(prefers-reduced-motion:reduce)').matches
 let token,last=0,dt=0
 const lights=[]
 function lamp(cx,x,y,r,color){
  const halo=cx.createRadialGradient(x,y,.1,x,y,r*4)
  halo.addColorStop(0,color);halo.addColorStop(.27,color+'6d');halo.addColorStop(1,color+'00')
  cx.fillStyle=halo;cx.fillRect(x-r*4,y-r*4,8*r,8*r)
  cx.fillStyle=color;cx.beginPath();cx.arc(x,y,r*.65,0,TAU);cx.fill()
 }
 function rebuild(){
  const start=performance.now()
  const size=view.getBoundingClientRect()
  if(size.width<1)return
  const ratio=Math.min(1.65,devicePixelRatio,1900/size.width)
  w=Math.round(size.width*ratio);h=Math.round(size.height*ratio)
  for(const canvas of [view,still,render?surface:flat]){
   if(canvas.width!==w)canvas.width=w
   if(canvas.height!==h)canvas.height=h
  }
  level=Math.round(h*.705)
  f=Math.min(w*.80,h*2.10)*zoom
  cam=[812+pan*80,-70+pan*118,12,.11-pan*.16]
  const [x,y,z,a]=cam,c=Math.cos(a),s=Math.sin(a)
  project=([X,Y,Z])=>{
   const depth=(x-X)*c+(Y-y)*s
   return [w/2+f*((X-x)*s+(Y-y)*c)/depth,level-f*(Z-z)/depth,depth]
  }
  const [top,mid,air,low,river,sun]=current=palette[phase]
  const haze=low.match(/[0-9a-f]{2}/g).map(v=>parseInt(v,16)/255)
  const sky=base.createLinearGradient(0,0,0,level)
  for(const [stop,color] of [[0,top],[.46,mid],[.77,air],[1,low]])sky.addColorStop(stop,color)
  base.fillStyle=sky;base.fillRect(0,0,w,h)
  for(let i=0;i<190;i++){
   const x=rnd(i+2)*w,y=rnd(i+12)*level*.78
   base.fillStyle='rgba(237,245,255,'+rnd(i+38)*(.46-sun*.4)+')'
   base.fillRect(x,y,1,1)
  }
  // Fine cirrus and warm atmospheric bands.
  for(let i=1;i<70;i++){
   const x=rnd(i)*w,y=(.28+.67*rnd(i+33))*level
   const extent=(.04+.24*rnd(i+48))*w
   const stripe=base.createLinearGradient(x-extent,y,x+extent,y)
   stripe.addColorStop(0,'#ffdec000');stripe.addColorStop(.56,'#ffdace0b');stripe.addColorStop(1,'#ffdace00')
   base.fillStyle=stripe;base.fillRect(x-extent,y,2*extent,1+rnd(i)*4)
  }
  const args={cam,f,w,h,level,project,sun,haze}
  if(render){render(args);base.drawImage(surface,0,0)}
  else{fallback(flat.getContext('2d'),mesh,args);base.drawImage(flat,0,0)}
  lights.length=0
  for(const [point,r,type] of mesh.lights){
   const [u,v,d]=project(point)
   if(d<50||u<0||u>w||v<0||v>h)continue
   const col=type?'#ff5244':'#ffcc83'
   if(sun<.85)lamp(base,u,v,r*clamp(f/d,.64,1.55),col)
   if(!type&&(point[2]<10||d<650&&r>1))lights.push([u,v,col,d])
  }
  if(closed){
   for(const t of [0,mesh.L]){
    const [x,y]=project(mesh.P(t,0,mesh.deck(t)+3))
    lamp(base,x,y,3,'#ff5d43')
   }
  }
  if(label)label.textContent=metrics.renderer==='Canvas'?'Simplified 3D':'3D'
  paint(dt)
  if(metrics.builds.length<100)metrics.builds.push(performance.now()-start)
  host.dataset.ready=metrics.renderer
  if(!metrics.ready)metrics.ready=performance.now()
 }
 function paint(t){
  ctx.drawImage(still,0,0)
  const [,,,,river,sun]=current
  const start=level+Math.floor(f*.015)
  ctx.fillStyle=river;ctx.fillRect(0,start,w,h-start)
  ctx.globalAlpha=.56
  for(let y=start;y<h;y+=2){
   const q=(y-start)/(h-start)
   const phase=Math.sin(y*.7+t*.0018)+Math.cos(y*.35+t*.0015)
   const dx=phase*(1+q*5)+Math.sin(y*y+t*.003)*(3+q*17)
   const src=Math.max(0,level-(y-start)*1.32+dx*.7)
   ctx.drawImage(still,0,src,w,1.6,dx-25,y,w+50,2)
  }
  ctx.globalAlpha=1
  const gradient=ctx.createLinearGradient(0,start,0,h)
  gradient.addColorStop(0,river+'40');gradient.addColorStop(1,river+'b8')
  ctx.fillStyle=gradient;ctx.fillRect(0,start,w,h-start)
  for(let i=0;i<w*.9;i++){
   const v=rnd(i+91),u=(rnd(i+47)*w+Math.sin(t*.001+v*50)*10+w)%w
   ctx.fillStyle=i%3?'#071b3540':'#a3d0f536'
   ctx.fillRect(u,start+v*(h-start),2+v*rnd(i)*29,1+v*.8)
  }
  if(sun<.85)for(let i=0;i<lights.length;i+=2){
   const [x,y,color,d]=lights[i]
   for(let j=1;j<(d<700?55:26);j++){
    const v=rnd(51*i+j)
    ctx.fillStyle=color
    ctx.globalAlpha=(1-v)*(.32+.45*rnd(j+i))*(.7+.3*Math.sin(3*v+t*.002+j))
    ctx.fillRect(x+Math.sin(16*j+t*.002+i)*(1+9*v),start+v*(h-start)*(d<700?1:.6),1+v*9,1+v)
   }
  }
  ctx.globalAlpha=1
 }
 function animate(now){
  token=0
  if(paused||!shown||document.hidden)return
  if(now-last>=48&&w){
   const t=performance.now()
   if(last&&metrics.intervals.length<250)metrics.intervals.push(now-last)
   dt+=Math.min(100,now-last);last=now
   paint(dt)
   if(metrics.frames.length<250)metrics.frames.push(performance.now()-t)
  }
  token=requestAnimationFrame(animate)
 }
 function sync(){
  cancelAnimationFrame(token);last=0
  if(!paused&&shown&&!document.hidden)token=requestAnimationFrame(animate)
  const b=host.querySelector('[data-pause]')
  if(b){b.textContent=paused?'Play water':'Pause water';b.setAttribute('aria-pressed',!paused)}
 }
 let queued=false
 function move(v){pan=clamp(v,-1,1);if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;rebuild()})}}
 view.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return
  down=[e.clientX,pan,e.clientY]
  view.setPointerCapture(e.pointerId)
 })
 // Hit test the projected span and stone towers in CSS pixels.
 view.addEventListener('pointerup',e=>{
  if(!down||!project||Math.hypot(e.clientX-down[0],e.clientY-down[2])>6)return
  const rect=view.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
  for(let j=-24;j<=100;j++){
   const t=mesh.L*j/80
   const [u,v,d]=project(mesh.P(t,0,mesh.deck(t)))
   if(d<15)continue
   const tower=j===0||j===80
   if(Math.abs(u*rect.width/w-x)<(tower?22:12)&&Math.abs(v*rect.height/h-y)<(tower?f*44*rect.height/(d*h):18)){
    host.querySelector('.riverAction')?.click()
    return
   }
  }
 })
 view.addEventListener('pointermove',e=>{
  if(!down)return
  const next=down[1]+(down[0]-e.clientX)/view.clientWidth*2
  if(Math.abs(next-pan)>.018)move(next)
 })
 view.onlostpointercapture=()=>down=null
 view.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight','Home','+','-'].includes(e.key)){
   e.preventDefault()
   if(e.key==='Home'){zoom=1;move(0)}
   else if(e.key==='+'||e.key==='-'){zoom=clamp(zoom+(e.key==='+'?.1:-.1),.8,1.5);rebuild()}
   else move(pan+(e.key==='ArrowLeft'?-.2:.2))
  }
 }
 host.querySelector('[data-pause]')?.addEventListener('click',()=>{paused=!paused;sync()})
 host.querySelector('[data-reset]')?.addEventListener('click',()=>{zoom=1;move(0)})
 host.querySelector('[data-light]')?.addEventListener('change',e=>{phase=e.target.value;rebuild()})
 host.setSky=(next,blocked)=>{
  if(next===phase&&closed===blocked)return
  phase=next;closed=blocked
  const select=host.querySelector('[data-light]')
  if(select)select.value=phase
  rebuild()
 }
  surface.addEventListener("webglcontextlost",()=>{render=null;metrics.renderer="Canvas";rebuild()})
 new ResizeObserver(()=>rebuild()).observe(view)
 new IntersectionObserver(entries=>{shown=entries[0].isIntersecting;sync()}).observe(view)
 document.addEventListener('visibilitychange',sync)
 sync()
}
// Let the controls paint before constructing the mesh, including on software GL.
requestAnimationFrame(()=>setTimeout(()=>{
 document.querySelectorAll('[data-sky]').forEach(skyline)
},0))
})()
