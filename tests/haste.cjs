const {chromium}=require('playwright');const assert=require('node:assert/strict');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  async function pageFor(haste,touch=false){
    const context=await browser.newContext({viewport:{width:touch?390:1280,height:900},...(touch?{isMobile:true,hasTouch:true}:{})});
    await context.addInitScript(()=>{const map={format:'argent-library-map',version:1,width:24,height:9,spawn:{x:2,y:4},cells:Array.from({length:9},()=>Array.from({length:24},()=>({kind:'floor',ground:'floorLight'})))};localStorage.setItem('argent-library-preview-v1',JSON.stringify(map))});
    const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'prototype-2.html?map=bygg');await p.waitForFunction(()=>document.body.dataset.artReady==='true');
    assert.equal(await p.locator('#haste').isDisabled(),true);await p.keyboard.press('h');assert.equal(await p.locator('#haste').getAttribute('aria-pressed'),'false');
    await p.locator('#start-light').click();assert.equal(await p.locator('#haste').isEnabled(),true);
    assert.deepEqual(await p.locator('#haste img').evaluate(i=>[i.naturalWidth,i.naturalHeight]),[38,38]);
    if(haste){if(touch)await p.locator('#haste').tap();else await p.keyboard.press('h');assert.equal(await p.locator('#haste').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#haste-status').textContent(),'HASTE IS ACTIVE');}
    return {context,p,errors};
  }
  const distance={};
  for(const fast of [false,true]){
    const {context,p,errors}=await pageFor(fast);await p.keyboard.down('d');await p.waitForTimeout(900);await p.keyboard.up('d');await p.waitForTimeout(350);distance[fast?'haste':'normal']=(await p.evaluate(()=>libraryWorld.position)).x-2;
    if(fast){await p.locator('#light').click();assert.equal(await p.locator('#haste').getAttribute('aria-pressed'),'true','haste stays active when Utevo lux is switched off');assert.equal(await p.locator('#dark-message').isVisible(),false);await p.keyboard.press('h');assert.equal(await p.locator('#haste').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('#haste-status').textContent(),'WALK FASTER');}
    assert.deepEqual(errors,[]);await context.close();
  }
  assert.ok(distance.haste>=distance.normal+2,'haste increases held-key movement: '+JSON.stringify(distance));
  const routeTime={};
  for(const fast of [false,true]){
    const {context,p,errors}=await pageFor(fast);
    const point=await p.evaluate(()=>{const c=document.getElementById('scene'),r=c.getBoundingClientRect(),cam=libraryWorld.camera;return{x:r.x+(9.5-cam.x)*32/c.width*r.width,y:r.y+(4.5-cam.y)*32/c.height*r.height}});
    const started=Date.now();await p.mouse.click(point.x,point.y);await p.waitForFunction(()=>libraryWorld.position.x===9&&!libraryWorld.moving);routeTime[fast?'haste':'normal']=Date.now()-started;
    assert.deepEqual(errors,[]);await context.close();
  }
  assert.ok(routeTime.haste<routeTime.normal*.8,'haste also speeds up click-to-walk: '+JSON.stringify(routeTime));
  const {context,p,errors}=await pageFor(true,true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.ok(await p.evaluate(()=>Math.abs(document.querySelector('.control-bar').getBoundingClientRect().width-document.getElementById('scene').getBoundingClientRect().width)<2),'mobile controls fill the game width');
  await p.locator('#forward').tap();assert.deepEqual(await p.evaluate(()=>libraryWorld.position),{x:2,y:3});await p.locator('#haste').tap();assert.equal(await p.locator('#haste').getAttribute('aria-pressed'),'false');assert.deepEqual(errors,[]);
  await context.close();await browser.close();console.log('PASS: supplied icon, start gating, keyboard/touch toggle, light independence, faster held movement and click-to-walk',distance,routeTime);
})();
