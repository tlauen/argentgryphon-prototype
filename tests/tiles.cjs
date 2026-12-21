const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const screenshotDir=process.env.ARGENT_SCREENSHOT_DIR||require('node:os').tmpdir();
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1100}});
  const errors=[],failed=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>failed.push(r.url()));
  await page.goto(base+'prototype-2.html');
  await page.waitForFunction(()=>window.libraryWorld&&document.body.dataset.artReady==='true'&&document.getElementById('library-status').textContent.startsWith('13 OPEN'));
  await page.evaluate(()=>document.fonts.ready);
  const standard=JSON.parse(await require('node:fs/promises').readFile(path.join(__dirname,'../data/default-map.json'),'utf8'));
  const actualCells=await page.evaluate(({width,height})=>Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>{const cell=libraryWorld.inspectCell(x,y);if(!cell)return null;const {walkable,wallSprite,floorSprite,...stored}=cell;return stored})),standard);
  assert.ok(require('node:util').isDeepStrictEqual(actualCells,standard.cells),'the game uses every cell of the supplied standard map');
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:33});
  assert.ok((await page.evaluate(()=>TibiaArt.fileCount)) > 50);
  assert.ok(await page.evaluate(()=>[10,18].every(x=>{
    const door=libraryWorld.inspectCell(x,28);
    return door.kind==='gate'&&door.rank===null&&door.walkable;
  })));

  assert.equal(await page.locator('#light').getAttribute('aria-pressed'),'false');
  await page.screenshot({path:path.join(screenshotDir,'argent-tiles-dark.png'),fullPage:true});
  await page.locator('#start-light').click();await page.waitForTimeout(1000);
  assert.equal(await page.locator('#light').getAttribute('aria-pressed'),'true');
  await page.keyboard.press('w');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:32});
  await page.keyboard.press('w');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:31});
  await page.keyboard.press('w');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:31}); // lectern collision
  await page.keyboard.press('e');await page.waitForSelector('#reader[open]');
  assert.equal(await page.locator('#reader-book').textContent(),'Legends of the Argent Gryphon');
  await page.locator('[data-close=reader]').click();
  async function clickTile(x,y){
    await page.waitForTimeout(200);
    const point=await page.evaluate(({x,y})=>{const c=document.getElementById('scene'),r=c.getBoundingClientRect(),cam=libraryWorld.camera;return{x:r.left+((x+.5-cam.x)*32)/c.width*r.width,y:r.top+((y+.5-cam.y)*32)/c.height*r.height}}, {x,y});
    await page.mouse.click(point.x,point.y);
  }
  await clickTile(11,28);
  await page.waitForFunction(()=>libraryWorld.position.x===11&&libraryWorld.position.y===28);
  await page.waitForTimeout(300);
  await clickTile(8,26);
  await page.waitForSelector('#shelf-dialog[open]');
  assert.equal(await page.locator('.book-card').count(),6);
  assert.match(await page.locator('.book-card img').first().getAttribute('src'),/^data:image\/png/);
  assert.ok((await page.evaluate(()=>libraryWorld.position)).x<10);
  await page.screenshot({path:path.join(screenshotDir,'argent-tiles-books.png'),fullPage:true});
  await page.locator('.book-card').first().click();await page.waitForSelector('#reader[open]');assert.ok((await page.locator('#chapter-body').textContent()).length>100);
  await page.locator('[data-close=reader]').click();
  await clickTile(14,28);await page.waitForFunction(()=>libraryWorld.position.x===14&&libraryWorld.position.y===28);
  await page.waitForTimeout(300);
  await clickTile(11,22);await page.waitForFunction(()=>libraryWorld.position.x===11&&libraryWorld.position.y===22);
  await page.locator('#scene').focus();await page.keyboard.press('a');
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:11,y:22});
  assert.match(await page.locator('#scene-note').textContent(),/Locked.*Companion/);
  await page.screenshot({path:path.join(screenshotDir,'argent-tiles-gate.png'),fullPage:true});
  await page.locator('#role').selectOption('companion');await page.locator('#scene').focus();await page.keyboard.press('a');await page.keyboard.press('a');
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:9,y:22});
  await page.locator('#role').selectOption('visitor');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:22});
  assert.equal(await page.locator('#coordinates').textContent(),'14 · 22');
  assert.ok(await page.evaluate(()=>[28,22,16,10,4].every(y=>libraryWorld.inspectCell(19,y).walkable)));
  await page.locator('#role').selectOption('companion');
  await clickTile(20,22);await page.waitForFunction(()=>libraryWorld.position.x===20&&libraryWorld.position.y===22);
  await page.locator('#role').selectOption('visitor');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:22});
  assert.equal(await page.evaluate(()=>TibiaArt.item('candle',0).toDataURL()===TibiaArt.item('candle',1).toDataURL()),false);

  await page.locator('#catalogue').click();assert.equal(await page.locator('.book-card').count(),25);await page.locator('#search').fill('Gray Butchers');assert.equal(await page.locator('.book-card').count(),1);await page.locator('[data-close=shelf-dialog]').click();
  for(const width of [1440,1024,820,768]) {
    await page.setViewportSize({width,height:1000});
    await page.waitForTimeout(120);
    const layout=await page.evaluate(()=>{
      const scene=document.getElementById('scene'),s=scene.getBoundingClientRect();
      const controls=document.querySelector('.control-bar').getBoundingClientRect();
      const light=document.getElementById('light').getBoundingClientRect();
      return {gap:controls.top-s.bottom,buttonGap:light.top-s.bottom,height:s.height,overflow:document.documentElement.scrollWidth>innerWidth,ratioDifference:Math.abs(scene.width/scene.height-s.width/s.height)};
    });
    assert.ok(Math.abs(layout.gap)<2,JSON.stringify({width,...layout}));
    assert.ok(layout.buttonGap<40,JSON.stringify({width,...layout}));
    assert.ok(layout.height>=180,JSON.stringify({width,...layout}));
    assert.equal(layout.overflow,false);
    assert.ok(layout.ratioDifference<.01);
    if(width===820)await page.screenshot({path:path.join(screenshotDir,'argent-tiles-tablet.png'),fullPage:true});
  }
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);
  assert.equal(Number(await page.locator('#scene').getAttribute('width')),await page.locator('#scene').evaluate(c=>Math.round(c.getBoundingClientRect().width)));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.locator('#forward').click();assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:21});
  await page.locator('#move-east').click();assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:15,y:21});
  await page.screenshot({path:path.join(screenshotDir,'argent-tiles-mobile.png'),fullPage:true});
  await page.locator('#light').click();assert.equal(await page.locator('#light').getAttribute('aria-pressed'),'false');
  const touch=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  touch.on('pageerror',e=>errors.push(e.message));touch.on('requestfailed',r=>failed.push(r.url()));
  await touch.goto(base+'prototype-2.html');await touch.waitForFunction(()=>window.libraryWorld&&document.body.dataset.artReady==='true'&&document.getElementById('library-status').textContent.startsWith('13 OPEN'));
  await touch.locator('#start-light').tap();await touch.locator('#forward').tap();
  assert.deepEqual(await touch.evaluate(()=>libraryWorld.position),{x:14,y:32});
  assert.equal(await touch.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await touch.locator('#catalogue').tap();await touch.locator('#search').fill('Gray Butchers');await touch.locator('.book-card').tap();
  assert.equal(await touch.locator('#reader-book').textContent(),'Gray Butchers');
  await touch.close();
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  console.log(JSON.stringify({result:'PASS',checks:['original sprite atlas loaded','public doors present and permanently open','native book graphics','dark entry','light spell','keyboard after button focus','four-way movement','furniture collision','lectern reader','click-to-walk pathfinding','walk into open side room','shelf catalogue','public chapter reader','physical gate collision','rank opens gate','rank revocation returns to aisle','all eastern thresholds clear','walk through eastern doorway','two candle frames','search','no empty gap above controls at four desktop widths','canvas matches taller stage','mobile canvas and layout','touch controls','mobile touch events and reader','no JavaScript errors','no failed requests']},null,2));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
