const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs/promises'),path=require('node:path');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const manifest=JSON.parse(await fs.readFile(path.join(__dirname,'../data/tibia-art.json'),'utf8'));
  assert.equal(manifest.animations.traveller.frameDurationMs,210);
  for(const frames of Object.values(manifest.animations.traveller.frames))for(const key of frames){const asset=manifest.images[key];const bytes=await fs.readFile(path.join(__dirname,'..',asset.file));assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),asset.sha256)}
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  const cases=[['north','w','nord'],['east','d','aust'],['south','s','sor'],['west','a','vest']];
  for(const [direction,key,stem]of cases){
    const context=await browser.newContext({viewport:{width:1280,height:900}});
    await context.addInitScript(()=>{const map={format:'argent-library-map',version:1,width:9,height:9,spawn:{x:4,y:4},cells:Array.from({length:9},()=>Array.from({length:9},()=>({kind:'floor',ground:'floorLight'})))};localStorage.setItem('argent-library-preview-v1',JSON.stringify(map))});
    const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'prototype-2.html?map=bygg');await p.waitForFunction(()=>document.body.dataset.artReady==='true');await p.locator('#start-light').click();
    await p.evaluate(()=>{const c=document.getElementById('scene').getContext('2d'),draw=c.drawImage.bind(c);window.walkSamples=[];c.drawImage=(image,...args)=>{if(image.src?.includes('/character-animation/')){const camera=libraryWorld.camera;walkSamples.push({file:new URL(image.src).pathname.split('/').pop(),x:args[0]/32+camera.x,y:(args[1]+7)/32+camera.y})}return draw(image,...args)}});
    await p.keyboard.down(key);await p.waitForTimeout(520);await p.keyboard.up(key);await p.waitForTimeout(370);
    const samples=await p.evaluate(()=>walkSamples);const files=new Set(samples.map(s=>s.file));assert.ok(files.has(stem+'1.png')&&files.has(stem+'2.png'),direction+' uses both supplied frames');assert.equal(samples.at(-1).file,stem+'1.png','standing uses the supplied first frame');
    assert.ok(samples.every(s=>[stem+'1.png',stem+'2.png'].includes(s.file)),'no unrelated character is substituted');
    assert.ok(samples.some(s=>Math.abs(s.x-Math.round(s.x))>.08||Math.abs(s.y-Math.round(s.y))>.08),'visible intermediate tile steps');
    assert.ok(samples.every(s=>direction==='north'?s.y<=4.03:direction==='south'?s.y>=3.97:direction==='east'?s.x>=3.97:s.x<=4.03),'the first rendered step never jumps backwards');
    assert.ok(samples.every(s=>Math.abs(s.x*4-Math.round(s.x*4))<.07&&Math.abs(s.y*4-Math.round(s.y*4))<.07),'movement uses 8 px advances rather than continuous sliding');assert.deepEqual(errors,[]);await context.close();
  }
  for(const reducedMotion of ['no-preference','reduce']){
    const context=await browser.newContext({viewport:{width:1200,height:900},reducedMotion});
    await context.addInitScript(()=>{const map={format:'argent-library-map',version:1,width:9,height:9,spawn:{x:4,y:4},cells:Array.from({length:9},()=>Array.from({length:9},()=>({kind:'floor',ground:'floorLight'})))};map.cells[3][4]={kind:'wall',ground:'floorLight'};localStorage.setItem('argent-library-preview-v1',JSON.stringify(map))});
    const p=await context.newPage();await p.goto(base+'prototype-2.html?map=bygg');await p.waitForFunction(()=>document.body.dataset.artReady==='true');await p.locator('#start-light').click();await p.keyboard.down('w');await p.waitForTimeout(350);await p.keyboard.up('w');assert.deepEqual(await p.evaluate(()=>libraryWorld.position),{x:4,y:4},'wall collision is preserved');assert.equal(await p.evaluate(()=>libraryWorld.moving),false,'the actor stops at a blocked wall');await context.close();
  }
  const p=await browser.newPage({viewport:{width:1280,height:900}});await p.goto(base+'prototype-2.html');await p.waitForFunction(()=>document.body.dataset.artReady==='true');await p.locator('#start-light').click();
  const labels=await p.evaluate(async()=>{const c=document.getElementById('scene').getContext('2d'),draw=c.fillText.bind(c),labels=[];c.fillText=(text,...args)=>{labels.push(text);return draw(text,...args)};await new Promise(r=>setTimeout(r,90));c.fillText=draw;return labels});assert.ok(labels.includes('Traveller')&&labels.includes('Archivist'),'both avatars have nameplates');
  assert.ok(await p.evaluate(()=>[11,16].every(x=>libraryWorld.inspectCell(x,1).kind==='standingLight'&&libraryWorld.inspectCell(x,31).kind==='floor')),'the requested lights are at the north end');
  await browser.close();console.log('PASS: supplied character identity and both frames in all four directions, 8 px movement steps, standing reset, collisions, both nameplates and north-end lights');
})();
