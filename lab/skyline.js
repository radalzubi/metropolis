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
    bar([...pt,3],[...pt,7.2],.35,6)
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
   const upper=layer(scaled(.92,p.map((a,i)=>mix(a,p[(i+1)%4],.5))),top)
   prism(p,2,59,3,id)
   for(let i=0;i<4;i++){
    const j=(i+1)%4
    face([lower[i],lower[j],upper[i]],4,id)
    face([upper[i],upper[j],lower[j]],4,id+2)
    bar(upper[i],upper[j],.9,10)
    bar(lower[j],upper[i],.72,10)
    bar(lower[i],upper[i],.65,10)
    for(let q=1;q<12;q++){
     const u=q/12
     bar(mix(lower[i],lower[j],u),mix(upper[i],upper[j],u),.34,3)
    }
    for(const z of [top-9,top-4,top]){
     const f=(z-59)/(top-59)
     bar(mix(lower[i],upper[i],f),mix(lower[j],upper[i],f),1.1,10)
     bar(mix(lower[j],upper[i],f),mix(lower[j],upper[j],f),1.1,10)
    }
   }
   prism(scaled(.72,upper),top,top+6,3,id)
   for(let i=0;i<16;i++){
    const rim=a=>[x+15*Math.cos(a),y+15*Math.sin(a),top+12]
    bar(rim(i*TAU/16),rim((i+1)*TAU/16),1,10)
    const p=rim(i*TAU/16)
    bar(p,[p[0],p[1],top],.65,3)
   }
   const apex=z+1776*.3048
   for(const [a,b,r] of [[top,top+32,3.3],[top+32,apex-22,2.1],[apex-22,apex,1.2]])bar([x,y,a],[x,y,b],r,10)
   lights.push([[x,y,apex],2.2,1],[ [x,y,top+12],.7,1 ])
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
 const deck=t=>{
  if(t>=0&&t<=L)return 135*.3048+3-5.3*Math.pow(2*t/L-1,2)
  const approach=Math.max(-t,t-L)
  return Math.max(9,135*.3048+3-5.3-.046*approach)
 }
 const box=(t,u,w,d,z,h,kind)=>prism(rect(t,u,w,d).map(([i,j])=>P(i,j)),z,h,kind,t+u,kind)
 for(const t of [0,L]){
  box(t,0,10.3,20,-1,4,5)
  box(t,0,9.4,18.8,4,9,8)
  box(t,0,8.6,18.3,9,36.2,8)
  box(t,0,8.1,17.9,36,38.8,8)
  for(const z of [10,18,26,32,35.6])box(t,0,8.77,18.42,z,z+.21,9)
  for(const z of [70.8,71.4,73.8,75.4])box(t,0,4.3,18.42,z,z+.29,9)
  for(const z of [5,9,34.5,37])box(t,0,9.6,19,z,z+.85,9)
  for(const u of [-15.4,0,15.4]){
   box(t,u,3.6,2.3,36,77,8)
   box(t,u,4.1,2.6,37,39,9)
   box(t,u,4.1,2.55,52,52.65,9)
   for(const d of [-1,1]){
    for(const v of [-2.24,2.24]){
     bar(P(t+d*3.66,u+v,39),P(t+d*3.66,u+v,52),.2,9)
    }
   }
   box(t,u,4.6,3.1,72,78.5,9)
   box(t,u,4,2.7,78.5,80,8)
   lights.push([P(t,u,80.2),1.4,1])
  }
  // Build the masonry above four pointed half-arches, leaving the openings empty.
  for(const u of [-7.7,7.7])for(const sign of [-1,1]){
   const arch=q=>[u+sign*5.45*(1-Math.pow(q,2.35)),52.2+17.2*q]
   for(let j=0;j<12;j++){
    const [x,z]=arch(j/12),[xx,zz]=arch((j+1)/12)
    const edge=k=>[P(t+k,x,z),P(t+k,xx,zz),P(t+k,xx,73),P(t+k,x,73)]
    for(const k of [-3.6,3.6]){
     face(edge(k),8,t)
     bar(P(t+k*1.055,x,z),P(t+k*1.055,xx,zz),.48,9)
    }
    face([P(t-3.6,x,z),P(t+3.6,x,z),P(t+3.6,xx,zz),P(t-3.6,xx,zz)],5)
   }
  }
  box(t,0,3.9,18,72,75,8)
  box(t,0,4.5,18.4,74.6,75.5,9)
  for(let j=-8;j<=8;j++)box(t,j*2,4.15,.24,71.8,74.6,9)
  bar(P(t,0,78),P(t,0,86),.14,6)
  for(const d of [-1,1])for(const u of [-15.4,0,15.4]){
   bar(P(t+d*3.71,u,40),P(t+d*3.71,u,53),.13,7)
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
    bar(P(t,u,y),P(t,u,y+5.7),.28,6)
    lights.push([P(t,u,y+5.7),1.15,0])
   }
  }
  if((i<-25||i>96)&&i%5===0){
   box(t,0,4,12.4,-1,y-2,8)
   box(t,0,5,13,y-5,y-3,9)
  }
  if(i===-39||i===109){
   box(t,0,25,16,-1,y-1,8)
   box(t,0,26,17,y-5,y-3,9)
   for(const side of [-1,1])box(t,side*14,19,2,y-1,y+6,8)
  }
 }
 const height=t=>t<0||t>L?78-49*Math.pow(Math.min(1,Math.max(-t,t-L)/280),.78):47+31*(2*t/L-1)**2
 for(const u of [-14,-2,2,14]){
  if(low&&Math.abs(u)===2)continue
  for(let i=-40;i<110;i++){
   const t=i*step,v=t+step
   bar(P(t,u,height(t)),P(v,u,height(v)),.39,6)
   if(i%2===0||!low)bar(P(t,u,deck(t)+.3),P(t,u,height(t)),.095,6)
   if(i%3===0&&Math.abs(u)===14)lights.push([P(t,u,height(t)+.45),.85,0])
  }
  for(const t of [0,L])for(const side of [-1,1]){
   for(let i=1;i<=9;i++){
    const v=t+side*(i*12+12)
    bar(P(t,u,76),P(v,u,deck(v)),.095,6)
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
   if(type==4.)color=mix(ink,sky,side*.81+.06)*(.82+.30*step(.5,mod(id,4.)));
   color+=.022*(group-.4);
   vec2 w=vec2(loc.x/(glass?2.65:3.15),height/(glass?3.98:3.4));
   vec2 cell=floor(w);
   vec2 uv=fract(w);
   float floorLight=hash(vec2(cell.y,id));
   float cluster=hash(vec2(floor(cell.x*.25)+id,cell.y));
   float bulb=hash(cell+id);
   float band=hash(vec2(floor(cell.y/3.),id+41.));
   float on=step(.24,floorLight)*step(.48+.31*group+.21*step(.77,band),cluster)*step(.18,bulb);
   float pane=step(.14,uv.x)*step(.15,uv.y)*step(uv.x,.87)*step(uv.y,.79);
   vec3 glow=mix(vec3(.52,.8,1.),vec3(1.,.70,.34),step(.40,band+.12*floorLight));
   if(type!=4.&&fract(height/61.)>.94)on*=.28;
   color*=1.-pane*(glass?.06:.37);
   color+=glow*on*pane*(.48+bulb*.65)*(1.-sun*.85);
   if(glass){
    color*=.84+.16*step(.08,uv.x)*step(.12,uv.y);
    color+=.12*sky*step(.965,fract(w.x*.19));
   }
   if(type==4.)color+=vec3(.1,.13,.19)*step(.95,fract(height/23.));
   color*=.82+.18*smoothstep(0.,140.,height);
 }else if(type==3.){
  color=ink+vec3(.05,.09,.13)*side;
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
// Software triangle rasterizer. Interpolate reciprocal depth at pixel centres,
// then reconstruct perspective-correct wall coordinates for the masonry and windows.
// WebGL uses the same coarse depth pass for light occlusion, without shading.
function raster(ctx,mesh,{project,w,h,sun,haze}){
 const depth=new Float32Array(w*h)
 const img=ctx?.createImageData(w,h),pix=img?.data
 const sky=haze.map(v=>255*v)
 const hash=(x,y)=>((Math.imul(x,73856093)^Math.imul(y,19349663))>>>0)%1021/1021
 for(const {pts,kind:k,id,side,w:width} of mesh.faces){
  if(!ctx&&k===6&&width<12)continue
  const v=pts.map((point,i)=>{
   const [x,y,d]=project(point)
   return [x,y,1/d,point[2]/d,(i===1||i===2?width:0)/d]
  })
  if(v.some(p=>p[2]<=0))continue
  const s=.5+side*.5,g=rnd(id+1),glass=k===2||k===4,stone=k===8||k===9
  let R=12+sun*33,G=21+sun*41,B=36+sun*42
  if(k===1){
   R+=s*(17+sun*76)+g*10;G+=s*(8+sun*49)+g*8;B+=s*(7+sun*32)
  }else if(glass){
   const sheen=(k===4?.7+.25*(id%4>1):.56)*s*s+.12
   R+=sheen*(52+sun*95);G+=sheen*(86+sun*86);B+=sheen*(134+sun*52)
  }else if(k===3){R+=7;G+=16;B+=26}
  else if(k===5||k===6){R*=.59;G*=.57;B*=.58}
  else if(k===7||k===10){R=245;G=k===7?171:232;B=k===7?91:252}
  else if(stone){
   const scale=(k===9?1.24:1)*(.45+.59*s)
   R=(65+134*sun)*scale;G=(61+116*sun)*scale;B=(65+79*sun)*scale
  }
  for(let j=1;j<v.length-1;j++){
   const a=v[0],b=v[j],c=v[j+1]
   const left=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5))
   const right=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5))
   if(left>right)continue
   const top=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5))
   const bottom=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5))
   if(top>bottom)continue
   const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1]
   const area=bx*cy-cx*by
   if(Math.abs(area)<.00001)continue
   const dx=cy/area,ex=-by/area
   for(let y=top;y<=bottom;y++){
    let u=(left+.5-a[0])*dx-(y+.5-a[1])*cx/area
    let q=(left+.5-a[0])*ex+(y+.5-a[1])*bx/area
    for(let x=left;x<=right;x++,u+=dx,q+=ex){
     if(u<0||q<0||u+q>1)continue
     const m=1-u-q,i=y*w+x,D=m*a[2]+u*b[2]+q*c[2]
     if(D<=depth[i])continue
     depth[i]=D
     if(!pix)continue
     const d=1/D,z=(m*a[3]+u*b[3]+q*c[3])*d,t=(m*a[4]+u*b[4]+q*c[4])*d
     let r=R,l=G,bv=B
     if(stone){
      const row=z/.82,floor=Math.floor(row),col=t/2.2+.5*(floor%2)
      const grout=row-floor<.10||col%1<.055
      const f=grout?.71:.88+.22*hash(Math.floor(col),floor)
      const lamp=(1-sun)*Math.max(0,1-Math.abs(44-z)/29)*(.25+.75*s)
      r=f*r+111*lamp;l=f*l+61*lamp;bv=f*bv+24*lamp
     }else if(k===1||glass){
      const row=z/(glass?3.94:3.45),col=t/(glass?2.6:3.2),F=Math.floor(row),C=Math.floor(col)
      if(col%1<.17||row%1<.2){r*=.8;l*=.79;bv*=.8}
      else if(hash(F,id)>.29&&hash(C>>2,F+id)>.53+.21*g&&hash(C,F+id)>.18){
       const power=(.55+.45*hash(F,C))*(1-.89*sun)
       const cool=hash(Math.floor(F/3),id+41)<.32
       r+=(cool?131:250)*power;l+=(cool?205:182)*power;bv+=(cool?255:99)*power
      }
     }
     if(k===1||glass){const shade=.8+.2*clamp(z/150);r*=shade;l*=shade;bv*=shade}
     const mist=Math.min(.52,Math.max(0,(d-500)/4500))*(1-.34*Math.min(1,z/240))
     pix[i*4]=r+(sky[0]-r)*mist
     pix[i*4+1]=l+(sky[1]-l)*mist
     pix[i*4+2]=bv+(sky[2]-bv)*mist
     pix[i*4+3]=255
    }
   }
  }
 }
 if(ctx)ctx.putImageData(img,0,0)
 return depth
}
function foreground(ctx,w,h,pan,sun){
 // The corner is an approximate park railing, not a surveyed street feature.
 // Place the vanishing point above the near water. The railing moves faster
 // than the distant towers but never occludes the road or the closure lights.
 const px=w*(.81-pan*.055),py=h*.89
 const point=(q,rise=0)=>[px+w*.27*q,py+h*.17*q-h*rise*(1+q*1.5)]
 const line=(a,b,width,tone)=>{
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b)
  ctx.strokeStyle=tone;ctx.lineWidth=width;ctx.stroke()
 }
 const shade=sun>.7?'#344551':'#0a172a'
 const lit=sun>.7?'#cad2ce':'#6a7990'
 ctx.fillStyle=shade
 ctx.beginPath();ctx.moveTo(...point(0));ctx.lineTo(...point(1.8));ctx.lineTo(w,h);ctx.lineTo(w,py-h*.05);ctx.closePath();ctx.fill()
 // The curb meets the water below the walking surface. Timber piles and
 // the far rail give the little foreground wedge a visible bearing.
 for(const q of [0,.14,.38,.8]){
  const a=point(q)
  line(a,[a[0],h],h*(.018+.018*q),shade)
  line(a,[a[0],h],h*.004,lit)
 }
 for(let j=0;j<=8;j++){
  const x=px+(w-px)*j/8,y=py-h*.05*j/8
  line([x,y],[x,y-h*.051],h*.006,shade)
 }
 for(const z of [.029,.053])line(point(0,z),[w,py-h*(z+.05)],h*.006,shade)
 line(point(0),point(1.8),h*.031,shade)
 line(point(0),point(1.8),h*.005,lit)
 line(point(0),[w,py-h*.05],h*.012,lit)
 for(let j=0;j<12;j++){
  const q=j/(17-j)
  const a=point(q),b=point(q,.051)
  line(a,b,Math.max(2,h*.008*(1+q)),shade)
  line([b[0]-1,b[1]],[a[0]-1,a[1]],.9,lit)
  if(j%3===0){
   line(point(q,.011),point(q+.05,.011),h*.006,sun>.7?'#bacac7':'#ecad69')
  }
 }
 for(const z of [.029,.053]){
  line(point(0,z),point(1.8,z),h*(z>.04?.009:.004),shade)
  line(point(0,z+.003),point(1.8,z+.003),1,lit)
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
 const shimmer=create(),texture=shimmer.getContext('2d')
 const bank=create(),railing=bank.getContext('2d')
 const label=host.querySelector('[data-view]')
 const metrics={renderer:render?'WebGL':'Canvas',faces:mesh.faces.length,frames:[],intervals:[],builds:[]}
 host.metrics=metrics
 let phase=host.querySelector('[data-light]')?.value||'blue' ,pan=0,zoom=1,down=null,shown=false,closed=host.dataset.closed==="true"
 let w,h,level,f,cam,project,current,paused=!!host.closest('#city')||matchMedia('(prefers-reduced-motion:reduce)').matches
 let token,last=0,dt=0,previousLamps=[]
 const lights=[]
 let bankDepth
 let lane=[],flow=Number(host.dataset.flow??.7)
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
  const ratio=size.width<590?2:Math.min(1.65,devicePixelRatio,1900/size.width)
  w=Math.round(size.width*ratio);h=Math.round(size.height*ratio)
  for(const canvas of [view,still,render?surface:flat]){
   if(canvas.width!==w)canvas.width=w
   if(canvas.height!==h)canvas.height=h
  }
  level=Math.round(h*.705)
  f=Math.min(w*.88,h*2.15)*zoom
  cam=[787+pan*58,-158+pan*96,11,.319-pan*.15]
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
  // Carry water to the far horizon, behind every bulkhead and jetty.
  base.fillStyle=river
  base.fillRect(0,level,w,h-level)
  // Fine cirrus and warm atmospheric bands.
  for(let i=1;i<70;i++){
   const x=rnd(i)*w,y=(.28+.67*rnd(i+33))*level
   const extent=(.04+.24*rnd(i+48))*w
   const stripe=base.createLinearGradient(x-extent,y,x+extent,y)
   stripe.addColorStop(0,'#ffdec000');stripe.addColorStop(.56,'#ffdace0b');stripe.addColorStop(1,'#ffdace00')
   base.fillStyle=stripe;base.fillRect(x-extent,y,2*extent,1+rnd(i)*4)
  }
  const args={cam,f,w,h,level,project,sun,haze}
  const depth=raster(render?null:flat.getContext("2d"),mesh,args)
  bankDepth=depth.slice(level*w,(level+1)*w)
  if(render){render(args);base.drawImage(surface,0,0)}
  else base.drawImage(flat,0,0)
  lights.length=0
  for(const [point,r,type] of mesh.lights){
   const [u,v,d]=project(point)
   if(d<50||u<0||u>w||v<0||v>h)continue
   if(depth[Math.floor(v)*w+Math.floor(u)]>1/(d-3))continue
   // A subpixel lamp post may disappear in the software depth pass.
   if(!render&&!type&&r===1.15&&sun<.85){
    const [x,y]=project([point[0],point[1],point[2]-5.7])
    base.strokeStyle='#19243b';base.lineWidth=.8
    base.beginPath();base.moveTo(x,y);base.lineTo(u,v);base.stroke()
   }
   const col=type?'#ff5244':'#ffcc83'
   if(sun<.85)lamp(base,u,v,r*clamp(f/d,.64,1.55),col)
   if(!type&&(point[2]<10||d<650&&r>1))lights.push([u,v,col,d])
  }
  // Keep the thin antenna legible even below one physical pixel.
  const tower=window.NYHarbor.blocks.find(b=>b[0]===1114961)
  const crown=unpack(tower.slice(3))
  const antenna=z=>project([0,1].map(i=>crown.reduce((v,p)=>v+p[i],0)/4).concat(z+tower[1]))
  const [ax,ay]=antenna(1776*.3048),[bx,by]=antenna(tower[2]+12)
  base.strokeStyle='#e9f4ffae';base.lineWidth=Math.max(1,f/1100)
  base.beginPath();base.moveTo(ax,ay);base.lineTo(bx,by);base.stroke()
  // Visibility along the near railing. The moving points are illustrative
  // commuter equivalents from this model hour. No individual trip is tracked.
  lane=[]
  previousLamps=[]
  for(let t=-260;t<=mesh.L+240;t++){
   const [x,y,d]=project(mesh.P(t,13.4,mesh.deck(t)+1.65))
   lane.push(d>18&&x>=0&&x<w&&y>0&&y<h&&depth[Math.floor(y)*w+Math.floor(x)]<=1/(d-1)?[x,y,clamp(f/d,.65,2)]:null)
  }
  if(closed){
   for(const t of [-17,mesh.L+17]){
    const [x,y,d]=project(mesh.P(t,13.8,mesh.deck(t)+2.5))
    if(d>0)lamp(base,x,y,clamp(f/d*2.1,2.1,4),'#ff563d')
   }
  }
  if(label)label.textContent=metrics.renderer==='Canvas'?'3D · Canvas':'3D · WebGL'
  // Cache the static city once per camera change. Only the river is repainted.
  ctx.drawImage(still,0,0)
  const waterline=level+Math.floor(f*.015)
  shimmer.width=w
  shimmer.height=h-waterline
  ripples(texture,w,h-waterline,sun)
  // The near bank only changes with the camera, never with the water clock.
  bank.width=w;bank.height=h-waterline
  railing.translate(0,-waterline)
  foreground(railing,w,h,pan,sun)
  paint(dt)
  if(metrics.builds.length<100)metrics.builds.push(performance.now()-start)
  host.dataset.ready=metrics.renderer
  if(!metrics.ready)metrics.ready=performance.now()
 }
 function ripples(surface,w,height,sun){
  for(let i=0;i<w*.9;i++){
   const v=rnd(i+91),u=rnd(i+47)*w
   surface.fillStyle=i%3?'#071b3540':'#a3d0f536'
   surface.fillRect(u,v*height,2+v*rnd(i)*29,1+v*.8)
  }
  // Broad glints align with projected tower centres, then the animated
  // displacement field breaks them into short streaks on the water.
  if(sun<.85)for(const [id,z,roof,...ring] of window.NYHarbor.blocks){
   if(roof<226)continue
   const p=unpack(ring),mid=[0,1].map(i=>p.reduce((v,a)=>v+a[i],0)/p.length)
   const [x,y,d]=project([...mid,z+roof])
   if(x<0||x>w||d<0)continue
   const rgb=id===1114961?'183,227,255':id%3?'255,186,91':'133,192,255'
   const radius=Math.max(9,36*f/d)
   surface.save()
   surface.translate(x,0)
   surface.transform(1,0,(rnd(id)-.5)*.16,height/radius,0,0)
   const strip=surface.createRadialGradient(0,0,0,0,0,radius)
   strip.addColorStop(0,'rgba('+rgb+',.39)')
   strip.addColorStop(.33,'rgba('+rgb+',.2)')
   strip.addColorStop(1,'rgba('+rgb+',0)')
   surface.fillStyle=strip
   surface.fillRect(-radius,0,2*radius,radius)
   surface.restore()
  }
  if(sun<.85)for(let i=0;i<lights.length;i++){
   const [x,y,color,d]=lights[i]
   for(let j=1;j<(d<700?48:33);j++){
    const v=rnd(51*i+j)
    surface.fillStyle=color
    surface.globalAlpha=(1-v)*(.32+.45*rnd(j+i))*(.7+.3*Math.sin(3*v+j))
    surface.fillRect(x+Math.sin(16*j+i)*(1+9*v),v*height*(d<700?1:.6),1+v*9,1+v)
   }
  }
 }
 // Illustrative passenger boat. This corridor clears the OTI shoreline and
 // hydro structures. It has no relationship to dispatch or measured service.
 function vessel(t,sun){
  const y=((t*.006+530)%700)-510
  const centre=[y+440,y,0]
  const [u,v,d]=project(centre)
  const scale=f/d
  if(d<60||u<-30*scale||u>w+110*scale)return
  // The direction of travel is northeast. Model the visible starboard
  // wall and stern in local metres, projecting through the same camera.
  const pt=(along,side,z)=>project([centre[0]+(along+side)*Math.SQRT1_2,
    y+(along-side)*Math.SQRT1_2,z]).slice(0,2)
  const path=(tone,points)=>{
   ctx.beginPath()
   for(const p of points)ctx.lineTo(...pt(...p))
   ctx.fillStyle=tone
   ctx.fill()
  }
  const side=(a,b,offset,low,high,tone)=>path(tone,[[a,offset,low],[a,offset,high],[b,offset,high],[b,offset,low]])
  const stern=(a,offset,low,high,tone)=>path(tone,[[a,-offset,low],[a,-offset,high],[a,offset,high],[a,offset,low]])
  ctx.save()
  // The bridge piers are vertical here. Use the nearest opaque surface
  // at the horizon to clip the boat as it passes behind a tower.
  const left=Math.max(0,Math.floor(u-115*scale)),right=Math.min(w,Math.ceil(u+30*scale))
  ctx.beginPath()
  let first=left
  for(let i=left;i<=right;i++){
   if(i===right||bankDepth[i]>1/(d-6)){
    if(i>first)ctx.rect(first,level,i-first,h-level)
    first=i+1
   }
  }
  ctx.clip()
  for(const sign of [-1,1]){
   for(let i=1;i<=65;i++){
    const a=-13-i-rnd(i+46)*13
    const b=sign*(3-i*.02-a*(.11+.11*rnd(i+34)))
    const [x,z]=pt(a,b,0)
    ctx.fillStyle='rgba(203,228,244,'+(.5*(1-i/66)*(.75+.25*Math.cos(i+t*.004)))+')'
    ctx.fillRect(x,z,scale*(1+2*rnd(i)),1)
   }
  }
  const white=sun>.7?'#f4f7ec':'#b5c4cc',blue=sun>.7?'#185680':'#132640'
  const warm=sun>.7?'#375875':'#ffcf87'
  path(blue,[[-15,4,0],[-15,4,2.4],[16,4,2.4],[13,4,0]])
  stern(-15,4,0,2.4,'#152035')
  side(-15,15,4,1.8,2.2,'#65d9ee')
  side(-13,11,3.7,2.4,5.1,white)
  stern(-13,3.7,2.4,5.1,'#697b91')
  side(-13,11,3.7,3,4.8,blue)
  for(let i=0;i<11;i++)side(-12+i*2.1,-10.36+i*2.1,3.7,3.3,4.55,i%4===2?'#53768a':warm)
  side(-6,9,3,5.1,5.55,white)
  stern(3,2.8,5.55,7.5,'#697b91')
  side(3,8.4,2.8,5.55,7.5,white)
  side(3.5,8.2,2.8,6,7.1,blue)
  side(3.9,4.2,0,7.5,9.4,white)
  if(sun<.85){
   lamp(ctx,...pt(4,0,9.4),1,'#fffada')
   lamp(ctx,...pt(9,3,5.6),1.2,'#52ecb1')
   for(let j=0;j<26;j++){
    const [x,z]=pt(rnd(j+11)*21-11,3,-3-j*.39)
    ctx.globalAlpha=(1-j/26)*(.33+.19*Math.sin(t*.003+j))
    ctx.fillStyle=warm
    ctx.fillRect(x,z,scale*(.8+rnd(j+5)*3),1)
   }
  }
  ctx.restore()
 }
 function paint(t){
  const [,,,,river]=current
  const start=level+Math.floor(f*.015)
  for(const [x,y] of previousLamps)ctx.drawImage(still,x,y,24,24,x,y,24,24)
  previousLamps=[]
  const n=closed||!flow?0:Math.ceil(5+21*flow)
  for(let i=0;i<n;i++){
   const q=(rnd(i+144)+(i%2?-1:1)*t*.000027+10000)%1
   const p=lane[Math.floor(q*lane.length)]
   if(!p)continue
   const [x,y,r]=p
   lamp(ctx,x,y,r*1.18,i%2?'#fff4c9':'#ff9272')
   previousLamps.push([Math.floor(x)-12,Math.floor(y)-12])
  }
  host.dataset.markers=previousLamps.length
  ctx.drawImage(still,0,level,w,start-level,0,level,w,start-level)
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
  // Offset bands independently to break up the vertical lamp streaks.
  for(let y=0;y<h-start;y+=3){
   const q=y/(h-start),dx=Math.sin(y*.6+t*.002)*(1+q*6)
   ctx.globalAlpha=.8+.2*Math.cos(t*.003+y*4)
   ctx.drawImage(shimmer,0,y,w,3,dx,y+start,w,3)
  }
  ctx.globalAlpha=1
  vessel(t,current[5])
  ctx.drawImage(bank,0,start)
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
  if(b){b.textContent=paused?'Play motion':'Pause motion';b.setAttribute('aria-pressed',!paused)}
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
  const nextFlow=Number(host.dataset.flow??.7)
  if(flow!==nextFlow&&w){
   flow=nextFlow
   if(next===phase&&closed===blocked)paint(dt)
  }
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
if(typeof module!=="undefined"){module.exports={geometry,raster};return}
// Let the controls paint before constructing the mesh, including on software GL.
requestAnimationFrame(()=>setTimeout(()=>{
 document.querySelectorAll('[data-sky]').forEach(host=>{
  const panel=host.closest('#city')
  if(!panel||panel.open)return skyline(host)
  function reveal(){
   if(!panel.open)return
   panel.removeEventListener('toggle',reveal)
   skyline(host)
  }
  panel.addEventListener('toggle',reveal)
 })
},0))
})()
