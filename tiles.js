'use strict';
/* Prototype 02: a tile-based, oblique-overhead library using the user-supplied Tibia sprites.
   app.js supplies the public catalogue, sanitised reader and demo rank model.
   No game client, server protocol or proprietary game code is emulated. */
(async () => {
  const scene = $('scene');
  const g = scene.getContext('2d', { alpha: false });
  const lightMask=document.createElement('canvas'),shade=lightMask.getContext('2d');
  const mapCanvas = $('minimap');
  const mapContext = mapCanvas.getContext('2d');
  const TILE = 32;
  const customPreview=new URLSearchParams(location.search).get('map')==='bygg';
  let previewError='',mapData;
  if(customPreview){
    try{
      const saved=localStorage.getItem(ArchiveMapFile.previewKey);
      if(!saved)throw Error('Opne byggjesida og trykk «Prøv huset» først.');
      mapData=ArchiveMapFile.validate(JSON.parse(saved));
      if(!ArchiveMapFile.canStart(mapData))throw Error('Startstaden i kartet må stå på eit ledig golvfelt.');
    }catch(error){previewError=error.message;mapData=null;}
  }
  if(!mapData){
    try{await ArchiveMap.ready;mapData=ArchiveMap.createDefault();}
    catch(error){
      $('dark-message').querySelector('h2').textContent='The library map could not be loaded.';
      $('start-instruction').textContent='Please reload the page to try again.';
      $('start-status').textContent=error.message;return;
    }
  }
  if(customPreview){
    const banner=document.createElement('p');banner.className='builder-preview';
    banner.append(document.createTextNode(previewError?'Kartet kunne ikkje opnast: '+previewError+' Standardkartet er vist. ':'Du prøver huset ditt. '));
    const back=document.createElement('a');back.href='builder.html';back.textContent='← Tilbake til bygging';banner.append(back);
    document.getElementById('experience').before(banner);
  }
  const WIDTH=mapData.width,HEIGHT=mapData.height;
  const roomCentres=ArchiveMap.roomCentres;
  const map=mapData.cells;
  const lightSources=ArchiveMap.lightSources(map);
  const player = { x: mapData.spawn.x, y: mapData.spawn.y, drawX: mapData.spawn.x, drawY: mapData.spawn.y, facing: 'north', moving: false };
  const camera = { x: 0, y: 0 };
  const keys = new Set();
  let art = null;
  let hasStarted = false;
  let route = [];
  let pendingInspection = null;
  const STEP_MS=210,HASTE_STEP_MS=120;
  let haste=false,movementDuration=STEP_MS;
  const stepDuration=()=>haste?HASTE_STEP_MS:STEP_MS;
  let lastStep = 0;
  let lastMoveAt=-Infinity,walkStarted=0;
  let stepFrom={x:player.x,y:player.y};
  function settlePlayer(){
    player.drawX=player.x;player.drawY=player.y;player.moving=false;
    stepFrom={x:player.x,y:player.y};lastMoveAt=-Infinity;walkStarted=0;
  }
  let previousFrame = 0;
  let spellSpokenUntil = 0,spellSpokenText='';
  let worldSpeech = null;
  let lastLight = state.light;
  let highlighted = null;
  let notice = '';
  let noticeUntil = 0;
  let lastRole = state.role;
  let currentRoom = 0;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tile(x, y) {
    return map[y]?.[x] || null;
  }
  const requiredRank=ArchiveMap.requiredRank;
  function gateOpen(t) {
    return t?.kind === 'gate' && canEnter(t.rank);
  }
  function walkable(x, y) {
    const t = tile(x, y);
    const statue=t?.kind==='statuePart'?ArchiveMap.statueAnchor(map,x,y):null;
    return t && t.ground!=='void' && (t.kind === 'floor' || t.kind === 'chair' || gateOpen(t) || Boolean(statue));
  }
  function interactive(t) {
    return t && (Boolean(t.board)||['shelf','desk','lectern','gate','archivist','statue','statuePart'].includes(t.kind));
  }
  function say(text, duration = 3200) {
    notice = text;
    noticeUntil = performance.now() + duration;
    $('scene-note').textContent = text;
  }
  function nearestObject() {
    let best = null;
    for (let y = player.y - 1; y <= player.y + 1; y++) {
      for (let x = player.x - 1; x <= player.x + 1; x++) {
        const t = tile(x, y);
        if (!interactive(t)) continue;
        const distance = Math.hypot(x - player.x, y - player.y);
        const facing = player.facing === 'north' ? y < player.y : player.facing === 'south' ? y > player.y : player.facing === 'west' ? x < player.x : x > player.x;
        const score = distance - (facing ? 0.4 : 0);
        if (!best || score < best.score) best = { x, y, t, score };
      }
    }
    return best;
  }
  function describe(object) {
    if (!object) return 'Walk up to a shelf or a reading desk.';
    if(object.t.board)return 'Read the room catalogue';
    if (object.t.kind === 'archivist') return 'Speak to the archivist';
    if(['statue','statuePart'].includes(object.t.kind))return 'Read the statue inscription';
    if (object.t.kind === 'gate') return gateOpen(object.t) ? 'Inspect the open gate' : rankName(object.t.rank) + ' gate · locked';
    if (object.t.kind === 'lectern') return 'Read the book on the table';
    return object.t.section === 0 ? 'Browse the nearby books' : 'Inspect the sealed volumes';
  }
  function openRoomCatalogue(room) {
    const rank=requiredRank(room.section,room.wing);
    const titles={companion:'The Companions’ Hall',illuminated:'The Illuminated Archive',chevalier:'The Chevaliers’ Archive',lorekeeper:'The Lorekeepers’ Vault',silverheart:'The Silverheart Archive',oathsworn:'The Oathsworn Archive',warden:'The Warden’s Archive'};
    const title=room.section===0?(room.wing==='left'?'Legends & chronicles':'Poetry & tales'):titles[rank];
    openCollection(room.section,room.section===0?room.wing:null,{rank,title});
  }
  function inspect(object = nearestObject()) {
    if(!hasStarted)return;
    if (!object || Math.hypot(object.x - player.x, object.y - player.y) > 1.5) {
      say('Come a little closer to a shelf or reading desk.');
      return;
    }
    route = [];
    pendingInspection = null;
    if(object.t.board){openRoomCatalogue(object.t.board);return;}
    if(['statue','statuePart'].includes(object.t.kind)){
      let anchor={x:object.x,y:object.y};
      if(object.t.kind==='statuePart'){
        for(let y=object.y;y<=object.y+1;y++)for(let x=object.x;x<=object.x+1;x++)if(tile(x,y)?.kind==='statue')anchor={x,y};
      }
      const text='Roderic Rivershaw, Founder & Keeper of Records';
      worldSpeech={x:anchor.x-.5,y:anchor.y-1,text,until:performance.now()+9000};
      say(text,9000);return;
    }
    if (object.t.kind === 'archivist') {
      const text='The outer shelves are yours to read. Rank opens the deeper rooms.';
      worldSpeech={x:object.x,y:object.y,text,until:performance.now()+6500};
      say('Archivist: “'+text+'”',6500);
      return;
    }
    if (object.t.kind === 'gate') {
      if (gateOpen(object.t)) say('The gate is open. You may pass.');
      else say('The gate holds fast. ' + rankName(object.t.rank) + ' access required.', 5000);
      return;
    }
    if (object.t.kind === 'lectern' && state.books.length) {
      state.collection = 0;
      state.wing = 'left';
      state.room = null;
      openBook(state.books.find(b => b.slug === 'legends-of-the-argent-gryphon'));
      return;
    }
    openRoomCatalogue(object.t);
  }

  function move(dx, dy, now = performance.now()) {
    if(!hasStarted)return false;
    player.facing = dx < 0 ? 'west' : dx > 0 ? 'east' : dy < 0 ? 'north' : 'south';
    const x = player.x + dx;
    const y = player.y + dy;
    if (!walkable(x, y)) {
      const t = tile(x, y);
      player.moving=false;
      if (t?.kind === 'gate') say('Locked · ' + rankName(t.rank) + ' access required.');
      return false;
    }
    if(!player.moving)walkStarted=now;
    stepFrom={x:player.x,y:player.y};lastMoveAt=now;movementDuration=stepDuration();
    player.x = x;
    player.y = y;
    player.moving = true;
    lastStep = now;
    syncLocation();
    return true;
  }
  function syncLocation() {
    currentRoom = customPreview ? (tile(player.x,player.y)?.section??0) : roomCentres.reduce((best, y, i) => Math.abs(y - player.y) < Math.abs(roomCentres[best] - player.y) ? i : best, 0);
    state.target = sections[currentRoom].z;
    updateUI();
  }
  function refreshHUD() {
    if(state.light&&!hasStarted){
      hasStarted=true;route=[];keys.clear();$('haste').disabled=false;
      $('dark-message').hidden=true;document.body.dataset.started='true';
      if(document.activeElement===$('start-light'))scene.focus({preventScroll:true});
    }
    $('place-label').textContent = player.x < 11 ? 'THE WESTERN COLLECTION' : player.x > 17 ? 'THE EASTERN COLLECTION' : currentRoom ? sections[currentRoom].name.toUpperCase() : 'THE OUTER ARCHIVE';
    $('traveller-location').textContent = sections[currentRoom].name;
    $('depth-label').textContent = 'FLOOR I · VANDURA';
    $('coordinates').textContent = player.x + ' · ' + player.y;
    $('shelf-left').hidden = $('shelf-right').hidden = true;
    $('back').disabled = $('forward').disabled = false;
    $('interact').querySelector('span').textContent = describe(nearestObject());
    $('scene-note').textContent = performance.now() < noticeUntil ? notice : state.light ? 'Tap the floor to walk · E to read nearby books' : 'The archive is dark. Cast Utevo lux to find your way.';
    if (lastLight !== state.light) {
      if (state.light){spellSpokenText='Utevo lux!';spellSpokenUntil=performance.now()+2200;}
      lastLight = state.light;
    }
    if (lastRole !== state.role) {
      lastRole = state.role;
      route = [];
      pendingInspection = null;
      if(customPreview&&!walkable(player.x,player.y)){
        player.x=mapData.spawn.x;player.y=mapData.spawn.y;settlePlayer();
      }
      // A rank change cannot leave a visitor trapped inside a newly sealed room.
      if (!customPreview && (player.x < 11 || player.x > 17)) {
        const wing = player.x < 11 ? 'left' : 'right';
        if (!canEnter(requiredRank(currentRoom, wing))) {
          player.x = 14;
          player.y = roomCentres[currentRoom];
          settlePlayer();
          say('Your preview rank changed. You are back in the central aisle.');
          refreshHUD();
          return;
        }
      }
    }
  }
  document.addEventListener('archive:update', refreshHUD);
  document.addEventListener('archive:walk', e => { route = []; move(0, e.detail > 0 ? -1 : 1); });
  $('move-west').addEventListener('click', () => { route = []; move(-1, 0); });
  $('move-east').addEventListener('click', () => { route = []; move(1, 0); });
  $('interact').addEventListener('click', () => inspect());
  $('start-light').addEventListener('click',()=>{if(!state.light)castLight()});
  function castHaste(){
    if(!hasStarted)return;
    haste=!haste;
    $('haste').setAttribute('aria-pressed',String(haste));
    $('haste-status').textContent=haste?'HASTE IS ACTIVE':'WALK FASTER';
    if(haste){spellSpokenText='Utani hur!';spellSpokenUntil=performance.now()+2200;}
    say(haste?'Utani hur! You move faster.':'Haste wears off.');
  }
  $('haste').addEventListener('click',castHaste);
  const movement = { w:[0,-1], ArrowUp:[0,-1], s:[0,1], ArrowDown:[0,1], a:[-1,0], ArrowLeft:[-1,0], d:[1,0], ArrowRight:[1,0] };
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.matches('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (movement[key]) {
      e.preventDefault();
      keys.add(key);
      if(!e.repeat){const [dx,dy]=movement[key];move(dx,dy);lastStep=performance.now();}
      route = [];
      pendingInspection = null;
    }
    if (key === 'e' && !e.repeat) { e.preventDefault(); inspect(); }
    if (key === 'l' && !e.repeat) { e.preventDefault(); castLight(); }
    if (key === 'h' && !e.repeat) { e.preventDefault(); castHaste(); }
  });
  document.addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  window.addEventListener('blur', () => keys.clear());
  document.querySelectorAll('dialog').forEach(dialog => {
    new MutationObserver(() => { if (dialog.open) { keys.clear(); route = []; pendingInspection = null; } }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  });

  // A breadth-first path on walkable tiles makes click/tap movement predictable.
  function findPath(targets) {
    const wanted = new Set(targets.map(p => p.x + ',' + p.y));
    const start = player.x + ',' + player.y;
    const queue = [{ x: player.x, y: player.y }];
    const parent = new Map([[start, null]]);
    let reached = null;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i];
      const key = at.x + ',' + at.y;
      if (wanted.has(key)) { reached = key; break; }
      for (const [dx, dy] of [[0,-1],[-1,0],[1,0],[0,1]]) {
        const x = at.x + dx, y = at.y + dy, next = x + ',' + y;
        if (!parent.has(next) && walkable(x, y)) { parent.set(next, key); queue.push({ x, y }); }
      }
    }
    if (reached === null) return null;
    const path = [];
    while (reached !== start) {
      const [x, y] = reached.split(',').map(Number);
      path.unshift({ x, y });
      reached = parent.get(reached);
    }
    return path;
  }
  function worldAtPointer(e) {
    const bounds = scene.getBoundingClientRect();
    return {
      x: Math.floor((e.clientX - bounds.left) / bounds.width * scene.width / TILE + camera.x),
      y: Math.floor((e.clientY - bounds.top) / bounds.height * scene.height / TILE + camera.y)
    };
  }
  function boardAtPointer(e) {
    if(!art)return null;
    const bounds=scene.getBoundingClientRect();
    const wx=(e.clientX-bounds.left)/bounds.width*scene.width+camera.x*TILE;
    const wy=(e.clientY-bounds.top)/bounds.height*scene.height+camera.y*TILE;
    const image=art.item('roomBoard'),context=image.getContext('2d');
    for(let y=HEIGHT-1;y>=0;y--)for(let x=0;x<WIDTH;x++){
      const t=tile(x,y);if(!t?.board)continue;
      const px=Math.floor(wx-x*TILE),py=Math.floor(wy-(y*TILE-(image.height-TILE)));
      if(px>=0&&py>=0&&px<image.width&&py<image.height&&context.getImageData(px,py,1,1).data[3])return{x,y};
    }
    return null;
  }
  scene.addEventListener('pointermove', e => { highlighted = worldAtPointer(e); });
  scene.addEventListener('pointerleave', () => { highlighted = null; });
  scene.addEventListener('click', e => {
    if(!hasStarted)return;
    scene.focus({ preventScroll: true });
    const point = boardAtPointer(e)||worldAtPointer(e), t = tile(point.x, point.y);
    const object = interactive(t)&&!(t?.kind==='statuePart'&&walkable(point.x,point.y)) ? { ...point, t } : null;
    const targets = object ? [[0,-1],[-1,0],[1,0],[0,1]].map(([dx,dy])=>({x:point.x+dx,y:point.y+dy})).filter(p=>walkable(p.x,p.y)) : walkable(point.x,point.y) ? [point] : [];
    if (!targets.length) return;
    const path = findPath(targets);
    if (path === null) { say('There is no open path. A gate may be locked.'); return; }
    route = path;
    pendingInspection = object;
    if (!route.length && object) inspect(object);
  });

  function box(c, x, y, width, height, colour) {
    c.fillStyle = colour;
    c.fillRect(Math.round(x), Math.round(y), width, height);
  }
  // The traveller uses the supplied animation PNGs; the archivist keeps native art.
  function drawCharacter(c, x, y, facing, archivist = false) {
    if (!art) return;
    const phase=!archivist&&player.moving&&!reduceMotion?art.animationFrame('traveller',facing,(performance.now()-walkStarted)*STEP_MS/stepDuration()):0;
    const sprite = art.outfit(archivist ? 'archivist' : 'traveller', facing, phase);
    c.drawImage(sprite, Math.round(x), Math.round(y));
  }
  function drawPortrait() {
    const c=$('portrait').getContext('2d');c.clearRect(0,0,48,56);c.imageSmoothingEnabled=false;
    c.save();c.translate(0,4);c.scale(1.5,1.5);drawCharacter(c,0,0,'south');c.restore();
  }
  let viewportSignature='';
  function resize(force=false) {
    const stage=scene.parentElement,experience=$('experience'),main=experience.closest('main');
    const signature=[window.innerWidth,window.innerHeight,main.clientWidth].join(':');
    // Walking changes labels, not the viewport. Ignore content/scroll-induced
    // observer callbacks, including visual-viewport changes in browser sidebars.
    if(force!==true&&signature===viewportSignature)return;
    viewportSignature=signature;
    experience.style.maxWidth='';
    const controls=document.querySelector('.control-bar');
    const top=stage.getBoundingClientRect().top+window.scrollY;
    const small=window.innerWidth<=740;
    const controlsHeight=controls.getBoundingClientRect().height;
    const heightCSS=Math.round(Math.max(128,window.innerHeight-top-controlsHeight-16));
    if(!small){
      const sidebar=document.querySelector('.archive-panel').getBoundingClientRect().width;
      const available=experience.getBoundingClientRect().width;
      experience.style.maxWidth=Math.min(available,Math.round(heightCSS*1.8+sidebar+2))+'px';
    }
    stage.style.height=heightCSS+'px';
    experience.style.setProperty('--library-panel-height',(heightCSS+controlsHeight)+'px');
    const bounds=stage.getBoundingClientRect(),scale=small?1:1.5;
    const width=Math.max(1,Math.round(bounds.width/scale));
    const height=Math.max(1,Math.round(bounds.height/scale));
    if(scene.width!==width||scene.height!==height){scene.width=width;scene.height=height;}
    g.imageSmoothingEnabled=false;
  }
  function screenPosition(x,y) {
    return {x:Math.round((x-camera.x)*TILE),y:Math.round((y-camera.y)*TILE)};
  }
  let worldRenderer;
  const groundSpriteAt=(x,y,t)=>ArchiveMap.groundAt(map,x,y,t);
  const wallSpriteAt=(x,y)=>ArchiveMap.wallSprite(map,x,y);
  const drawGround=(x,y,t)=>worldRenderer.drawGround(x,y,t);
  const drawObject=(x,y,t,time)=>worldRenderer.drawObject(x,y,t,time);
  function drawMiniMap() {
    const c=mapContext,scale=Math.min(145/WIDTH,180/HEIGHT);
    c.clearRect(0,0,145,180);c.fillStyle='#10180f';c.fillRect(0,0,145,180);
    for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
      const t=tile(x,y);if(!t)continue;
      c.fillStyle=t.kind==='wall'?'#343f2e':t.kind==='shelf'?'#627049':t.kind==='gate'?(gateOpen(t)?'#91a66e':'#b5894e'):'#4b573d';
      c.fillRect(x*scale,y*scale,Math.max(1,scale-1),Math.max(1,scale-1));
    }
    c.fillStyle='#e9d593';c.fillRect(player.x*scale-1,player.y*scale-1,scale+1,scale+1);
    c.fillStyle='#faf1cb';c.fillRect(player.x*scale,player.y*scale,Math.max(1,scale-2),Math.max(1,scale-2));
  }
  function drawWorldSpeech(now) {
    if(!worldSpeech||now>=worldSpeech.until)return;
    const {x,y,text}=worldSpeech,p=screenPosition(x+.5,y);
    const maxWidth=Math.min(250,scene.width-24),lines=[];
    let line='';
    for(const word of text.split(' ')){
      const next=line?line+' '+word:word;
      if(line&&g.measureText(next).width>maxWidth){lines.push(line);line=word;}
      else line=next;
    }
    if(line)lines.push(line);
    const width=Math.max(...lines.map(line=>g.measureText(line).width))+12;
    const height=lines.length*12+6;
    const left=Math.max(4,Math.min(scene.width-width-4,p.x-width/2));
    const top=Math.max(40,p.y-36-height);
    g.fillStyle='#000b';g.fillRect(left,top,width,height);
    g.fillStyle='#e5d17d';
    lines.forEach((line,i)=>g.fillText(line,left+width/2,top+12+i*12));
  }
  function drawLighting(time){
    if(lightMask.width!==scene.width||lightMask.height!==scene.height){lightMask.width=scene.width;lightMask.height=scene.height;}
    shade.globalCompositeOperation='source-over';shade.clearRect(0,0,scene.width,scene.height);
    shade.fillStyle='#030a07ef';shade.fillRect(0,0,scene.width,scene.height);
    function illuminate(x,y,radius,strength){
      const gradient=shade.createRadialGradient(x,y,0,x,y,radius);
      gradient.addColorStop(0,'rgba(0,0,0,'+strength+')');
      gradient.addColorStop(.3,'rgba(0,0,0,'+(strength*.85)+')');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      shade.globalCompositeOperation='destination-out';shade.fillStyle=gradient;
      shade.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    const traveller=screenPosition(player.drawX+.5,player.drawY+.4);
    illuminate(traveller.x,traveller.y,state.light?265:45,state.light ? .98 : .18);
    const visible=[];
    for(const [index,light]of lightSources.entries()){
      const p=screenPosition(light.x,light.y),r=light.radius;
      if(p.x+r<0||p.y+r<0||p.x-r>scene.width||p.y-r>scene.height)continue;
      const flicker=reduceMotion?1:1+Math.sin(time/170+index*2.3)*.025;
      illuminate(p.x,p.y,r,.92*flicker);visible.push({p,r});
    }
    g.drawImage(lightMask,0,0);
    g.save();g.globalCompositeOperation='screen';
    for(const {p,r}of visible){
      const glow=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r*.8);
      glow.addColorStop(0,'#ffaf481f');glow.addColorStop(.4,'#e49b3610');glow.addColorStop(1,'#b9661700');
      g.fillStyle=glow;g.fillRect(p.x-r,p.y-r,r*2,r*2);
    }
    g.restore();
  }
  function draw(time) {
    const viewX=scene.width/TILE,viewY=scene.height/TILE;
    camera.x=viewX>=WIDTH?(WIDTH-viewX)/2:Math.max(0,Math.min(WIDTH-viewX,player.drawX+.5-viewX/2));
    camera.y=viewY>=HEIGHT?(HEIGHT-viewY)/2:Math.max(0,Math.min(HEIGHT-viewY,player.drawY+.5-viewY/2));
    g.fillStyle='#10160f';g.fillRect(0,0,scene.width,scene.height);
    const left=Math.floor(camera.x)-1,right=Math.ceil(camera.x+viewX)+1;
    const top=Math.floor(camera.y)-1,bottom=Math.ceil(camera.y+viewY)+2;
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const t=tile(x,y);
      if(t)drawGround(x,y,t);
      else{const p=screenPosition(x,y);g.drawImage(art.item('void',0,x,y),p.x,p.y)}
    }
    const now=performance.now();
    if(highlighted&&walkable(highlighted.x,highlighted.y)){
      const p=screenPosition(highlighted.x,highlighted.y);g.strokeStyle='#cdbb7f77';g.lineWidth=1;g.strokeRect(p.x+3,p.y+3,26,26);
    }
    for(const point of route){const p=screenPosition(point.x,point.y);box(g,p.x+14,p.y+14,3,3,'#d4bf7766')}
    const objects=[];
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){const t=tile(x,y);if(t&&t.kind!=='floor')objects.push({x,y,t})}
    // Raise the traveller onto the seat, without changing collision or depth order.
    const seatLift=tile(Math.round(player.drawX),Math.round(player.drawY))?.kind==='chair'?6:0;
    objects.push({x:player.drawX,y:player.drawY,t:{kind:'player'}});
    worldRenderer.drawObjects(objects,time,o=>{
      const p=screenPosition(o.x,o.y);drawCharacter(g,p.x,p.y-7-seatLift,player.facing);
    });
    drawLighting(time);
    const near=nearestObject();
    if(near&&state.light){const p=screenPosition(near.x,near.y);g.strokeStyle='#d7c57d';g.lineWidth=1;g.strokeRect(p.x+2,p.y+6,28,23)}
    // Nameplates and speech sit above the light mask, as in a classic RPG.
    g.font='bold 8px monospace';g.textAlign='center';
    const pp=screenPosition(player.drawX+.5,player.drawY);
    pp.y-=seatLift;
    g.fillStyle='#000b';g.fillRect(pp.x-27,pp.y-27,54,12);g.fillStyle='#c2d18d';g.fillText('Traveller',pp.x,pp.y-18);
    g.fillStyle='#192b18';g.fillRect(pp.x-14,pp.y-15,28,3);g.fillStyle='#83ad5d';g.fillRect(pp.x-13,pp.y-15,26,2);
    for(const o of objects)if(o.t.kind==='archivist'){
      const p=screenPosition(o.x+.5,o.y);
      g.fillStyle='#000b';g.fillRect(p.x-27,p.y-27,54,12);
      g.fillStyle='#c2d18d';g.fillText('Archivist',p.x,p.y-18);
    }
    if(now<spellSpokenUntil){g.fillStyle='#000b';g.fillRect(pp.x-39,pp.y-45,78,13);g.fillStyle='#e5d17d';g.fillText(spellSpokenText,pp.x,pp.y-36)}
    if(near&&state.light){
      const p=screenPosition(near.x+.5,near.y);g.fillStyle='#111a10e6';g.fillRect(p.x-9,p.y-15,18,12);g.fillStyle='#e0ca83';g.fillText('E',p.x,p.y-6);
    }
    drawWorldSpeech(now);
    g.textAlign='left';
    drawMiniMap();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if(document.hidden){previousFrame=now;keys.clear();return}
    if(now-previousFrame<33)return;
    const delta=Math.min(50,now-previousFrame||33);previousFrame=now;
    if(document.querySelector('dialog[open]'))return;
    if(now-lastStep>Math.max(movementDuration,stepDuration())){
      const key=[...keys].find(k=>movement[k]);
      if(key){const [dx,dy]=movement[key];move(dx,dy,now);lastStep=now}
      else if(route.length){
        const next=route.shift();
        if(!move(next.x-player.x,next.y-player.y,now)){route=[];pendingInspection=null}
      }
    }
    // Collision and paths use tile coordinates; only the displayed position
    // glides. Keep the supplied two-frame gait running across consecutive steps.
    const elapsed=Math.max(0,Math.min(1,(now-lastMoveAt)/movementDuration));
    // Four visible 8 px advances per tile keep the movement deliberately stepped.
    const progress=reduceMotion?1:Math.floor(elapsed*4)/4;
    player.drawX=stepFrom.x+(player.x-stepFrom.x)*progress;
    player.drawY=stepFrom.y+(player.y-stepFrom.y)*progress;
    if(now-lastMoveAt>movementDuration+90)player.moving=false;
    if(!route.length&&pendingInspection&&progress===1){const object=pendingInspection;pendingInspection=null;inspect(object);}
    $('scene-note').textContent=now<noticeUntil?notice:state.light?'Tap the floor to walk · E to read nearby books':'The archive is dark. Cast Utevo lux to find your way.';
    $('interact').querySelector('span').textContent=describe(nearestObject());
    draw(now);
  }
  resize();syncLocation();
  new ResizeObserver(()=>resize()).observe(document.querySelector('main'));
  window.addEventListener('resize',()=>resize());
  scene.setAttribute('aria-busy', 'true');
  window.tibiaArtReady.then(async loaded => {
    art = loaded;
    worldRenderer=ArchiveMap.createRenderer(art,g,map,screenPosition,gateOpen,reduceMotion);
    // Font-face loading also resolves in background preview tabs, whereas
    // waiting for the complete layout can keep those tabs uninitialised.
    await Promise.all([document.fonts.load('18px Garamond'),document.fonts.load('24px Cinzel')]).catch(()=>{});
    resize(true);
    drawPortrait();
    document.body.dataset.artReady = 'true';
    $('start-light').disabled=false;$('start-status').textContent='Click or tap to begin · or press L';
    if(document.activeElement===document.body)$('start-light').focus({preventScroll:true});
    scene.setAttribute('aria-busy', 'false');
    requestAnimationFrame(frame);
  }).catch(error => {
    say('The Tibia graphics could not be loaded. Please reload the page.', Infinity);
    $('dark-message').querySelector('h2').textContent = 'The archive graphics could not be loaded.';
    $('dark-message').querySelector('p').textContent = 'Please reload the page to try again.';
    scene.setAttribute('aria-busy', 'false');
    console.error(error);
  });
  // Read-only state for diagnostics and interaction tests; the map remains local.
  window.libraryWorld=Object.freeze({
    get position(){return {x:player.x,y:player.y}},
    get camera(){return {...camera}},
    get moving(){return player.moving||route.length>0},
    inspectCell(x,y){const t=tile(x,y);return t?{...t,walkable:Boolean(walkable(x,y)),wallSprite:t.kind==='wall'?wallSpriteAt(x,y):null,floorSprite:groundSpriteAt(x,y,t)}:null}
  });
})();
