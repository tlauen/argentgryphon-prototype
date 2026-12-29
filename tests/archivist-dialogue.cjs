const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.ARGENT_TEST_URL||'http://127.0.0.1:8771/studio-preview.html');
  await page.waitForFunction(()=>document.body.dataset.artReady==='true');
  async function talk(){
   const position=await page.evaluate(()=>{const c=document.getElementById('scene'),r=c.getBoundingClientRect(),a=libraryWorld.camera;return{x:(32397.5-a.x)*32*r.width/c.width,y:(32709.5-a.y)*32*r.height/c.height}});
   await page.locator('#scene').click({position});await page.locator('#archivist-speech').waitFor({state:'visible'});
  }
  await talk();
  const source=await fs.readFile('content/archivist.md','utf8');
  assert.ok(source.includes(await page.locator('#archivist-message').innerText()),'welcome is read from the real Markdown document');
  const sections={'Welcome':"Hello, Traveller!\n\nA new paragraph & <b>plain text</b>.",'The Hidden Path':'Hidden guide','Wardens':'Warden guide','Legion':'Legion guide','Chancery':'Chancery guide','Companions':'Companion guide','Public':'Public guide','Button: directions':'Show me the way','Button: books':'Our books','Button: goodbye':'Farewell'};
  await page.route('**/content/archivist.md',route=>route.fulfill({contentType:'text/markdown',body:Object.entries(sections).map(([name,text])=>'## '+name+'\n\n'+text+'\n').join('\n')}));
  await page.locator('#reload-map').click();await page.waitForFunction(()=>!document.getElementById('reload-map').disabled);
  await talk();assert.equal(await page.locator('#archivist-message').textContent(),sections.Welcome);
  assert.equal(await page.locator('#archivist-message b').count(),0,'edited text cannot inject markup');
  assert.equal(await page.locator('#archivist-guide').innerText(),sections['Button: directions']);
  assert.equal(await page.locator('#archivist-books').innerText(),sections['Button: books']);
  assert.equal(await page.locator('#archivist-close').innerText(),sections['Button: goodbye']);
  await page.locator('#archivist-close').click();
  for(const [role,text] of [['visitor','Public guide'],['companion','Companion guide'],['vanguard','Legion guide'],['illuminated','Chancery guide'],['warden','Warden guide'],['initiate','Hidden guide']]){
   await page.locator('#role').selectOption(role);await page.waitForTimeout(150);await talk();await page.locator('#archivist-guide').click();assert.equal(await page.locator('#archivist-message').innerText(),text);await page.locator('#archivist-close').click();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Markdown dialogue, reload, paragraphs, safe text, editable buttons and every rank branch');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
