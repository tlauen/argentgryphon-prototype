const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=(process.env.ARGENT_LIBRARY_URL||'http://127.0.0.1:8765/').replace(/\/?$/,'/');
(async()=>{
  const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),headless:true});
  for(const reducedMotion of ['no-preference','reduce']){
    const page=await browser.newPage({viewport:{width:1024,height:900},reducedMotion});
    await page.goto(base+'prototype-2.html');
    await page.waitForFunction(()=>document.body.dataset.artReady==='true');
    assert.deepEqual(await page.evaluate(()=>[10,18].map(x=>Boolean(libraryWorld.inspectCell(x,33).shield))),[true,true]);
    assert.deepEqual(await page.evaluate(()=>{const image=TibiaArt.item('wallShield');return [image.width,image.height]}),[24,32]);
    await page.evaluate(()=>{
      const frames=[0,1,2].map(n=>TibiaArt.outfit('traveller','north',n));
      window.renderedFrames=[];
      const context=document.getElementById('scene').getContext('2d'),draw=context.drawImage.bind(context);
      context.drawImage=(image,...args)=>{const phase=frames.indexOf(image);if(phase>=0)renderedFrames.push(phase);return draw(image,...args)};
    });
    await page.keyboard.press('w');
    assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:32});
    await page.waitForTimeout(230);
    const frames=await page.evaluate(()=>renderedFrames);
    assert.equal(frames.at(-1),0,'return to standing after a step');
    if(reducedMotion==='reduce')assert.ok(frames.every(n=>n===0),'reduced motion keeps standing pose');
    else {assert.ok(frames.includes(1),'first walking pose is rendered');assert.ok(frames.includes(2),'second walking pose is rendered')}
    await page.keyboard.press('w');await page.waitForTimeout(180);
    await page.keyboard.press('w');await page.waitForTimeout(180);
    assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:14,y:31},'table collision still blocks walking');
    await page.close();
  }
  await browser.close();console.log('PASS: native walking frames, standing reset, collision, reduced motion and wall shields');
})();
