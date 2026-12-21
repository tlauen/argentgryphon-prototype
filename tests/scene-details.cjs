const {chromium}=require('playwright');const assert=require('node:assert/strict');const path=require('node:path'),os=require('node:os');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const b=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  for(const [width,height]of [[1372,760],[1920,1080],[2744,1404],[390,844]]){
    const p=await b.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'prototype-2.html');await p.waitForFunction(()=>document.body.dataset.artReady==='true');await p.locator('#start-light').click();
    const geometry=()=>p.locator('#scene').evaluate(c=>{const r=c.getBoundingClientRect();return [c.width,c.height,r.width,r.height]});const before=await geometry();
    if(width>740)assert.ok(before[2]/before[3]<=1.81,'desktop game window avoids a panoramic strip');
    await p.keyboard.press('w');await p.keyboard.press('w');await p.waitForTimeout(120);assert.deepEqual(await geometry(),before,'walking and changed interaction labels cannot resize the scene');
    await p.keyboard.press('d');await p.keyboard.press('s');await p.waitForTimeout(120);assert.deepEqual(await geometry(),before);
    await p.locator('#light').click();assert.equal(await p.locator('#dark-message').isVisible(),false);await p.locator('#light').click();assert.equal(await p.locator('#dark-message').isVisible(),false);assert.deepEqual(await geometry(),before,'light toggling keeps a stable viewport');
    const blank=await p.evaluate(()=>{const e=document.getElementById('experience').getBoundingClientRect(),c=document.querySelector('.control-bar').getBoundingClientRect();return e.bottom-c.bottom});if(width>740)assert.ok(Math.abs(blank)<3,'no tall blank area below controls');
    assert.equal(await p.evaluate(()=>ArchiveMap.createDefault().cells.flat().filter(t=>['banner','wallHangingEast','wallHangingSouth'].includes(t?.wallArt)).length),0,'old banners are absent from the standard map');
    const shield=await p.evaluate(()=>{const calls=[],c=document.getElementById('scene').getContext('2d'),image=TibiaArt.item('gryphonShield'),draw=c.drawImage.bind(c);c.drawImage=(img,...args)=>{if(img===image)calls.push(args);return draw(img,...args)};const r=ArchiveMap.createRenderer(TibiaArt,c,[[{kind:'shieldTable',ground:'floorLight'}]],()=>({x:100,y:100}));r.drawObject(0,0,{kind:'shieldTable'},0);c.drawImage=draw;return calls[0]});assert.deepEqual(shield,[96,90],'shield sits four pixels farther south and west');
    if(width===1372){
      // Clear central aisle to the statue, then inspect both its anchor and a footprint tile.
      await p.keyboard.press('a');await p.keyboard.press('w');await p.keyboard.press('d');
      let guard=0;while((await p.evaluate(()=>libraryWorld.position)).y>3&&guard++<40)await p.keyboard.press('w');
      assert.equal((await p.evaluate(()=>libraryWorld.position)).y,3);
      await p.keyboard.press('a');await p.keyboard.press('e');
      const text='Roderic Rivershaw, Founder & Keeper of Records';assert.equal(await p.locator('#scene-note').textContent(),text);
      await p.screenshot({path:path.join(os.tmpdir(),'argent-statue-inscription.png'),fullPage:true});
      await p.keyboard.press('a');await p.keyboard.press('a');await p.keyboard.press('w');await p.keyboard.press('e');assert.equal(await p.locator('#scene-note').textContent(),text,'inspecting a statue footprint also reads the inscription');
    }
    assert.deepEqual(errors,[]);await p.close();
  }
  await b.close();console.log('PASS: stable walking/light geometry, balanced desktop shape, no empty lower strip, no old banners, lower shield placement and statue inscription from two sides');
})();
