const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  const dimensions=[],errors=[];
  for(const [width,height]of [[390,844],[390,650],[844,390],[768,600],[1280,720],[1920,1080],[2560,1440]]){
    const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'prototype-2.html');try{await page.waitForFunction(()=>document.body.dataset.artReady==='true')}catch(error){console.error(await page.evaluate(()=>({viewport:[innerWidth,innerHeight],data:{...document.body.dataset},status:document.getElementById('start-status').textContent,fonts:document.fonts.status})),errors);throw error}await page.evaluate(()=>document.fonts.ready);
    const layout=await page.evaluate(()=>{
      const b=document.getElementById('start-light').getBoundingClientRect(),c=document.getElementById('scene'),r=c.getBoundingClientRect(),controls=document.querySelector('.control-bar').getBoundingClientRect();
      return {buttonX:b.x+b.width/2,buttonY:b.y+b.height/2,buttonTop:b.top,buttonBottom:b.bottom,sceneX:r.x+r.width/2,sceneY:r.y+r.height/2,sceneTop:r.top,sceneBottom:r.bottom,width:c.width,height:c.height,cssWidth:r.width,cssHeight:r.height,controlsBottom:controls.bottom,overflow:document.documentElement.scrollWidth>innerWidth};
    });
    assert.equal(await page.locator('#dark-message').isVisible(),false);
    assert.equal(await page.locator('#light').getAttribute('aria-pressed'),'false');
    assert.equal(layout.overflow,false);
    assert.ok(layout.controlsBottom<=height+2,JSON.stringify({width,height,...layout}));
    const scale=width<=740?1:1.5;
    assert.ok(Math.abs(layout.width-layout.cssWidth/scale)<1);
    assert.ok(Math.abs(layout.height-layout.cssHeight/scale)<1);
    dimensions.push([layout.width,layout.height]);
    await page.keyboard.press('w');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:32},'movement works immediately by candlelight');
    await page.locator('#light').click();assert.equal(await page.locator('#light').getAttribute('aria-pressed'),'true');
    await page.locator('#light').click();assert.equal(await page.locator('#dark-message').isVisible(),false);
    await page.close();
  }
  assert.equal(new Set(dimensions.map(d=>d.join('x'))).size,dimensions.length,'each viewport gets its own pixel dimensions');
  const page=await browser.newPage({viewport:{width:1280,height:900}});await page.goto(base+'prototype-2.html');await page.waitForFunction(()=>document.body.dataset.artReady==='true');
  const before=await page.locator('#scene').evaluate(c=>[c.width,c.height]);await page.setViewportSize({width:1600,height:1000});await page.waitForTimeout(120);const after=await page.locator('#scene').evaluate(c=>[c.width,c.height]);assert.notDeepEqual(after,before,'resizing updates the pixel window');
  for(const width of [390,1280]){
    const first=await browser.newPage({viewport:{width,height:900}});await first.goto(base);await first.evaluate(()=>document.fonts.ready);
    const delta=await first.evaluate(()=>{const b=document.getElementById('start-light').getBoundingClientRect(),r=document.getElementById('scene').getBoundingClientRect();return [Math.abs(b.x+b.width/2-r.x-r.width/2),Math.abs(b.y+b.height/2-r.y-r.height/2)]});assert.ok(delta.every(n=>n<2),'first-person start is centred on the game');
    await first.locator('#start-light').click();assert.equal(await first.locator('#dark-message').isVisible(),false);await first.locator('#light').click();assert.equal(await first.locator('#dark-message').isVisible(),false);await first.close();
  }
  assert.deepEqual(errors,[]);await browser.close();console.log('PASS: centred first-person start, immediate dark Tibia entry, light toggle, adaptive pixel dimensions, live resizing and viewport fit at seven screen sizes');
})();
