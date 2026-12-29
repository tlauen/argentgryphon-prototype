const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.ARGENT_TEST_URL||'http://127.0.0.1:8773/argentgryphon-prototype/prototype-2.html';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1100}});
  await page.goto(url);await page.waitForFunction(()=>window.libraryWorld&&window.TibiaArt);
  const report=await page.evaluate(async()=>{
   const m=await(await fetch('data/tibia-art.json?v=outfits-20261229')).json();
   const a=await tibiaArtReady;
   const masks=[];
   for(const facing of ['north','east','south','west']){
    const frames=m.animations.traveller.frames[facing].map((_,n)=>a.outfit('traveller',facing,n));
    masks.push({facing,count:frames.length,distinct:new Set(frames.map(c=>c.src)).size,width:frames[0].width,height:frames[0].height});
   }
   const expected=a.outfit('archivist','west'),c=document.getElementById('scene').getContext('2d'),original=c.drawImage;
   const facing=await new Promise(resolve=>{
    const timer=setTimeout(()=>{c.drawImage=original;resolve(false)},2000);
    c.drawImage=function(image,...rest){
     const result=original.call(this,image,...rest);
     if(image===expected){clearTimeout(timer);c.drawImage=original;resolve(true)}
     return result;
    };
   });
   return {masks,facing,traveller:m.animations.traveller.source,archivist:m.animations.archivist.source};
  });
  assert.match(report.traveller,/128/);assert.match(report.archivist,/873/);
  for(const f of report.masks){assert.equal(f.count,9);assert.equal(f.distinct,9);assert.equal(f.width,64);assert.equal(f.height,64)}
  assert.equal(report.facing,true,'Archivist must render the west-facing Philosopher');
  await page.evaluate(async()=>{
   const a=await tibiaArtReady,p=document.createElement('div');p.id='outfit-review';
   p.style='position:fixed;inset:0;z-index:9999;background:#777;display:flex;align-items:center;justify-content:center;gap:32px;color:white;font:20px sans-serif';
   for(const [name,facing] of [['traveller','south'],['archivist','south'],['archivist','west']]){
    const d=document.createElement('div');d.textContent=name+' · '+facing;const image=a.outfit(name,facing).cloneNode();image.src=a.outfit(name,facing).src;image.style='display:block;width:256px;image-rendering:pixelated';d.append(image);p.append(d);
   }document.body.append(p);
  });
  await page.screenshot({path:'previews/argent-outfits.png'});
  console.log('PASS native Citizen animation, Philosopher outfit and west-facing Archivist');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
