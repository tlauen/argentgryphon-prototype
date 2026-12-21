'use strict';
/* Prototype 02: a tile-based, oblique-overhead library using the user-supplied Tibia sprites.
   app.js supplies the public catalogue, sanitised reader and demo rank model.
   No game client, server protocol or proprietary game code is emulated. */
(() => {
  const scene = $('scene');
  const g = scene.getContext('2d', { alpha: false });
  const mapCanvas = $('minimap');
  const mapContext = mapCanvas.getContext('2d');
  const TILE = 32;
  const WIDTH = 29;
  const HEIGHT = 36;
  const roomCentres = [28, 22, 16, 10, 4];
  const map = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));
  const player = { x: 14, y: 33, drawX: 14, drawY: 33, facing: 'north', moving: false };
  const camera = { x: 0, y: 0 };
  const keys = new Set();
  let art = null;
  let route = [];
  let pendingInspection = null;
  let lastStep = 0;
  let previousFrame = 0;
  let spellSpokenUntil = 0;
  let archivistSpeech = null;
  let stepStarted = -Infinity;
  let stepFrom = {x:player.x,y:player.y};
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
  function setTile(x, y, kind, extra = {}) {
    if (x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT) map[y][x] = { kind, ...extra };
  }
  function requiredRank(section, wing) {
    if (section === 0) return null;
    if (section === 1) return 'companion';
    if (wing === 'left') return ['','', 'illuminated', 'lorekeeper', 'oathsworn'][section];
    return ['', '', 'chevalier', 'silverheart', 'warden'][section];
  }
  function buildMap() {
    // Central aisle and five paired rooms. Metadata stays on the floor and walls
    // so their catalogue, trim and decorations follow the same room definition.
    for(let y=0;y<HEIGHT;y++)for(let x=10;x<=18;x++){
      setTile(x,y,x===10||x===18||y===0||y===HEIGHT-1?'wall':'floor');
    }
    roomCentres.forEach((cy,section)=>{
      for(const wing of ['left','right']){
        const start=wing==='left'?1:18,end=wing==='left'?10:27;
        for(let y=cy-3;y<=cy+3;y++)for(let x=start;x<=end;x++){
          const wall=x===start||x===end||y===cy-3||y===cy+3;
          setTile(x,y,wall?'wall':'floor',{section,wing});
        }
        const gateX=wing==='left'?10:18;
        setTile(gateX,cy,'gate',{section,wing,rank:requiredRank(section,wing)});
        // Two continuous south-facing bookcase rows, with native left/middle/right ends.
        for(const y of [cy-2,cy+2])for(let x=start+2;x<end-1;x++){
          setTile(x,y,'shelf',{section,wing});
        }
        setTile(start+4,cy,'desk',{section,wing});
        setTile(start+4,cy+1,'chair',{section,wing});
        setTile(wing==='left'?start+1:end-1,cy+1,'plant',{section,wing});
        // Both wall sprites are two tiles tall and anchored at the bottom.
        // Keep their entire visible faces north/south of the doorway.
        tile(gateX,cy-1).board={section,wing,rank:requiredRank(section,wing)};
        tile(gateX,cy+2).lampArt='wallLampEast';
      }
    });
    for(const y of [25,19,13,7])for(const x of [11,17])setTile(x,y,'standingLight');
    setTile(14,30,'lectern',{section:0,wing:'left'});
    setTile(16,32,'archivist');
    for(const x of [10,18])tile(x,33).shield=true;
    setTile(12,33,'plant');setTile(16,33,'plant');
    for(const [x,y]of [[13,1],[14,1],[13,2]])setTile(x,y,'statuePart');
    setTile(14,2,'statue');
    // Four wall ornaments in total, spaced along the hall rather than at every door.
    for(const [x,y,name]of [[10,25,'wallHangingEast'],[19,19,'banner'],[10,13,'wallHangingSouth'],[19,7,'banner']]){
      tile(x,y).wallArt=name;
    }
  }
  function gateOpen(t) {
    return t?.kind === 'gate' && canEnter(t.rank);
  }
  function walkable(x, y) {
    const t = tile(x, y);
    return t && (t.kind === 'floor' || t.kind === 'chair' || gateOpen(t));
  }
  function interactive(t) {
    return t && (Boolean(t.board)||['shelf','desk','lectern','gate','archivist'].includes(t.kind));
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
    if (!object || Math.hypot(object.x - player.x, object.y - player.y) > 1.5) {
      say('Come a little closer to a shelf or reading desk.');
      return;
    }
    route = [];
    pendingInspection = null;
    if(object.t.board){openRoomCatalogue(object.t.board);return;}
    if (object.t.kind === 'archivist') {
      const text='The outer shelves are yours to read. Rank opens the deeper rooms.';
      archivistSpeech={x:object.x,y:object.y,text,until:performance.now()+6500};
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
    player.facing = dx < 0 ? 'west' : dx > 0 ? 'east' : dy < 0 ? 'north' : 'south';
    const x = player.x + dx;
    const y = player.y + dy;
    if (!walkable(x, y)) {
      const t = tile(x, y);
      if (t?.kind === 'gate') say('Locked · ' + rankName(t.rank) + ' access required.');
      return false;
    }
    stepFrom={x:player.drawX,y:player.drawY};
    stepStarted=now;
    player.x = x;
    player.y = y;
    player.moving = true;
    lastStep = now;
    syncLocation();
    return true;
  }
  function syncLocation() {
    currentRoom = roomCentres.reduce((best, y, i) => Math.abs(y - player.y) < Math.abs(roomCentres[best] - player.y) ? i : best, 0);
    state.target = sections[currentRoom].z;
    updateUI();
  }
  function refreshHUD() {
    $('place-label').textContent = player.x < 11 ? 'THE WESTERN COLLECTION' : player.x > 17 ? 'THE EASTERN COLLECTION' : currentRoom ? sections[currentRoom].name.toUpperCase() : 'THE OUTER ARCHIVE';
    $('traveller-location').textContent = sections[currentRoom].name;
    $('depth-label').textContent = 'FLOOR I · VANDURA';
    $('coordinates').textContent = player.x + ' · ' + player.y;
    $('shelf-left').hidden = $('shelf-right').hidden = true;
    $('back').disabled = $('forward').disabled = false;
    $('interact').querySelector('span').textContent = describe(nearestObject());
    $('scene-note').textContent = performance.now() < noticeUntil ? notice : state.light ? 'Tap the floor to walk · E to read nearby books' : 'The archive is dark. Cast Utevo lux to find your way.';
    if (lastLight !== state.light) {
      if (state.light) spellSpokenUntil = performance.now() + 2200;
      lastLight = state.light;
    }
    if (lastRole !== state.role) {
      lastRole = state.role;
      route = [];
      pendingInspection = null;
      // A rank change cannot leave a visitor trapped inside a newly sealed room.
      if (player.x < 11 || player.x > 17) {
        const wing = player.x < 11 ? 'left' : 'right';
        if (!canEnter(requiredRank(currentRoom, wing))) {
          player.x = 14;
          player.y = roomCentres[currentRoom];
          player.drawX = player.x;
          player.drawY = player.y;
          stepFrom={x:player.x,y:player.y};stepStarted=-Infinity;player.moving=false;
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
    scene.focus({ preventScroll: true });
    const point = boardAtPointer(e)||worldAtPointer(e), t = tile(point.x, point.y);
    const object = interactive(t) ? { ...point, t } : null;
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
  // Original body frames and dye masks are composed in tibia-art.js.
  function drawCharacter(c, x, y, facing, archivist = false) {
    if (!art) return;
    const phase = !archivist&&player.moving&&!reduceMotion ? 1+Math.floor((performance.now()-stepStarted)/75)%2 : 0;
    const sprite = art.outfit(archivist ? 'archivist' : 'traveller', facing, phase);
    c.drawImage(sprite, Math.round(x), Math.round(y));
  }
  function drawPortrait() {
    const c=$('portrait').getContext('2d');c.clearRect(0,0,48,56);c.imageSmoothingEnabled=false;
    c.save();c.translate(0,4);c.scale(1.5,1.5);drawCharacter(c,0,0,'south');c.restore();
  }
  function resize() {
    const small=scene.getBoundingClientRect().width<580;
    const bounds=scene.parentElement.getBoundingClientRect();
    const width=small?384:640;
    const height=Math.max(320,Math.round(width*bounds.height/bounds.width));
    if(scene.width!==width||scene.height!==height){scene.width=width;scene.height=height;}
    g.imageSmoothingEnabled=false;
  }
  function screenPosition(x,y) {
    return {x:Math.round((x-camera.x)*TILE),y:Math.round((y-camera.y)*TILE)};
  }
  function roomFloorAt(x,y,t) {
    if(!t.wing)return null;
    const start=t.wing==='left'?1:18,end=t.wing==='left'?10:27,cy=roomCentres[t.section];
    if(x<=start||x>=end||y<=cy-3||y>=cy+3)return null;
    const west=x===start+1,east=x===end-1,north=y===cy-2,south=y===cy+2;
    const edge=north?(west?'NW':east?'NE':'North'):south?(west?'SW':east?'SE':'South'):west?'West':east?'East':'Centre';
    return 'roomFloor'+edge;
  }
  function groundSpriteAt(x,y,t) {
    // Native walls extend north and west of their anchor. Their exposed base
    // belongs to the room on the inside; the outer south/east bases are outdoors.
    if(y===0||y===HEIGHT-1||(t.wing&&(x===27||(y===31&&(x<10||x>18)))))return 'void';
    const roomFloor=roomFloorAt(x,y,t);
    if(roomFloor)return roomFloor;
    if(t.wing&&t.kind==='wall'&&x!==10&&x!==18)return 'roomFloorCentre';
    return (x+y)%2===0?'floorLight':'floorDark';
  }
  function drawGround(x,y,t) {
    const p=screenPosition(x,y),ground=groundSpriteAt(x,y,t);
    g.drawImage(art.item(ground,0,x,y),p.x,p.y);
    if(x>=13&&x<=15&&y>=1&&y<=34){
      const edge=x===13?'Left':x===15?'Right':'';
      const name=y===1?'carpetTop'+edge:y===34?'carpetBottom'+edge:x===14?'carpetCentre':'carpet'+edge;
      g.drawImage(art.item(name),p.x,p.y);
    }
  }
  function wallSpriteAt(x,y) {
    const joined=(x,y)=>['wall','gate'].includes(tile(x,y)?.kind);
    const north=joined(x,y-1),south=joined(x,y+1),east=joined(x+1,y),west=joined(x-1,y);
    // A south-west terminus has no western arm. A T-join opening east keeps its
    // vertical face; the next horizontal tile supplies the eastward connection.
    if(north&&east&&!west&&!south)return 'wallVertical';
    if(north&&south&&east&&!west)return 'wallVertical';
    return (north||south)&&(east||west)?'wallCorner':north||south?'wallVertical':'wallHorizontal';
  }
  function drawNative(name, p, frame = 0) {
    const sprite = art.item(name, frame);
    // The bottom-right 32 px cell is the object's map anchor in the original art.
    g.drawImage(sprite, p.x - (sprite.width - TILE), p.y - (sprite.height - TILE));
  }
  function drawObject(x, y, t, time) {
    const p = screenPosition(x, y);
    if(t.kind==='wall'){
      drawNative(wallSpriteAt(x,y),p);
      if(t.wallArt)drawNative(t.wallArt,p);
      if(t.board)drawNative('roomBoard',p);
      if(t.lampArt)drawNative(t.lampArt,p,reduceMotion?0:Math.floor(time/240));
      if(t.shield){
        g.save();g.translate(p.x+5,p.y-25);g.transform(1,.75,0,1,0,0);
        g.drawImage(art.item('wallShield'),0,0,22,28);g.restore();
      }
    } else if(t.kind==='shelf'){
      const left=tile(x-1,y)?.kind==='shelf',right=tile(x+1,y)?.kind==='shelf';
      drawNative(!left?'shelfLeft':!right?'shelfRight':'shelfMiddle',p);
    } else if (t.kind === 'desk' || t.kind === 'lectern') {
      drawNative('table', p);
      g.drawImage(art.item(t.kind==='lectern'?'hallBook':'tableBook'),p.x-1,p.y-3,24,24);
      g.drawImage(art.item('candle',reduceMotion?0:Math.floor(time/300)),p.x+14,p.y-6,16,16);
    } else if (t.kind === 'chair') drawNative('chair', p);
    else if (t.kind === 'plant') {
      g.drawImage(art.item('pot'), p.x + 3, p.y + 8, 26, 26);
      g.drawImage(art.item('plant'), p.x, p.y - 8);
    } else if (t.kind === 'banner') drawNative('banner', p);
    else if (t.kind === 'statue') drawNative('statue', p);
    else if(t.kind==='standingLight')drawNative('standingLight',p);
    else if (t.kind === 'gate') drawNative(gateOpen(t) ? 'gateOpen' : 'gateClosed', p);
    else if (t.kind === 'archivist') drawCharacter(g, p.x, p.y - 6, 'south', true);
  }
  function drawMiniMap() {
    const c=mapContext;c.clearRect(0,0,145,180);c.fillStyle='#10180f';c.fillRect(0,0,145,180);
    for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
      const t=tile(x,y);if(!t)continue;
      c.fillStyle=t.kind==='wall'?'#343f2e':t.kind==='shelf'?'#627049':t.kind==='gate'?(gateOpen(t)?'#91a66e':'#b5894e'):'#4b573d';
      c.fillRect(x*5,y*5,4,4);
    }
    c.fillStyle='#e9d593';c.fillRect(player.x*5-1,player.y*5-1,6,6);
    c.fillStyle='#faf1cb';c.fillRect(player.x*5,player.y*5,3,3);
  }
  function drawArchivistSpeech(now) {
    if(!archivistSpeech||now>=archivistSpeech.until)return;
    const {x,y,text}=archivistSpeech,p=screenPosition(x+.5,y);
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
    const top=Math.max(4,p.y-36-height);
    g.fillStyle='#000b';g.fillRect(left,top,width,height);
    g.fillStyle='#e5d17d';
    lines.forEach((line,i)=>g.fillText(line,left+width/2,top+12+i*12));
  }
  function draw(time) {
    const viewX=scene.width/TILE,viewY=scene.height/TILE;
    camera.x=Math.max(0,Math.min(WIDTH-viewX,player.drawX+.5-viewX/2));
    camera.y=Math.max(0,Math.min(HEIGHT-viewY,player.drawY+.5-viewY/2));
    g.fillStyle='#10160f';g.fillRect(0,0,scene.width,scene.height);
    const left=Math.max(0,Math.floor(camera.x)-1),right=Math.min(WIDTH-1,Math.ceil(camera.x+viewX)+1);
    const top=Math.max(0,Math.floor(camera.y)-1),bottom=Math.min(HEIGHT-1,Math.ceil(camera.y+viewY)+2);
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
    objects.push({x:player.drawX,y:player.drawY,t:{kind:'player'}});
    objects.sort((a,b)=>a.y-b.y);
    for(const o of objects){
      if(o.t.kind==='player'){const p=screenPosition(o.x,o.y);drawCharacter(g,p.x,p.y-7,player.facing)}
      else drawObject(o.x,o.y,o.t,time);
    }
    const centre=screenPosition(player.drawX+.5,player.drawY+.4);
    // Light belongs to the traveller, so the illuminated area follows movement.
    const radius=(state.light?265:80)*(scene.width<500?.78:1);
    const darkness=g.createRadialGradient(centre.x,centre.y,16,centre.x,centre.y,radius);
    darkness.addColorStop(0,state.light?'#030c0300':'#02090322');darkness.addColorStop(.5,state.light?'#0a120314':'#02090388');darkness.addColorStop(1,state.light?'#030b07bb':'#020703ed');
    g.fillStyle=darkness;g.fillRect(0,0,scene.width,scene.height);
    // Candle glows add warmth without making unlit rooms fully visible.
    if(state.light){
      const glow=g.createRadialGradient(centre.x,centre.y,0,centre.x,centre.y,radius*.7);glow.addColorStop(0,'#efc16b10');glow.addColorStop(1,'#efc16b00');g.fillStyle=glow;g.fillRect(0,0,scene.width,scene.height);
    }
    const near=nearestObject();
    if(near&&state.light){const p=screenPosition(near.x,near.y);g.strokeStyle='#d7c57d';g.lineWidth=1;g.strokeRect(p.x+2,p.y+6,28,23)}
    // Nameplates and speech sit above the light mask, as in a classic RPG.
    g.font='bold 8px monospace';g.textAlign='center';
    const pp=screenPosition(player.drawX+.5,player.drawY);
    g.fillStyle='#000b';g.fillRect(pp.x-27,pp.y-27,54,12);g.fillStyle='#c2d18d';g.fillText('Traveller',pp.x,pp.y-18);
    g.fillStyle='#192b18';g.fillRect(pp.x-14,pp.y-15,28,3);g.fillStyle='#83ad5d';g.fillRect(pp.x-13,pp.y-15,26,2);
    if(now<spellSpokenUntil){g.fillStyle='#000b';g.fillRect(pp.x-39,pp.y-45,78,13);g.fillStyle='#e5d17d';g.fillText('Utevo lux!',pp.x,pp.y-36)}
    if(near&&state.light){
      const p=screenPosition(near.x+.5,near.y);g.fillStyle='#111a10e6';g.fillRect(p.x-9,p.y-15,18,12);g.fillStyle='#e0ca83';g.fillText('E',p.x,p.y-6);
    }
    drawArchivistSpeech(now);
    g.textAlign='left';
    drawMiniMap();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if(document.hidden){previousFrame=now;keys.clear();return}
    if(now-previousFrame<33)return;
    const delta=Math.min(50,now-previousFrame||33);previousFrame=now;
    if(document.querySelector('dialog[open]'))return;
    if(now-lastStep>155){
      const key=[...keys].find(k=>movement[k]);
      if(key){const [dx,dy]=movement[key];move(dx,dy,now);lastStep=now}
      else if(route.length){
        const next=route.shift();
        if(!move(next.x-player.x,next.y-player.y,now)){route=[];pendingInspection=null}
        if(!route.length&&pendingInspection){const object=pendingInspection;pendingInspection=null;inspect(object)}
      }
    }
    // Logical movement keeps whole-tile collision; rendering glides between tiles.
    const progress=reduceMotion?1:Math.min(1,(now-stepStarted)/140);
    player.drawX=stepFrom.x+(player.x-stepFrom.x)*progress;
    player.drawY=stepFrom.y+(player.y-stepFrom.y)*progress;
    if(progress===1)player.moving=false;
    $('scene-note').textContent=now<noticeUntil?notice:state.light?'Tap the floor to walk · E to read nearby books':'The archive is dark. Cast Utevo lux to find your way.';
    $('interact').querySelector('span').textContent=describe(nearestObject());
    draw(now);
  }
  buildMap();resize();syncLocation();
  new ResizeObserver(resize).observe(scene.parentElement);
  scene.setAttribute('aria-busy', 'true');
  window.tibiaArtReady.then(loaded => {
    art = loaded;
    drawPortrait();
    document.body.dataset.artReady = 'true';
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
