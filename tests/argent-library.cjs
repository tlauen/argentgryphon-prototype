const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const url=process.env.ARGENT_TEST_URL||'http://127.0.0.1:8771/studio-preview.html';
const staticPreview=process.env.ARGENT_STATIC_PREVIEW==='1';
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[],hintScreenshots=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const world=await (await fetch(new URL(staticPreview?'data/argent-world.json':'studio/world',url))).json();
  const catalogue=staticPreview?await(await fetch(new URL('data/argent-books.json',url))).json():null;
  const tiles=new Map(world.tiles.map(t=>[[t.x,t.y,t.z].join(','),t]));
  await page.goto(url);
  await page.waitForFunction(()=>window.libraryWorld&&state.nativeLibrary&&state.books.every(b=>b.rooms)&&state.books.length===3,null,{timeout:60000});
  await page.locator('#light').click();
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:32394,y:32705,z:6});
  assert.equal(await page.evaluate(()=>libraryWorld.facing),'south','Traveller starts facing the entrance');
  async function role(name){
   await page.locator('#role').selectOption(name);
   const expected=staticPreview?catalogue.filter(b=>b.rooms.some(r=>world.accessGrants[name].includes(r))):await (await fetch(new URL('studio/library?role='+name,url))).json();
   await page.waitForFunction(n=>state.books.length===n&&state.books.every(b=>b.rooms),expected.length);
   assert.equal(await page.evaluate(()=>state.role),name);
  }
  async function route(targets){
   const actions=await page.evaluate(targets=>{
    const key=p=>[p.x,p.y,p.z].join(','),start=libraryWorld.position,q=[start],prev=new Map([[key(start),null]]),wanted=new Set(targets.map(p=>[p[0],p[1],p[2]].join(',')));
    let found;
    for(let n=0;n<q.length;n++){
     const p=q[n],k=key(p);if(wanted.has(k)){found=k;break;}
     let next=[];
     for(const[dx,dy,action]of[[0,-1,'ArrowUp'],[0,1,'ArrowDown'],[-1,0,'ArrowLeft'],[1,0,'ArrowRight']])next.push({x:p.x+dx,y:p.y+dy,z:p.z,action});
     const t=libraryWorld.inspectCell(p.x,p.y,p.z);
     for(const i of [t?.ground,...(t?.items||[])])if(i?.destination&&(!i.secret||libraryWorld.secretRevealed)){const[x,y,z]=i.destination;next.push({x,y,z,action:'e'});}
     for(const a of next){const id=key(a);if(!prev.has(id)&&libraryWorld.inspectCell(a.x,a.y,a.z)?.walkable){prev.set(id,{from:k,action:a.action,to:{x:a.x,y:a.y,z:a.z}});q.push(a);}}
    }
    if(!found)return null;
    const out=[];while(prev.get(found)){const a=prev.get(found);out.push(a);found=a.from;}return out.reverse();
   },targets);
   assert.ok(actions,'reachable target '+JSON.stringify(targets)+' for '+await page.evaluate(()=>state.role));
   await page.locator('#scene').focus();
   for(const a of actions){
    if(a.action==='e'){
     const z=await page.evaluate(()=>libraryWorld.floor),direction=a.to.z<z?'up':'down';
     await page.waitForFunction(text=>!document.getElementById('traveller-speech').hidden&&document.getElementById('traveller-speech').textContent===text,'Hit E to go '+direction);
     assert.equal(await page.locator('#interact span').innerText(),'Go '+direction);
     assert.doesNotMatch(await page.locator('#scene-note').innerText(),/^Hit E/,'stair hint belongs next to Traveller');
     const bubble=await page.locator('#traveller-speech').boundingBox(),view=await page.locator('.viewport').boundingBox();
     assert.ok(bubble.x>=view.x&&bubble.x+bubble.width<=view.x+view.width&&bubble.y>=view.y&&bubble.y+bubble.height<=view.y+view.height,'speech bubble stays inside the game');
     if(!hintScreenshots.has(direction)){hintScreenshots.add(direction);await page.screenshot({path:`previews/argent-library-speech-${direction}.png`,fullPage:true});}
    }
    await page.keyboard.press(a.action);assert.deepEqual(await page.evaluate(()=>libraryWorld.position),a.to,'movement '+a.action);
   }
  }
  async function go(x,y,z){await route([[x,y,z]]);}
  async function clickCell(x,y){
   await page.waitForTimeout(80);
   const position=await page.evaluate(({x,y})=>{const c=document.getElementById('scene'),r=c.getBoundingClientRect(),camera=libraryWorld.camera;return{x:(x+.5-camera.x)*32*r.width/c.width,y:(y+.5-camera.y)*32*r.height/c.height};},{x,y});
   await page.locator('#scene').click({position});
  }
  async function inscription(tile,text,title){
   const targets=[];
   for(const dx of [-1,0,1])for(const dy of [-1,0,1])if(dx||dy)targets.push([tile.x+dx,tile.y+dy,tile.z]);
   await route(targets);await clickCell(tile.x,tile.y);
   await page.locator('#inscription').waitFor({state:'visible'});
   assert.equal(await page.locator('#inscription-title').innerText(),title);
   assert.equal(await page.locator('#inscription-text').innerText(),text);
   const bubble=await page.locator('#inscription').boundingBox(),viewport=await page.locator('.viewport').boundingBox();
   assert.ok(bubble.x>=viewport.x&&bubble.x+bubble.width<=viewport.x+viewport.width&&bubble.y>=viewport.y&&bubble.y+bubble.height<=viewport.y+viewport.height,'inscription bubble stays in the game window');
   assert.equal(await page.evaluate(()=>document.querySelector(':modal')!==null),false,'inscriptions never blur or block the page');
   assert.equal(await page.locator('#inscription').evaluate(e=>getComputedStyle(e,'::after').width),'10px','bubble has an arrow towards the object');
   await page.screenshot({path:`previews/argent-inscription-${tile.z}.png`,fullPage:true});
   await page.locator('#inscription-close').click();
  }
  async function read(x,y,z){
   const neighbours=[];for(const dx of [-1,0,1])for(const dy of [-1,0,1])if(tiles.has([x+dx,y+dy,z].join(',')))neighbours.push([x+dx,y+dy,z]);
   await route(neighbours);await page.waitForTimeout(80);
   const position=await page.evaluate(({x,y})=>{const c=document.getElementById('scene'),r=c.getBoundingClientRect(),camera=libraryWorld.camera;return{x:(x+.5-camera.x)*32*r.width/c.width,y:(y+.5-camera.y)*32*r.height/c.height};},{x,y});
   await page.locator('#scene').click({position});
   await page.locator('#shelf-dialog').waitFor({state:'visible'});
   return await page.locator('.book-card').count();
  }
  async function close(){await page.locator('[data-close="shelf-dialog"]').click();}
  async function blocked(x,y,z){assert.equal(await page.evaluate(p=>libraryWorld.inspectCell(...p).walkable,[x,y,z]),false);}
  async function checkDoorDepth(x,y,z){
   await go(x,y,z);await page.waitForTimeout(250);
   const pixels=await page.evaluate(async world=>{
    const p=libraryWorld.position,camera=libraryWorld.camera,t=world.tiles.find(t=>t.x===p.x&&t.y===p.y&&t.z===p.z),door=t.items.find(i=>i.door),d=world.definitions[door.openId];
    const expected=document.createElement('canvas');expected.width=d.width*32;expected.height=d.height*32;const eg=expected.getContext('2d');
    const atlas=new Image();atlas.src='assets/argent-world-atlas.png?revision='+world.clientRevision;await atlas.decode();
    const offset=((t.y%d.patternY)*d.patternX+t.x%d.patternX)*d.layers*d.width*d.height;
    for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){const id=d.sprites[offset+y*d.width+x];if(id)eg.drawImage(atlas,(id%128)*32,Math.floor(id/128)*32,32,32,(d.width-1-x)*32,(d.height-1-y)*32,32,32);}
    const a=document.createElement('canvas');a.width=a.height=64;const ag=a.getContext('2d');ag.drawImage(TibiaArt.outfit('traveller',libraryWorld.facing,0),0,0);
    const cover=eg.getImageData(0,0,expected.width,expected.height).data,avatar=ag.getImageData(0,0,64,64).data;
    const scene=document.getElementById('scene'),g=scene.getContext('2d'),draw=g.drawImage;
    return new Promise(resolve=>{
     let withoutTraveller=null;
     const timer=setTimeout(()=>{g.drawImage=draw;resolve(null)},2000);
     g.drawImage=function(image,...args){
      if(!withoutTraveller&&image instanceof HTMLImageElement&&image.src.includes('/outfits/traveller-'))return;
      if(image instanceof HTMLCanvasElement&&image.width===scene.width&&image.height===scene.height&&args.length===2){
       const left=Math.round((p.x-camera.x-d.width+1)*32-(d.props.offsetX||0)),top=Math.round((p.y-camera.y-d.height+1)*32-(d.props.offsetY||0));
       const actual=g.getImageData(left,top,expected.width,expected.height).data;
       if(!withoutTraveller){withoutTraveller=actual;return draw.call(this,image,...args);}
       let overlaps=0,matches=0;
       for(let y=0;y<expected.height;y++)for(let x=0;x<expected.width;x++){
        const i=(y*expected.width+x)*4,ax=x+(2-d.width)*32-(d.props.offsetX||0),ay=y+(2-d.height)*32+7-(d.props.offsetY||0);
        if(cover[i+3]===255&&ax>=0&&ax<64&&ay>=0&&ay<64&&avatar[(ay*64+ax)*4+3]&&[0,1,2,3].every(ch=>withoutTraveller[i+ch]===cover[i+ch])){overlaps++;if([0,1,2,3].every(ch=>actual[i+ch]===cover[i+ch]))matches++;}
       }
       g.drawImage=draw;clearTimeout(timer);resolve({overlaps,matches});
      }return draw.call(this,image,...args);
     };
    });
   },world);
   assert.ok(pixels?.overlaps>0,'door frame overlaps the standing character');
   assert.equal(pixels.matches,pixels.overlaps,'native door pixels are in front of every overlapping character pixel');
   await page.screenshot({path:`previews/argent-door-depth-${x}-${y}-${z}.png`,fullPage:true});
  }
  async function checkRaisedPosition(x,y,z){
   await go(x,y,z);await page.waitForTimeout(80);
   const drawing=await page.evaluate(()=>new Promise(resolve=>{
    const context=document.getElementById('scene').getContext('2d'),draw=context.drawImage,text=context.fillText;
    const images=[];
    const finish=result=>{context.drawImage=draw;context.fillText=text;clearTimeout(timer);resolve(result);};
    context.drawImage=function(...args){if(args.length===3)images.push([args[1],args[2]]);return draw.apply(this,args);};
    context.fillText=function(label,x,y,...rest){
     const result=text.call(this,label,x,y,...rest);
     if(label==='Traveller'){
      const p=libraryWorld.position,c=libraryWorld.camera;
      finish({image:images.some(([a,b])=>Math.abs(a-((p.x-c.x)*32-41))<.001&&Math.abs(b-((p.y-c.y)*32-45))<.001),name:Math.abs(x-((p.x+.5-c.x)*32-9))<.001&&Math.abs(y-((p.y-c.y)*32-20))<.001,position:p});
     }return result;
    };
    const timer=setTimeout(()=>finish(null),1000);
   }));
   assert.ok(drawing?.image&&drawing?.name,'sprite and nameplate shift 9px left and 6px up');
   assert.deepEqual(drawing.position,{x,y,z},'visual offset does not move the map position');
  }

  assert.equal(await read(32393,32714,6),3,'Public Large book reads the room');
  await page.locator('.book-card').first().click();await page.locator('#reader').waitFor({state:'visible'});
  if((await page.locator('#chapter-body').innerText()).length<100)await page.locator('#chapter-next').click();
  assert.ok((await page.locator('#chapter-body').innerText()).length>100,'real source book text');
  await page.locator('[data-close="reader"]').click();
  assert.equal(await read(32389,32711,6),3,'Public alchemistic bookstand shares the catalogue');await close();
  await blocked(32392,32708,6);
  console.log('PASS public entrance, door, both reading fixtures and source text');

  await go(32394,32708,6);await blocked(32397,32709,6);
  await page.waitForFunction(()=>document.querySelector('#interact span').textContent==='Talk to The Archivist');
  await page.keyboard.press('e');await page.locator('#archivist-speech').waitFor({state:'visible'});
  const dialogue=await(await fetch(new URL('content/archivist.md',url))).text();
  assert.equal(await page.locator('#archivist-message').innerText(),dialogue.split('## Welcome')[1].split('## ')[0].trim());
  await page.locator('#archivist-guide').click();assert.equal(await page.locator('#archivist-message').innerText(),dialogue.split('## Public')[1].split('## ')[0].trim());
  assert.doesNotMatch(await page.locator('#archivist-message').innerText(),/hidden|trapdoor/i,'visitor guidance reveals no hidden entrance');
  await page.screenshot({path:'previews/argent-library-archivist.png',fullPage:true});
  await page.locator('#archivist-books').click();await page.locator('#shelf-dialog').waitFor({state:'visible'});
  assert.equal(await page.locator('.book-card').count(),3,'Archivist opens permitted public books');await close();
  const beforeNpcClick=await page.evaluate(()=>libraryWorld.position);
  await clickCell(32397,32709);await page.locator('#archivist-speech').waitFor({state:'visible'});
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),beforeNpcClick,'NPC responds from three tiles without walking closer');
  await page.locator('#archivist-close').click();assert.equal(await page.locator('#archivist-speech').isVisible(),false);
  console.log('PASS Archivist E/click conversation, guidance, permitted catalogue and solid NPC tile');

  await role('companion');
  const statue=world.tiles.find(t=>[t.ground,...t.items].some(i=>i?.inscriptionTitle==='Roderic Rivershaw'));
  assert.ok(statue,'Roderic statue has a readable inscription');
  await inscription(statue,'Founder & Keeper of Records','Roderic Rivershaw');
  const boards=world.tiles.filter(t=>[t.ground,...t.items].some(i=>i?.inscriptionTitle==='Blackboard'));
  assert.ok(boards.some(t=>t.z===6)&&boards.some(t=>t.z===5),'both directional blackboards are present');
  for(const tile of boards)await inscription(tile,tile.z===6?'Upstairs: Chancery\nDownstairs Legion':"Wardens' Tower\nRestricted Access!",'Blackboard');
  console.log('PASS both blackboards and Roderic statue inscription');
  await checkDoorDepth(32392,32708,6);
  await checkDoorDepth(32394,32706,6);
  console.log('PASS actual canvas pixels: east/west and north/south doors cover the character');
  for(const point of [[32391,32707,6],[32390,32708,6],[32391,32708,6]]){
   await go(...point);await page.keyboard.press('e');
   assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:point[0],y:point[1],z:point[2]},'adjacent or diagonal E must not use a ladder');
   await page.locator('#traveller-speech').waitFor({state:'hidden'});
   if(await page.locator('#shelf-dialog').isVisible())await close();
   if(await page.locator('#inscription').isVisible())await page.locator('#inscription-close').click();
  }
  await go(32391,32707,6);await clickCell(32390,32707);
  await page.waitForFunction(()=>libraryWorld.position.x===32390&&libraryWorld.position.y===32707);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>libraryWorld.floor),6,'click walks onto a ladder without auto-changing floor');
  await page.keyboard.press('e');assert.equal(await page.evaluate(()=>libraryWorld.floor),5,'E on the ladder changes floor');
  console.log('PASS stairs and ladders require the exact tile, including click-to-walk');
  assert.equal(await read(32395,32707,5),0,'Companion collection intentionally empty');await close();
  await go(32389,32707,8);await blocked(32388,32708,8);
  await clickCell(32388,32708);await page.waitForFunction(()=>document.getElementById('scene-note').textContent==='The door is locked.');
  assert.equal(await page.evaluate(()=>libraryWorld.secretRevealed),false);
  await go(32391,32707,8);await page.waitForTimeout(50);
  assert.equal(await page.locator('#traveller-speech').isVisible(),false,'covered trapdoor reveals no stair prompt');
  const earthCover=await page.evaluate(()=>new Promise(resolve=>{
   const canvas=document.getElementById('scene'),context=canvas.getContext('2d'),original=context.drawImage;
   const timer=setTimeout(()=>{context.drawImage=original;resolve(null)},2000);
   context.drawImage=function(image,...args){
    if(image instanceof HTMLCanvasElement&&image.width===canvas.width&&image.height===canvas.height&&args.length===2){
     const c=libraryWorld.camera;
     const pixels=[...context.getImageData(Math.round((32390-c.x)*32)+13,Math.round((32709-c.y)*32)+13,6,6).data];
     context.drawImage=original;clearTimeout(timer);resolve(pixels);
    }return original.call(this,image,...args);
   };
  }));
  const earthExpected=await page.evaluate(async world=>{
   const tile=world.tiles.find(t=>t.x===32391&&t.y===32710&&t.z===8),d=world.definitions[tile.ground.id];
   const index=((tile.y%d.patternY)*d.patternX+tile.x%d.patternX)*d.width*d.height+3,id=d.sprites[index];
   const atlas=new Image();atlas.src='assets/argent-world-atlas.png?revision='+world.clientRevision;await atlas.decode();
   const c=document.createElement('canvas');c.width=c.height=6;const g=c.getContext('2d');g.drawImage(atlas,(id%128)*32+13,Math.floor(id/128)*32+13,6,6,0,0,6,6);return [...g.getImageData(0,0,6,6).data];
  },world);
  assert.deepEqual(earthCover,earthExpected,'native raised earth covers the south basement wall up to the ceiling');
  await page.screenshot({path:'previews/argent-library-basement.png',fullPage:true});
  console.log('PASS actual canvas pixels: basement earth covers the rear wall');
  await blocked(32389,32709,7);await blocked(32392,32710,5);
  console.log('PASS Companion stair and ladder chain; no Legion, Chancery or hidden access');

  for(const [name,reader,count,forbidden] of [
   ['vanguard',[32391,32710,7],1,[32392,32713,7]],
   ['chevalier',[32394,32711,7],3,[32396,32710,7]],
   ['silverheart',[32393,32708,7],2,[32392,32710,5]],
   ['illuminated',[32391,32712,5],1,[32390,32715,5]],
   ['lorekeeper',[32395,32711,5],5,[32390,32715,5]],
   ['oathsworn',[32389,32711,5],1,[32389,32709,7]],
  ]){
   await role(name);await blocked(32388,32708,8);assert.equal(await read(...reader),count,name+' exact room books');await close();await blocked(...forbidden);
   console.log('PASS '+name+' room, bookstand and forbidden door');
  }
  await role('warden');await blocked(32388,32708,8);
  await checkDoorDepth(32389,32709,5);
  await blocked(32390,32708,4);await blocked(32391,32708,4);
  await checkRaisedPosition(32390,32707,4);
  await go(32390,32709,4);await page.keyboard.press('ArrowUp');
  assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:32390,y:32709,z:4},'Knightly table blocks walking');
  assert.equal(await read(32390,32708,4),0,"Wardens' Tower is intentionally empty");await close();
  await checkRaisedPosition(32388,32708,4);
  await page.screenshot({path:'previews/argent-library-raised-stairs.png',fullPage:true});
  console.log('PASS Knightly table collision and raised chair/stair rendering');
  await go(32389,32707,3);await go(32389,32707,8);assert.equal(await page.evaluate(()=>libraryWorld.secretRevealed),false,'Warden rank reveals no Hidden Path');
  console.log('PASS Warden tower stairs and trapdoor secrecy');

  for(const[name,reader,count,forbidden]of[
   ['initiate',[32391,32706,9],1,[32388,32708,9]],
   ['adept',[32386,32708,9],3,[32395,32708,9]],
   ['devoted',[32398,32708,9],4,[32389,32709,7]],
  ]){
   await role(name);await blocked(32388,32708,8);assert.equal(await page.evaluate(()=>libraryWorld.secretRevealed),true);
   assert.equal(await read(...reader),count,name+' exact room books');await close();await blocked(...forbidden);
   console.log('PASS '+name+' trapdoor, room access and real books');
  }
  await page.screenshot({path:'previews/argent-library-devoted.png',fullPage:true});
  await role('visitor');assert.deepEqual(await page.evaluate(()=>libraryWorld.position),{x:32394,y:32705,z:6});
  assert.equal(await page.evaluate(()=>state.books.every(b=>b.rooms.includes('public'))),true,'downgrade drops restricted books');
  await page.locator('#reload-map').click();await page.waitForFunction(()=>!document.getElementById('reload-map').disabled);
  if(staticPreview){
   assert.doesNotMatch(await page.locator('body').innerText(),/Bygg huset|Prøv kartet|Lagre kartet|Last inn|Spelvindauge|Tilpass skjermen|Local test/);
   assert.equal(await page.locator('a[href="builder.html"]').count(),0);
   const order=await page.evaluate(()=>{const card=document.querySelector('.traveller-card'),role=document.querySelector('.role-preview'),map=document.querySelector('#minimap');return Boolean(card.compareDocumentPosition(role)&Node.DOCUMENT_POSITION_FOLLOWING)&&Boolean(role.compareDocumentPosition(map)&Node.DOCUMENT_POSITION_FOLLOWING);});
   assert.equal(order,true,'role selector is between the character and minimap');
  }
  await page.screenshot({path:'previews/argent-library-public.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'previews/argent-library-mobile.png',fullPage:true});
  await role('companion');await go(32390,32707,6);
  await page.locator('#traveller-speech').waitFor({state:'visible'});
  assert.equal(await page.locator('#traveller-speech').innerText(),'Hit E to go up');
  await go(32397,32708,6);await page.keyboard.press('e');await page.locator('#archivist-speech').waitFor({state:'visible'});
  const speech=await page.locator('#archivist-speech').boundingBox(),viewport=await page.locator('.viewport').boundingBox();
  assert.ok(speech.x>=viewport.x&&speech.x+speech.width<=viewport.x+viewport.width&&speech.y>=viewport.y&&speech.y+speech.height<=viewport.y+viewport.height,'mobile NPC dialogue stays in the square viewport');
  await page.screenshot({path:'previews/argent-library-archivist-mobile.png',fullPage:true});
  await role('visitor');assert.equal(await page.locator('#archivist-speech').isVisible(),false,'role changes close the old conversation');
  assert.deepEqual(errors,[]);
  console.log('PASS rank downgrade, saved OTBM reload, mobile layout and no browser errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
