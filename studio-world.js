'use strict';
/* Play native OTMAP stacks with item metadata and pixels from the user's DAT/SPR.
   This local preview reads saved maps; OTS Creator remains the map editor. */
(async()=>{
  const scene=$('scene'),g=scene.getContext('2d',{alpha:false});
  const mini=$('minimap'),mg=mini.getContext('2d');
  const mask=document.createElement('canvas'),shade=mask.getContext('2d');
  const travellerSpeech=$('traveller-speech'),archivistSpeech=$('archivist-speech'),inscriptionSpeech=$('inscription');
  const TILE=32,keys=new Set(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const secretDegrees=['initiate','adept','devoted'];
  let world,atlas,art,tiles=new Map(),definitions={},bounds,player,camera={x:0,y:0};
  let route=[],pending=null,lastMove=0,haste=false,secret=false,lastRole=state.role,notice='',noticeUntil=0,loading=false;
  let requestGeneration=0;
  let conversation=null,inscription=null;
  let archivistLines;
  let staticBooks=null;
  const staticPreview=document.body.dataset.staticLibrary==='true';
  const isArchivist=npc=>/^(?:the\s+)?archivist$/i.test(npc.name.trim());
  const key=(x,y,z)=>`${x},${y},${z}`;
  const at=(x,y,z=player?.z)=>tiles.get(key(x,y,z));
  const allItems=t=>t?[t.ground,...t.items].filter(Boolean):[];
  const onPlayerTile=t=>t?.x===player?.x&&t?.y===player?.y&&t?.z===player?.z;
  const solid=item=>item.blocksMovement||/\bknightly table\b/i.test(item.name||'')||definitions[item.id]?.props.blocking;
  function travellerOffset(){
    const raised=allItems(at(player?.x,player?.y)).some(i=>/\bknightly chair\b|\bstairs\b/i.test(i.name||''));
    return {x:raised?-9:0,y:raised?-6:0};
  }
  const rankOf=t=>t?.rank||(t?.zones||[]).map(id=>(world.zones[id]||'').toLowerCase()).find(name=>state.ranks.some(r=>r.key===name))||null;
  const isGate=item=>item.door||item.id===1628||item.id===1630;
  const isSecretStep=item=>item.secret||item.aid===62001;
  const secretVisible=()=>state.nativeLibrary?secretDegrees.includes(state.role):secret;
  const interactive=item=>(!item.secret||secretVisible())&&(item.destination||item.aid||item.text||item.shelf||item.readingPoint||isGate(item)||[2435,2436,2437,2602,2816,2821].includes(item.id));
  function permitted(t){return t&&canEnter(rankOf(t));}
  function walkable(x,y,z=player?.z){
    const t=at(x,y,z);if(!t?.ground||!permitted(t))return false;
    if(world.creatures.some(npc=>isArchivist(npc)&&npc.x===x&&npc.y===y&&npc.z===z))return false;
    return allItems(t).every(item=>{
      if(item.alwaysLocked)return false;
      if(item.secret)return true; // ordinary covered floor for non-initiates
      if(isSecretStep(item))return secret&&canEnter('initiate');
      if(item.destination)return true;
      if(isGate(item))return canEnter(rankOf(t));
      return !solid(item);
    });
  }
  function say(text,duration=5000){notice=text;noticeUntil=performance.now()+duration;$('scene-note').textContent=text;}
  function closeConversation(){conversation=null;if(archivistSpeech)archivistSpeech.hidden=true;}
  function closeInscription(){inscription=null;if(inscriptionSpeech)inscriptionSpeech.hidden=true;}
  if(inscriptionSpeech)$('inscription-close').onclick=()=>{closeInscription();scene.focus({preventScroll:true});};
  function talkToArchivist(npc){
    closeInscription();
    conversation=npc;
    if(!archivistSpeech)return;
    $('archivist-message').textContent=archivistLines['Welcome'];
    archivistSpeech.hidden=false;
    placeSpeech(archivistSpeech,npc);
  }
  function archivistGuide(){
    const role=state.role;
    if(secretDegrees.includes(role))return archivistLines['The Hidden Path'];
    if(['warden','lwarden'].includes(role))return archivistLines['Wardens'];
    if(['vanguard','chevalier','silverheart'].includes(role))return archivistLines['Legion'];
    if(['illuminated','lorekeeper','oathsworn'].includes(role))return archivistLines['Chancery'];
    if(canEnter('companion'))return archivistLines['Companions'];
    return archivistLines['Public'];
  }
  if(archivistSpeech){
    $('archivist-guide').onclick=()=>{$('archivist-message').textContent=archivistGuide();if(conversation)placeSpeech(archivistSpeech,conversation);scene.focus({preventScroll:true});};
    $('archivist-books').onclick=()=>{closeConversation();openCollection(null);};
    $('archivist-close').onclick=()=>{closeConversation();scene.focus({preventScroll:true});};
  }
  function locationChanged(){
    state.floor=player.z>7?1:0;
    const rank=rankOf(at(player.x,player.y));
    const section={companion:1,illuminated:2,chevalier:2,lorekeeper:3,silverheart:3,oathsworn:4,warden:4}[rank]||0;
    state.target=sections[section].z;
    updateUI();
  }
  let catalogueGeneration=0;
  async function loadBooks(){
    if(!state.nativeLibrary)return;
    const generation=++catalogueGeneration,role=state.role;
    const response=await fetch(document.body.dataset.booksUrl||'studio/library?role='+encodeURIComponent(role),{cache:'no-store'});
    let books=await response.json();if(!response.ok)throw Error(books.error||'The book collection could not be loaded.');
    if(staticPreview){staticBooks=books;books=books.filter(b=>b.rooms.some(canEnter));}
    if(generation!==catalogueGeneration||role!==state.role)return;
    state.books=books;updateUI();
  }
  function refreshHUD(){
    if(!world||!player)return;
    if(lastRole!==state.role){
      lastRole=state.role;route=[];pending=null;
      closeConversation();closeInscription();
      if(state.nativeLibrary){
        state.books=[];state.book=null;state.room=null;
        document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
        loadBooks().catch(error=>say(error.message,12000));
      }
      if(!canEnter('initiate'))secret=false;
      if(!walkable(player.x,player.y)){
        const [x,y,z]=world.spawn;player={...player,x,y,z,facing:world.spawnFacing||'south'};
        updateBounds();state.floor=z>7?1:0;
        say('Your rank has changed. You return to the entrance.');
        queueMicrotask(updateUI);
      }
    }
    const rank=rankOf(at(player.x,player.y));
    $('place-label').textContent=secretDegrees.includes(rank)?'THE HIDDEN PATH':state.nativeLibrary?'THE ARGENT LIBRARY':'THE VANDURA ARCHIVES';
    $('traveller-location').textContent=rank==='public'?'Public · Traveller':rank?rankName(rank)+' collection':'The outer archive';
    $('depth-label').textContent=state.nativeLibrary?`FLOOR ${player.z} · ${player.z===6?'ENTRANCE':player.z===7?'THE LEGION':player.z===5?'THE CHANCERY':player.z<=4?"WARDENS’ TOWER":player.z===9?'THE HIDDEN PATH':'LOWER ARCHIVES'}`:player.z===7?'MAIN LIBRARY':`FLOOR ${7-player.z} · ${player.z>7?'BELOW THE ARCHIVES':'UPPER ARCHIVES'}`;
    $('coordinates').textContent=`${player.x} · ${player.y} · ${player.z}`;
    $('back').disabled=$('forward').disabled=false;
    $('shelf-left').hidden=$('shelf-right').hidden=true;
  }
  document.addEventListener('archive:update',refreshHUD);
  function updateBounds(){
    const floor=world.tiles.filter(t=>t.z===player.z);
    bounds={left:Math.min(...floor.map(t=>t.x))-1,top:Math.min(...floor.map(t=>t.y))-1,
      right:Math.max(...floor.map(t=>t.x))+2,bottom:Math.max(...floor.map(t=>t.y))+2};
  }
  function parseArchivistDialogue(markdown){
    const headings=[...markdown.matchAll(/^##[ \t]+(.+?)\s*$/gm)],result={};
    headings.forEach((heading,index)=>{
      result[heading[1].trim()]=markdown.slice(heading.index+heading[0].length,headings[index+1]?.index??markdown.length).trim();
    });
    for(const name of ['Welcome','The Hidden Path','Wardens','Legion','Chancery','Companions','Public','Button: directions','Button: books','Button: goodbye']){
      if(!result[name])throw Error('The Archivist text is missing: '+name+'. Check content/archivist.md.');
    }
    return result;
  }
  async function load(){
    if(loading)return;loading=true;$('reload-map').disabled=true;
    const generation=++requestGeneration;
    try{
      const response=await fetch(document.body.dataset.worldUrl||'studio/world',{cache:'no-store'}),next=await response.json();
      if(!response.ok)throw Error(next.error||'The saved map could not be loaded.');
      const dialogueResponse=await fetch('content/archivist.md',{cache:'no-store'});
      if(!dialogueResponse.ok)throw Error('The Archivist dialogue could not be loaded.');
      const dialogue=parseArchivistDialogue(await dialogueResponse.text());
      const image=new Image();image.src=(document.body.dataset.atlasUrl||'studio/atlas.png')+'?revision='+encodeURIComponent(next.clientRevision);await image.decode();
      if(generation!==requestGeneration)return;
      world=next;definitions=next.definitions;atlas=image;archivistLines=dialogue;
      $('archivist-guide').textContent=dialogue['Button: directions'];
      $('archivist-books').textContent=dialogue['Button: books'];
      $('archivist-close').textContent=dialogue['Button: goodbye'];
      closeConversation();closeInscription();
      if(next.integration==='argent-library-v2'){
        state.nativeLibrary=true;state.nativeGrants=next.accessGrants;state.nativeRooms=next.rooms;
        
        $('help').querySelectorAll('p').forEach(n=>{if(n.textContent.includes('Private book texts remain sealed'))n.textContent='Choose Explore as to test a rank. Walk up to a bookcase, alchemistic bookstand or Large book and press E to read. Stairs and ladders also use E.';});
      }
      tiles=new Map(world.tiles.map(t=>[key(t.x,t.y,t.z),t]));route=[];pending=null;keys.clear();
      if(!player||!walkable(player.x,player.y,player.z)){
        const [x,y,z]=world.spawn;player={x,y,z,facing:world.spawnFacing||'south'};
        if(!walkable(x,y,z))throw Error('The entrance is not accessible. Please reload the library.');
      }
      updateBounds();locationChanged();
      if(state.nativeLibrary)await loadBooks();
      $('dark-message').hidden=true;document.body.dataset.artReady='true';
      say('Welcome, Traveller. Walk, explore, and find a story.');
    }catch(error){
      say(error.message,12000);
      if(!world){$('dark-message').hidden=false;$('dark-message').querySelector('h2').textContent='The library could not be opened';$('start-instruction').textContent='Reload this page to try again.';$('start-status').textContent=error.message;}
    }finally{loading=false;$('reload-map').disabled=false;}
  }
  function nearby(){
    if(!player)return null;
    let best=null;
    for(const [dx,dy]of [[0,-1],[-1,0],[1,0],[0,1],[0,0],[-1,-1],[1,-1],[-1,1],[1,1]]){
      const t=at(player.x+dx,player.y+dy);if(!t)continue;
      const candidates=allItems(t).filter(i=>interactive(i)&&(!i.destination||onPlayerTile(t)));
      const item=candidates.find(i=>i.aid===62000||i.destination||i.readingPoint||i.shelf||i.text)||candidates[0];
      if(!item)continue;
      const distance=Math.hypot(dx,dy),facing=player.facing==='north'?dy<0:player.facing==='south'?dy>0:player.facing==='west'?dx<0:dx>0;
      const score=distance-(facing?.4:0);
      if(!best||score<best.score)best={t,item,score};
    }
    for(const npc of world.creatures){
      if(!isArchivist(npc)||npc.z!==player.z)continue;
      const distance=Math.hypot(npc.x-player.x,npc.y-player.y);
      if(Math.max(Math.abs(npc.x-player.x),Math.abs(npc.y-player.y))>3)continue;
      const t=at(npc.x,npc.y,npc.z);if(!t)continue;
      const score=distance-.6;
      if(!best||score<best.score)best={t,npc,score};
    }
    return best;
  }
  function inspect(object=nearby()){
    if(!object){say('Walk up to a bookcase, The Archivist or the stairs.');return;}
    const {t,item,npc}=object;
    if(npc?Math.max(Math.abs(t.x-player.x),Math.abs(t.y-player.y))>3:Math.hypot(t.x-player.x,t.y-player.y)>1.5){say('Come a little closer.');return;}
    route=[];pending=null;
    if(npc){
      if(!canEnter(rankOf(t))){say(rankName(rankOf(t))+' access required.');return;}
      talkToArchivist(npc);return;
    }
    if(item.alwaysLocked){say('The door is locked.');return;}
    if(item.aid===62000){
      if(canEnter('initiate')){secret=true;say('Stone grinds behind Roderic. The hidden stair is revealed.',9000);}
      else say(item.text||'Roderic Rivershaw, Founder & Keeper of Records',9000);
      return;
    }
    if(item.destination){
      if(!onPlayerTile(t)){say('Stand on the stairs or ladder, then press E.');return;}
      if(item.secret&&!secretVisible())return;
      if(!item.secret&&isSecretStep(item)&&(!secret||!canEnter('initiate'))){say('Only cold stone lies behind the statue.');return;}
      const [x,y,z]=item.destination;
      if(!walkable(x,y,z)){const required=rankOf(at(x,y,z));say(required&&!canEnter(required)?rankName(required)+' access required.':'The way ahead is blocked.');return;}
      Object.assign(player,{x,y,z});updateBounds();locationChanged();say(state.nativeLibrary?'Floor '+z+' · '+(rankOf(at(x,y,z))||'Public'):z>7?'The Hidden Path · beneath the archives.':'You return to the upper library.');return;
    }
    const rank=rankOf(t);
    if(!canEnter(rank)){say(rankName(rank)+' access required.');return;}
    if(isGate(item)){say('The gate is open. You may pass.');return;}
    if(state.nativeLibrary&&(item.shelf||item.readingPoint)){
      const room=item.libraryRoom||rank||'public';
      const title=world.rooms.find(r=>r.rank===room)?.title||rankName(room);
      openCollection(null,null,{rank:room,title: title+(item.shelf?' · Bookshelf':''),bookIds:item.bookIds||[]});return;
    }
    if(item.text){closeConversation();inscription=t;$('inscription-title').textContent=item.inscriptionTitle||'Inscription';$('inscription-text').textContent=item.text;inscriptionSpeech.hidden=false;placeSpeech(inscriptionSpeech,t);scene.focus({preventScroll:true});return;}
    if(item.id===2821){const book=state.books.find(b=>b.slug==='legends-of-the-argent-gryphon');if(book){openBook(book);return;}}
    if(secretDegrees.includes(rank))openCollection(null,null,{rank,title:rankName(rank)+' · The Hidden Path'});
    else if(rank)openCollection(null,null,{rank,title:rankName(rank)+' collection'});
    else openCollection(0);
  }
  function move(dx,dy){
    if(!world||loading)return false;
    player.facing=dx<0?'west':dx>0?'east':dy<0?'north':'south';
    if(!walkable(player.x+dx,player.y+dy)){
      const rank=rankOf(at(player.x+dx,player.y+dy));if(rank&&!canEnter(rank))say('Locked · '+rankName(rank)+' access required.');return false;
    }
    player.x+=dx;player.y+=dy;lastMove=performance.now();locationChanged();return true;
  }
  function pathTo(targets){
    const wanted=new Set(targets.map(p=>key(p.x,p.y,player.z)));
    const start=key(player.x,player.y,player.z),queue=[{x:player.x,y:player.y}],parents=new Map([[start,null]]);
    let found;
    for(let i=0;i<queue.length;i++){
      const p=queue[i],id=key(p.x,p.y,player.z);if(wanted.has(id)){found=id;break;}
      for(const [dx,dy]of [[0,-1],[-1,0],[1,0],[0,1]]){
        const x=p.x+dx,y=p.y+dy,next=key(x,y,player.z);
        if(!parents.has(next)&&walkable(x,y)){parents.set(next,id);queue.push({x,y});}
      }
    }
    if(!found)return null;
    const result=[];while(found!==start){const [x,y]=found.split(',').map(Number);result.push({x,y});found=parents.get(found);}return result.reverse();
  }
  const directions={w:[0,-1],ArrowUp:[0,-1],s:[0,1],ArrowDown:[0,1],a:[-1,0],ArrowLeft:[-1,0],d:[1,0],ArrowRight:[1,0]};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&inscription){e.preventDefault();closeInscription();scene.focus({preventScroll:true});return;}
    if(document.querySelector('dialog[open]')||e.target.matches('input,textarea,select,button,a')||e.metaKey||e.ctrlKey||e.altKey)return;
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(directions[k]){e.preventDefault();keys.add(k);route=[];pending=null;if(!e.repeat)move(...directions[k]);}
    if(k==='e'&&!e.repeat){e.preventDefault();inspect();}
    if(k==='l'&&!e.repeat){e.preventDefault();castLight();}
    if(k==='h'&&!e.repeat){e.preventDefault();castHaste();}
  });
  document.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
  addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('dialog').forEach(d=>new MutationObserver(()=>{if(d.open){keys.clear();route=[];pending=null;}}).observe(d,{attributes:true,attributeFilter:['open']}));
  document.addEventListener('archive:walk',e=>{route=[];move(0,e.detail>0?-1:1);});
  $('move-west').onclick=()=>{route=[];move(-1,0);};$('move-east').onclick=()=>{route=[];move(1,0);};
  $('interact').onclick=()=>inspect();$('reload-map').onclick=load;
  function castHaste(){haste=!haste;$('haste').setAttribute('aria-pressed',String(haste));$('haste-status').textContent=haste?'HASTE IS ACTIVE':'WALK FASTER';say(haste?'Utani hur!':'Haste wears off.');}
  $('haste').disabled=false;$('haste').onclick=castHaste;
  scene.onclick=e=>{
    if(!player)return;scene.focus();const r=scene.getBoundingClientRect();
    const x=Math.floor((e.clientX-r.left)/r.width*scene.width/TILE+camera.x),y=Math.floor((e.clientY-r.top)/r.height*scene.height/TILE+camera.y),t=at(x,y);
    if(!t)return;
    const npc=world.creatures.find(n=>isArchivist(n)&&n.x===x&&n.y===y&&n.z===player.z);
    if(npc&&Math.max(Math.abs(x-player.x),Math.abs(y-player.y))<=3){inspect({t,npc});return;}
    const item=allItems(t).find(interactive);
    if(item?.destination){
      const path=walkable(x,y)?pathTo([{x,y}]):null;
      if(path===null){say('There is no open path.');return;}
      route=path;pending=null;return;
    }
    const offsets=npc?Array.from({length:49},(_,n)=>[n%7-3,Math.floor(n/7)-3]):[[0,-1],[-1,0],[1,0],[0,1]];
    const targets=item||npc?offsets.map(([dx,dy])=>({x:x+dx,y:y+dy})).filter(p=>walkable(p.x,p.y)):walkable(x,y)?[{x,y}]:[];
    const path=pathTo(targets);if(path===null){say('There is no open path.');return;}
    route=path;pending=npc?{t,npc}:item?{t,item}:null;if(!route.length&&pending){const object=pending;pending=null;inspect(object);}
  };
  function sprite(id,x,y){if(id)g.drawImage(atlas,(id%128)*32,Math.floor(id/128)*32,32,32,Math.round(x),Math.round(y),32,32);}
  const displayedId=(item,t)=>item.secret&&!secretVisible()?item.coverId:isGate(item)&&!item.alwaysLocked&&canEnter(rankOf(t))?(item.openId||1630):item.id;
  const topItem=(item,t)=>Boolean((definitions[displayedId(item,t)]||definitions[item.id])?.props.top);
  function drawItem(item,t,time,elevation=0){
    if(!item.secret&&isSecretStep(item)&&!secret)return;
    const id=displayedId(item,t),d=definitions[id]||definitions[item.id];if(!d)return;
    const px=((t.x%d.patternX)+d.patternX)%d.patternX,py=((t.y%d.patternY)+d.patternY)%d.patternY;
    const frame=reduced?0:Math.floor(time/300)%Math.max(1,d.frames);
    const depth=t.z-player.z;
    const left=(t.x+depth-camera.x-d.width+1)*TILE-(d.props.offsetX||0)-elevation;
    const top=(t.y+depth-camera.y-d.height+1)*TILE-(d.props.offsetY||0)-elevation;
    for(let layer=0;layer<d.layers;layer++)for(let sy=0;sy<d.height;sy++)for(let sx=0;sx<d.width;sx++){
      const index=((((frame*d.patternZ)*d.patternY+py)*d.patternX+px)*d.layers+layer)*d.height*d.width+sy*d.width+sx;
      sprite(d.sprites[index],left+(d.width-1-sx)*TILE,top+(d.height-1-sy)*TILE);
    }
  }
  function drawMini(){
    const width=bounds.right-bounds.left,height=bounds.bottom-bounds.top,scale=Math.min(mini.width/width,mini.height/height);
    mg.fillStyle='#11190f';mg.fillRect(0,0,mini.width,mini.height);
    for(const t of world.tiles){if(t.z!==player.z)continue;mg.fillStyle=allItems(t).some(i=>definitions[i.id]?.props.blocking)?'#444a39':'#7c8862';mg.fillRect((t.x-bounds.left)*scale,(t.y-bounds.top)*scale,Math.max(1,scale-1),Math.max(1,scale-1));}
    mg.fillStyle='#ffe5a2';mg.fillRect((player.x-bounds.left)*scale-1,(player.y-bounds.top)*scale-1,scale+1,scale+1);
  }
  function light(time,visible){
    if(mask.width!==scene.width||mask.height!==scene.height){mask.width=scene.width;mask.height=scene.height;}
    shade.globalCompositeOperation='source-over';shade.fillStyle='#030806f5';shade.fillRect(0,0,mask.width,mask.height);
    function glow(x,y,radius,strength){
      const grad=shade.createRadialGradient(x,y,0,x,y,radius);grad.addColorStop(0,`rgba(0,0,0,${strength})`);grad.addColorStop(.35,`rgba(0,0,0,${strength*.85})`);grad.addColorStop(1,'transparent');
      shade.globalCompositeOperation='destination-out';shade.fillStyle=grad;shade.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    const underground=player.z>7;
    const offset=travellerOffset();
    glow((player.x+.5-camera.x)*TILE+offset.x,(player.y+.4-camera.y)*TILE+offset.y,state.light?(underground?155:265):60,state.light?.98:.4);
    for(const t of visible)for(const item of allItems(t)){
      const p=definitions[item.id]?.props;if(p?.light)glow((t.x+.5-camera.x)*TILE,(t.y-camera.y)*TILE,(underground?60:100)+(p.lightLevel||1)*5,.9);
    }
    g.drawImage(mask,0,0);
  }
  function resize(){const r=scene.getBoundingClientRect(),scale=innerWidth<=740?1:1.5;scene.width=Math.max(1,Math.round(r.width/scale));scene.height=Math.max(1,Math.round(r.height/scale));g.imageSmoothingEnabled=false;}
  new ResizeObserver(resize).observe(scene);resize();
  function placeSpeech(element,position,offset={x:0,y:0}){
    const rect=scene.getBoundingClientRect(),scaleX=rect.width/scene.width,scaleY=rect.height/scene.height;
    const x=((position.x+.5-camera.x)*TILE+offset.x)*scaleX,y=((position.y-camera.y)*TILE-29+offset.y)*scaleY;
    const width=element.offsetWidth,height=element.offsetHeight;
    const left=Math.max(10,Math.min(rect.width-width-10,x-width/2));
    const below=y-height-10<40;
    const top=Math.max(40,Math.min(rect.height-height-42,below?y+65*scaleY:y-height-10));
    element.classList.toggle('below',below);
    element.style.left=left+'px';element.style.top=top+'px';
    element.style.setProperty('--speech-tip',Math.max(14,Math.min(width-14,x-left))+'px');
  }
  function draw(now){
    if(world&&atlas&&player&&art){
      const step=haste?120:210;
      if(now-lastMove>=step&&!document.querySelector('dialog[open]')){
        const held=[...keys].find(k=>directions[k]);if(held)move(...directions[held]);
        else if(route.length){const next=route.shift();if(!move(next.x-player.x,next.y-player.y))route=[];}
        else if(pending){const object=pending;pending=null;inspect(object);}
      }
      const vw=scene.width/TILE,vh=scene.height/TILE;
      const playerOffset=travellerOffset();
      camera.x=Math.max(bounds.left,Math.min(bounds.right-vw,player.x+.5-vw/2));camera.y=Math.max(bounds.top,Math.min(bounds.bottom-vh,player.y+.5-vh/2));
      g.fillStyle='#080d09';g.fillRect(0,0,scene.width,scene.height);
      // Tibia floors recede one tile down/right per level. Paint distant
      // floors first. Within each floor, paint complete tiles in order so
      // raised earth covers the walls behind it, as in the native client.
      const lastFloor=player.z<=7?7:Math.min(15,player.z+2);
      let currentVisible=[];
      for(const z of world.floors.filter(z=>z>=player.z&&z<=lastFloor).sort((a,b)=>b-a)){
        if(state.nativeLibrary&&z===9&&z>player.z&&!canEnter('initiate'))continue;
        const depth=z-player.z;
        const visible=world.tiles.filter(t=>t.z===z&&t.x+depth>=camera.x-3&&t.x+depth<=camera.x+vw+3&&t.y+depth>=camera.y-3&&t.y+depth<=camera.y+vh+3).sort((a,b)=>a.y-b.y||a.x-b.x);
        // The client's top-order sprites (including open doors) cover actors on the same tile.
        const objects=visible.flatMap(t=>[{x:t.x,y:t.y,t},{x:t.x,y:t.y,t,top:true}]);
        if(z===player.z){currentVisible=visible;objects.push({x:player.x,y:player.y,traveller:true});}
        objects.sort((a,b)=>a.y-b.y||a.x-b.x||(a.top?2:a.traveller?1:0)-(b.top?2:b.traveller?1:0));
        for(const o of objects){
          if(o.traveller){const moving=now-lastMove<210,frame=moving&&!reduced?art.animationFrame('traveller',player.facing,now):0;g.drawImage(art.outfit('traveller',player.facing,frame),(player.x-camera.x)*TILE-32+playerOffset.x,(player.y-camera.y)*TILE-39+playerOffset.y);}
          else {if(!o.top&&o.t.ground)drawItem(o.t.ground,o.t,now);let elevation=definitions[o.t.ground?.id]?.props.height||0;for(const item of o.t.items){if(topItem(item,o.t)===Boolean(o.top))drawItem(item,o.t,now,elevation);elevation=Math.min(24,elevation+(definitions[item.id]?.props.height||0));}}
        }
        for(const npc of world.creatures){if(npc.z===z&&isArchivist(npc))g.drawImage(art.outfit('archivist','west'),(npc.x+depth-camera.x)*TILE-32,(npc.y+depth-camera.y)*TILE-38);}
        if(z>player.z){g.fillStyle='rgba(3,8,6,.28)';g.fillRect(0,0,scene.width,scene.height);}
      }
      light(now,currentVisible);drawMini();
      g.font='bold 8px monospace';g.textAlign='center';g.fillStyle='#cbd28f';g.fillText('Traveller',(player.x+.5-camera.x)*TILE+playerOffset.x,(player.y-camera.y)*TILE-14+playerOffset.y);
      for(const npc of world.creatures)if(npc.z===player.z&&isArchivist(npc)){
        g.fillStyle='#cbd28f';g.fillText('The Archivist',(npc.x+.5-camera.x)*TILE,(npc.y-camera.y)*TILE-14);
      }
      const currentStep=allItems(at(player.x,player.y)).find(i=>i.destination&&interactive(i));
      const direction=currentStep?.destination[2]<player.z?'up':currentStep?.destination[2]>player.z?'down':null;
      if(travellerSpeech){
        travellerSpeech.hidden=!direction;
        if(direction){const text='Hit E to go '+direction;if(travellerSpeech.textContent!==text)travellerSpeech.textContent=text;placeSpeech(travellerSpeech,player,playerOffset);}
      }
      if(conversation&&archivistSpeech){
        if(conversation.z!==player.z||Math.max(Math.abs(conversation.x-player.x),Math.abs(conversation.y-player.y))>3)closeConversation();
        else placeSpeech(archivistSpeech,conversation);
      }
      if(inscription&&inscriptionSpeech){
        if(inscription.z!==player.z||Math.hypot(inscription.x-player.x,inscription.y-player.y)>1.5||!permitted(inscription))closeInscription();
        else placeSpeech(inscriptionSpeech,inscription);
      }
      const near=nearby();$('interact').querySelector('span').textContent=direction?'Go '+direction:near?.npc?'Talk to The Archivist':near?.item?.destination?'Use stairs':near?.item?.shelf||near?.item?.readingPoint?'Read books':near?.item?.aid===62000?'Inspect Roderic':near?.item?.text?(near.item.inscriptionTitle==='Blackboard'?'Read blackboard':'Read inscription'):'Inspect nearby';
      $('scene-note').textContent=now<noticeUntil?notice:'WASD or arrow keys to walk · E to read, use stairs, or speak to The Archivist';
    }
    requestAnimationFrame(draw);
  }
  window.libraryWorld=Object.freeze({get position(){return player?{x:player.x,y:player.y,z:player.z}:null;},get facing(){return player?.facing;},get camera(){return {...camera};},get floor(){return player?.z;},get secretRevealed(){return secretVisible();},
    inspectCell(x,y,z=player?.z){const t=at(x,y,z);return t?{...t,walkable:Boolean(walkable(x,y,z)),rank:rankOf(t)}:null;}});
  try{art=await window.tibiaArtReady;const portrait=$('portrait').getContext('2d');portrait.imageSmoothingEnabled=false;portrait.drawImage(art.outfit('traveller','south'),-24,-17);await load();requestAnimationFrame(draw);}
  catch(error){$('start-status').textContent=error.message;$('dark-message').hidden=false;}
})();
