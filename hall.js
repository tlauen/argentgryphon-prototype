'use strict';
/* First-person rendering for prototype 1. Archive data and UI are shared in app.js. */
/* The hall is a lightweight software raycaster. All masonry, shelving, gates and
   lights are generated here at low resolution; there are no engine dependencies. */
const canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false});
const W=canvas.width,H=canvas.height,horizon=H*.45,wallScale=370;
const textureSize=64,textures={};
let randSeed=94;function random(){randSeed=(Math.imul(randSeed,1664525)+1013904223)>>>0;return randSeed/4294967296}
function texture(name,paint){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');paint(g);textures[name]=g.getImageData(0,0,64,64).data;}
function rect(g,x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
texture('stone',g=>{
 rect(g,0,0,64,64,'#242b24');for(let row=0;row<4;row++)for(let col=-1;col<3;col++){
  const x=col*32+(row%2)*16,y=row*16;const v=Math.floor(random()*14);rect(g,x+1,y+1,30,14,`rgb(${55+v},${59+v},${47+v})`);rect(g,x+2,y+1,28,1,'#78806b66');rect(g,x+30,y+2,1,12,'#10171088');
  for(let n=0;n<15;n++)rect(g,x+2+random()*28,y+2+random()*12,1+random()*3,1,random()>.5?'#a0a28322':'#080d0633');
 }
});
texture('shelf',g=>{
 rect(g,0,0,64,64,'#171d14');const palette=['#765443','#606142','#505e50','#886643','#4e5662','#624f5a','#77735c','#936d43','#3f5242'];
 for(let row=0;row<4;row++){
  let x=4;while(x<60){const w=2+Math.floor(random()*4),h=9+Math.floor(random()*4),y=row*16+14-h;const c=palette[Math.floor(random()*palette.length)];rect(g,x,y,w,h,c);rect(g,x,y,1,h,'#e3d09025');rect(g,x+1,y+2,w-1,1,'#ceb07988');if(w>3)rect(g,x+1,y+h-3,w-1,1,'#ceb07966');x+=w+1}
  rect(g,0,row*16+14,64,2,'#6a5537');rect(g,0,row*16+14,64,1,'#b1986655');
 }rect(g,0,0,3,64,'#4d3c28');rect(g,61,0,3,64,'#4d3c28');rect(g,1,0,1,64,'#ac8e4d55');
});
texture('wood',g=>{rect(g,0,0,64,64,'#3c3824');for(let x=0;x<64;x+=8){rect(g,x,0,1,64,'#181e13');rect(g,x+1,0,1,64,'#7a694033');for(let y=0;y<64;y+=3)rect(g,x+2+random()*4,y,1,3,'#161e1333')}});
texture('end',g=>{rect(g,0,0,64,64,'#303b2c');rect(g,8,0,48,64,'#3b4530');rect(g,10,0,1,64,'#7c805044');rect(g,53,0,1,64,'#7c805044');for(let i=0;i<3;i++){rect(g,17+i*11,12,6,35,'#837b44');rect(g,18+i*11,14,4,31,'#455039')}rect(g,17,47,28,3,'#9e9250');rect(g,26,20,11,17,'#baaa60');rect(g,29,17,5,23,'#c6ba77')});
texture('gate',g=>{g.clearRect(0,0,64,64);for(let x=4;x<64;x+=9){rect(g,x,0,3,64,'#2b332a');rect(g,x,0,1,64,'#a0a18b');rect(g,x+2,0,1,64,'#111a12');}for(const y of [10,49]){rect(g,0,y,64,4,'#3d4536');rect(g,0,y,64,1,'#8e9576')}rect(g,26,28,13,12,'#80703c');rect(g,30,31,4,6,'#2a3020');rect(g,29,23,7,6,'#8d8352');rect(g,31,24,3,4,'#303526')});
const worldWidth=9,worldDepth=29;
function cell(x,z){
 if(x<0||z<0||x>=worldWidth||z>=worldDepth)return {type:'stone'};
 if(z===28)return {type:x>=3&&x<=5?'end':'stone'};
 if(z===0)return {type:'stone'};
 if(x===0||x===8)return {type:'shelf'};
 if(x>=3&&x<=5)return null;
 const i=Math.floor((z-2)/5),within=(z-2)%5;
 if(z<2||i<0||i>=5||within===4)return {type:'stone'};
 if(x===1||x===7)return {type:'shelf'};
 if(i===0)return within===2?null:{type:'shelf'};
 const required=i===4?(x===2?'oathsworn':'chevalier'):sections[i].rank;
 return {type:'gate',open:canEnter(required),section:i};
}
const frame=ctx.createImageData(W,H),pixels=frame.data;
function put(x,y,r,g,b){const k=(y*W+x)*4;pixels[k]=r;pixels[k+1]=g;pixels[k+2]=b;pixels[k+3]=255}
function drawScene(time){
 const b=state.brightness,pos=state.position;
 // Pixel floor slabs with perspective, a narrow worn runner, and low timber ceiling.
 for(let y=0;y<H;y+=2){
  const floor=y>horizon, distance=wallScale*.50/Math.max(1,Math.abs(y-horizon));
  for(let x=0;x<W;x+=2){
   const worldX=4.5+(x-W/2)/W*distance*1.45, worldZ=pos+distance;
   const tx=((worldX*2)%1+1)%1,tz=((worldZ*1.5)%1+1)%1;
   const line=tx<.026||tz<.025;const noise=((Math.floor(worldX*37)*17+Math.floor(worldZ*31)*13)%11+11)%11;
   let r,g,bb;
   if(floor){const runner=Math.abs(worldX-4.5)<.57;r=runner?56:63;g=runner?51:66;bb=runner?32:52;if(runner&&Math.abs(worldX-4.5)>.51){r=109;g=94;bb=48}if(line&&!runner){r=29;g=34;bb=27}r+=noise;g+=noise;bb+=noise}
   else {const beam=((worldZ%5)+5)%5<.23;r=beam?49:35;g=beam?43:41;bb=beam?28:31;if(Math.floor(worldX*2)%2===0){r+=5;g+=3}}
   const lit=(.13+.87*b)*(.16+.84/(1+distance*.09));
   for(let dy=0;dy<2&&y+dy<H;dy++)for(let dx=0;dx<2&&x+dx<W;dx++)put(x+dx,y+dy,r*lit,g*lit,bb*lit);
  }
 }
 const gateLayers=[];
 for(let sx=0;sx<W;sx+=2){
  const dx=((sx+.5)/W*2-1)*.79,dz=1;
  let mx=4,mz=Math.floor(pos),sideX=Math.abs(1/dx),sideZ=1,distX=dx<0?(4.5-mx)*sideX:(mx+1-4.5)*sideX,distZ=mz+1-pos;
  let lastSide=0;
  for(let step=0;step<100;step++){
   let distance;
   if(distX<distZ){distance=distX;distX+=sideX;mx+=dx<0?-1:1;lastSide=0}else{distance=distZ;distZ+=sideZ;mz++;lastSide=1}
   const hit=cell(mx,mz);if(!hit)continue;if(hit.type==='gate'&&hit.open)continue;
   const coordinate=lastSide?(4.5+distance*dx):(pos+distance);const u=Math.floor(((coordinate%1+1)%1)*64);
   const layer={sx,distance,u,type:hit.type,side:lastSide};
   if(hit.type==='gate'){gateLayers.push(layer);continue}
   paintColumn(layer,b,time);break;
  }
 }
 // The transparent ironwork is composited back-to-front over its chamber.
 gateLayers.sort((a,b)=>b.distance-a.distance).forEach(l=>paintColumn(l,b,time));
 ctx.putImageData(frame,0,0);
 // Repeated pointed stone ribs carry the ceiling over the central aisle.
 // Stepped segments preserve the deliberately low-resolution pixel silhouette.
 for(let z=27;z>=2;z-=5){
  const d=z-pos;if(d<.6)continue;
  const half=1.55/d*(W/1.58),cx=W/2;
  const spring=horizon-.85/d*wallScale,peak=horizon-1.42/d*wallScale;
  if(spring<-70)continue;
  const strength=(.14+.86*b)*(.34+.66/(1+d*.08));
  const stroke=(r,g,bl)=>`rgb(${Math.floor(r*strength)},${Math.floor(g*strength)},${Math.floor(bl*strength)})`;
  const points=[[-1,0],[-.92,.35],[-.65,.65],[-.33,.85],[0,1],[.33,.85],[.65,.65],[.92,.35],[1,0]];
  ctx.beginPath();points.forEach(([x,y],i)=>{const xx=Math.round(cx+x*half), yy=Math.round(spring+(peak-spring)*y);i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)});
  ctx.lineWidth=Math.max(2,Math.round(27/d));ctx.strokeStyle=stroke(34,38,27);ctx.stroke();
  ctx.lineWidth=Math.max(1,Math.round(15/d));ctx.strokeStyle=stroke(91,93,66);ctx.stroke();
  ctx.lineWidth=Math.max(1,Math.round(3/d));ctx.strokeStyle=stroke(128,125,83);ctx.stroke();
  // Small joints in the arch stones.
  ctx.fillStyle=stroke(39,43,29);
  points.slice(1,-1).forEach(([x,y])=>ctx.fillRect(Math.round(cx+x*half),Math.round(spring+(peak-spring)*y-10/d),Math.max(1,Math.round(3/d)),Math.max(2,Math.round(20/d))));
 }
 // Warm sconces at every dividing pier, grounded in world coordinates.
 for(let z=27;z>=2;z-=5){
  const d=z-pos;if(d<=.7)continue;
  for(const side of [-1,1]){
   const x=W/2+side*2.65/d*(W/1.58),y=horizon-1/d*wallScale*.45;
   if(x<0||x>W)continue;const size=Math.max(2,Math.min(15,35/d));
   ctx.fillStyle='#55472b';ctx.fillRect(Math.round(x-size*.3),Math.round(y),Math.max(2,Math.round(size*.6)),Math.round(size*1.5));
   ctx.fillStyle=b>.1?'#a68645':'#5c6044';ctx.fillRect(Math.round(x-size*.7),Math.round(y+size),Math.round(size*1.4),Math.max(1,Math.round(size*.3)));
   if(b>.05){ctx.globalAlpha=b;const glow=ctx.createRadialGradient(x,y,0,x,y,size*4);glow.addColorStop(0,'#ffc96b55');glow.addColorStop(1,'#fbb54000');ctx.fillStyle=glow;ctx.fillRect(x-size*4,y-size*4,size*8,size*8);ctx.fillStyle='#b67c36';ctx.fillRect(Math.round(x-size*.3),Math.round(y-size*.9),Math.max(2,Math.round(size*.6)),Math.round(size));ctx.fillStyle='#eed293';ctx.fillRect(Math.round(x),Math.round(y-size*(.6+.12*Math.sin(time/160+z))),Math.max(1,Math.round(size*.2)),Math.max(2,Math.round(size*.7)));ctx.globalAlpha=1}
  }
 }
 // Ambient light reaches the viewer's nearest shelves while the distant hall stays mysterious.
 if(b>.01){const glow=ctx.createRadialGradient(W*.5,H*.8,0,W*.5,H*.8,W*.65);glow.addColorStop(0,`rgba(220,181,87,${b*.09})`);glow.addColorStop(1,'rgba(220,181,87,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,W,H)}
 const shade=ctx.createRadialGradient(W/2,H/2,H*.1,W/2,H/2,W*.66);shade.addColorStop(0,'#00000000');shade.addColorStop(1,b>.2?'#020703a8':'#020703dc');ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
 if(b>.2){ctx.globalAlpha=.18*b;for(let i=0;i<25;i++){const x=(i*97.6+time*.002*(i%3+1))%W,y=(i*71.3-time*.002+H*10)%H;ctx.fillStyle=i%2?'#daca96':'#9eae7c';ctx.fillRect(Math.floor(x),Math.floor(y),1,1)}ctx.globalAlpha=1}
}
function paintColumn(l,brightness,time){
 const {sx,distance,u,type,side}=l;const height=wallScale*1.65/Math.max(.08,distance),top=horizon-height*.61;
 const start=Math.max(0,Math.floor(top)),end=Math.min(H,Math.ceil(top+height));const tex=textures[type]||textures.stone;
 const pulse=.985+.015*Math.sin(time/500+distance);
 const light=(.10+.90*brightness)*(.38+.62/(1+distance*.085))*(side?.84:1)*pulse;
 for(let y=start;y<end;y++){
  const v=Math.max(0,Math.min(63,Math.floor((y-top)/height*64))),i=(v*64+u)*4;if(tex[i+3]===0)continue;
  const vertical=.89+.11*(y/H);const r=tex[i]*light*vertical,g=tex[i+1]*light*vertical,bb=tex[i+2]*light*vertical;
  put(sx,y,r,g,bb);if(sx+1<W)put(sx+1,y,r,g,bb);
 }
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let previous=0;
function animate(time){
 requestAnimationFrame(animate);
 if(document.hidden||document.querySelector('dialog[open]')){previous=time;return}
 if(time-previous<33)return;
 const delta=Math.min(50,time-previous||16);previous=time;
 state.position=reduced?state.target:state.position+(state.target-state.position)*(1-Math.exp(-delta/130));
 state.brightness=reduced?Number(state.light):state.brightness+(Number(state.light)-state.brightness)*(1-Math.exp(-delta/280));
 drawScene(reduced?0:time);
}
requestAnimationFrame(animate);
