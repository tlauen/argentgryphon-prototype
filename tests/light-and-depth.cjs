const {chromium}=require('playwright');const assert=require('node:assert/strict');const path=require('node:path'),os=require('node:os');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  const p=await browser.newPage({viewport:{width:1372,height:900},reducedMotion:'reduce'});await p.goto(base+'prototype-2.html');await p.waitForFunction(()=>document.body.dataset.artReady==='true');await p.locator('#start-light').click();
  // Both banner directions fit their wall face, and neighbouring wall tiles are
  // complete before their decorations are drawn.
  const positions=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=400;const g=c.getContext('2d'),calls=[],draw=g.drawImage.bind(g);
    const south=TibiaArt.item('griffinBanner'),east=TibiaArt.item('griffinBannerEast'),wall=TibiaArt.item('wallHorizontal');
    g.drawImage=(image,...args)=>{calls.push({kind:image===south?'south':image===east?'east':image===wall?'wall':'other',args});return draw(image,...args)};
    const cells=[[{kind:'wall',ground:'floorLight',wallPiece:'wallHorizontal',wallArt:'griffinBanner'},{kind:'wall',ground:'floorLight',wallPiece:'wallHorizontal',wallArt:'griffinBannerEast'}]];
    const r=ArchiveMap.createRenderer(TibiaArt,g,cells,()=>({x:100,y:100}));r.drawObjects(cells[0].map((t,x)=>({x,y:0,t})),0);return calls;
  });
  assert.deepEqual(positions.filter(c=>c.kind==='south')[0].args,[68,84]);assert.deepEqual(positions.filter(c=>c.kind==='east')[0].args,[84,68]);assert.ok(positions.findIndex(c=>c.kind==='south')>positions.map(c=>c.kind).lastIndexOf('wall'));
  // Walk along the clear aisle, then onto the upper part of the statue footprint.
  await p.keyboard.press('w');await p.keyboard.press('d');let guard=0;while((await p.evaluate(()=>libraryWorld.position)).y>1&&guard++<40)await p.keyboard.press('w');await p.keyboard.press('a');
  assert.deepEqual(await p.evaluate(()=>libraryWorld.position),{x:14,y:1},'the player can walk behind the statue');
  assert.equal(await p.evaluate(()=>libraryWorld.inspectCell(14,1).walkable),true);assert.equal(await p.evaluate(()=>libraryWorld.inspectCell(14,2).walkable),false,'the pedestal anchor remains solid');
  const captureOrder=()=>p.evaluate(async()=>{
    const c=document.getElementById('scene').getContext('2d'),draw=c.drawImage.bind(c),statue=TibiaArt.item('statue'),poses=['north','east','south','west'].flatMap(d=>[0,1].map(frame=>TibiaArt.outfit('traveller',d,frame)));const calls=[];
    c.drawImage=(image,...args)=>{if(image===statue)calls.push('statue');if(poses.includes(image))calls.push('player');return draw(image,...args)};await new Promise(r=>setTimeout(r,90));c.drawImage=draw;return calls;
  });const order=await captureOrder();assert.ok(order.includes('player')&&order.includes('statue'));assert.ok(order.lastIndexOf('statue')>order.lastIndexOf('player'),'the statue overlaps the player behind it');
  await p.keyboard.press('a');assert.deepEqual(await p.evaluate(()=>libraryWorld.position),{x:13,y:1},'both upper footprint tiles are passable');
  await p.screenshot({path:path.join(os.tmpdir(),'argent-behind-statue.png'),fullPage:true});
  await p.keyboard.press('s');await p.waitForTimeout(250);assert.deepEqual(await p.evaluate(()=>libraryWorld.position),{x:13,y:2},'the left overlap tile is passable');
  const leftOrder=await captureOrder();assert.ok(leftOrder.includes('player')&&leftOrder.lastIndexOf('statue')>leftOrder.lastIndexOf('player'),'the statue also covers the player on its left side');
  await p.screenshot({path:path.join(os.tmpdir(),'argent-left-of-statue.png'),fullPage:true});await p.close();
  const readings={};
  for(const source of ['none','candle','standingLight','wallLampEast','wallLampSouth']){
    const context=await browser.newContext({viewport:{width:1100,height:850},reducedMotion:'reduce'});
    await context.addInitScript(source=>{
      const map={format:'argent-library-map',version:1,width:8,height:8,spawn:{x:4,y:6},cells:Array.from({length:8},()=>Array.from({length:8},()=>({kind:'floor',ground:'floorLight'})))};
      if(source==='candle')map.cells[4][5]={kind:'desk',ground:'floorLight',section:0,wing:'left'};
      if(source==='standingLight')map.cells[4][5]={kind:'standingLight',ground:'floorLight'};
      if(source.startsWith('wallLamp'))map.cells[4][5]={kind:'wall',ground:'floorLight',wallPiece:source==='wallLampEast'?'wallVertical':'wallHorizontal',lampArt:source};
      localStorage.setItem('argent-library-preview-v1',JSON.stringify(map));
    },source);
    if(source==='candle')await context.route('**/data/default-map.json*',route=>route.abort());
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'prototype-2.html?map=bygg');try{await page.waitForFunction(()=>document.body.dataset.artReady==='true')}catch(error){console.error(source,errors,await page.evaluate(()=>({data:{...document.body.dataset},status:document.getElementById('start-status').textContent,fonts:document.fonts.status})));throw error}await page.locator('#start-light').click();await page.locator('#light').click();await page.waitForTimeout(120);
    readings[source]=await page.evaluate(()=>{const c=document.getElementById('scene'),cam=libraryWorld.camera,x=Math.round((3.5-cam.x)*32),y=Math.round((4.5-cam.y)*32);const pixels=c.getContext('2d').getImageData(x-3,y-3,6,6).data;let sum=0;for(let i=0;i<pixels.length;i+=4)sum+=(pixels[i]+pixels[i+1]+pixels[i+2])/3;return sum/(pixels.length/4)});
    if(source!=='none')assert.ok(readings[source]>readings.none+3,source+' illuminates nearby floor with Utevo lux off: '+JSON.stringify(readings));
    await context.close();
  }
  await browser.close();console.log('PASS: wall-mounted banners, layer order, walking behind the statue, solid pedestal, and real light from each source type',readings);
})();
