'use strict';
/* Prototype 02: a tile-based, oblique-overhead library with original pixel art.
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
  const sprites = new Map();
  let route = [];
  let pendingInspection = null;
  let lastStep = 0;
  let previousFrame = 0;
  let spellSpokenUntil = 0;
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
    // A central north/south aisle connects ten side chambers.
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 10; x <= 18; x++) {
        setTile(x, y, x === 10 || x === 18 || y === 0 || y === HEIGHT - 1 ? 'wall' : 'floor');
      }
    }
    roomCentres.forEach((cy, section) => {
      for (const wing of ['left', 'right']) {
        const start = wing === 'left' ? 1 : 18;
        const end = wing === 'left' ? 10 : 27;
        for (let y = cy - 3; y <= cy + 3; y++) {
          for (let x = start; x <= end; x++) {
            const wall = x === start || x === end || y === cy - 3 || y === cy + 3;
            setTile(x, y, wall ? 'wall' : 'floor', { section, wing });
          }
        }
        const gateX = wing === 'left' ? 10 : 18;
        setTile(gateX, cy, section ? 'gate' : 'floor', { section, wing, rank: requiredRank(section, wing) });
        for (const y of [cy - 2, cy + 2]) {
          for (let x = start + 2; x < end - 1; x++) setTile(x, y, 'shelf', { section, wing });
        }
        setTile(start + 1, cy - 1, 'shelf', { section, wing });
        setTile(start + 1, cy, 'shelf', { section, wing });
        setTile(start + 4, cy, 'desk', { section, wing });
        setTile(start + 5, cy + 1, 'chair', { section, wing });
        setTile(start + 1, cy + 1, 'plant', { section, wing });
      }
    });
    setTile(14, 30, 'lectern', { section: 0, wing: 'left' });
    setTile(16, 28, 'archivist');
    setTile(12, 33, 'plant');
    setTile(16, 33, 'plant');
    setTile(14, 1, 'banner');
  }
  function gateOpen(t) {
    return t?.kind === 'gate' && canEnter(t.rank);
  }
  function walkable(x, y) {
    const t = tile(x, y);
    return t && (t.kind === 'floor' || t.kind === 'chair' || gateOpen(t));
  }
  function interactive(t) {
    return t && ['shelf', 'desk', 'lectern', 'gate', 'archivist'].includes(t.kind);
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
    if (object.t.kind === 'archivist') return 'Speak to the archivist';
    if (object.t.kind === 'gate') return gateOpen(object.t) ? 'Inspect the open gate' : rankName(object.t.rank) + ' gate · locked';
    if (object.t.kind === 'lectern') return 'Read the book on the lectern';
    return object.t.section === 0 ? 'Browse the nearby books' : 'Inspect the sealed volumes';
  }
  function inspect(object = nearestObject()) {
    if (!object || Math.hypot(object.x - player.x, object.y - player.y) > 1.5) {
      say('Come a little closer to a shelf or reading desk.');
      return;
    }
    route = [];
    pendingInspection = null;
    if (object.t.kind === 'archivist') {
      say('Archivist: “The outer shelves are yours to read. Rank opens the deeper rooms.”', 6500);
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
      openBook(state.books.find(b => b.slug === 'legends-of-the-argent-gryphon'));
      return;
    }
    openCollection(object.t.section, object.t.section === 0 ? object.t.wing : null);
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
  scene.addEventListener('pointermove', e => { highlighted = worldAtPointer(e); });
  scene.addEventListener('pointerleave', () => { highlighted = null; });
  scene.addEventListener('click', e => {
    scene.focus({ preventScroll: true });
    const point = worldAtPointer(e), t = tile(point.x, point.y);
    const object = interactive(t) ? { ...point, t } : null;
    const targets = object ? [[0,-1],[-1,0],[1,0],[0,1]].map(([dx,dy])=>({x:point.x+dx,y:point.y+dy})).filter(p=>walkable(p.x,p.y)) : walkable(point.x,point.y) ? [point] : [];
    if (!targets.length) return;
    const path = findPath(targets);
    if (path === null) { say('There is no open path. A gate may be locked.'); return; }
    route = path;
    pendingInspection = object;
    if (!route.length && object) inspect(object);
  });

  function hash(x, y, salt = 0) {
    return ((Math.imul(x + 83, 374761393) ^ Math.imul(y + 19, 668265263) ^ salt * 7919) >>> 0) / 4294967296;
  }
  function box(c, x, y, width, height, colour) {
    c.fillStyle = colour;
    c.fillRect(Math.round(x), Math.round(y), width, height);
  }
  function makeSprite(key, width, height, painter) {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    painter(c.getContext('2d'));
    sprites.set(key, c);
  }
  function buildSprites() {
    for (let variant = 0; variant < 6; variant++) {
      makeSprite('floor'+variant,32,32,c=>{
        box(c,0,0,32,32,'#353c32');
        for(let row=0;row<2;row++)for(let col=0;col<2;col++){
          const n=Math.floor(hash(col+variant*8,row+2)*12),x=col*16,y=row*16;
          box(c,x+1,y+1,15,15,`rgb(${74+n},${80+n},${63+n})`);
          box(c,x+2,y+1,13,1,'#85887266');box(c,x+15,y+2,1,13,'#272e2366');
          for(let i=0;i<7;i++)box(c,x+2+Math.floor(hash(i,variant)*12),y+2+Math.floor(hash(variant,i)*12),2,1,i%2?'#b5ae7b22':'#1c281e33');
        }
      });
    }
    for (let variant=0;variant<3;variant++) {
      makeSprite('wall'+variant,32,52,c=>{
        box(c,0,11,32,39,'#22291e');
        for(let row=0;row<3;row++)for(let col=-1;col<3;col++){
          const x=col*17+(row%2)*8,y=15+row*11;
          box(c,x+1,y,16,10,variant===1?'#62654c':'#575e49');box(c,x+2,y,14,1,'#93937a66');box(c,x+15,y+1,1,8,'#26302188');
        }
        box(c,0,8,32,7,'#73755a');box(c,0,7,32,2,'#96957a');box(c,0,14,32,2,'#333e2c');
        box(c,0,47,32,4,'#111b1380');
      });
      makeSprite('shelf'+variant,32,48,c=>{
        box(c,1,7,30,39,'#191d12');box(c,0,5,32,4,'#967343');box(c,1,4,30,2,'#c5a16a');
        box(c,0,9,3,36,'#63482c');box(c,29,9,3,36,'#4d3b25');
        const palette=['#886344','#5f7254','#465b6e','#925448','#8e824f','#66536e','#c1a375'];
        for(let row=0;row<2;row++){
          let x=4;const base=25+row*17;
          for(let n=0;x<28;n++){
            const w=2+Math.floor(hash(n+variant,row+4)*3),h=10+Math.floor(hash(row+variant,n+2)*4);
            box(c,x,base-h,w,h,palette[(n+variant*2+row)%palette.length]);box(c,x,base-h,1,h,'#efd1a233');
            box(c,x+1,base-h+2,Math.max(1,w-1),1,'#d8bd7c88');if(w>2)box(c,x+1,base-3,w-1,1,'#c8b47366');x+=w+1;
          }
          box(c,2,base,28,3,'#88613a');box(c,3,base,26,1,'#c8a36b');box(c,3,base+3,26,1,'#1b2315');
        }
      });
    }
    makeSprite('desk',48,40,c=>{
      box(c,4,15,40,20,'#281e15');box(c,6,29,4,10,'#44321e');box(c,37,29,4,10,'#44321e');
      box(c,2,10,44,20,'#8c6239');box(c,3,9,42,2,'#c29962');box(c,3,28,42,3,'#4c371f');
      for(let y=13;y<28;y+=5)box(c,4,y,40,1,'#6a492d');
      box(c,11,13,11,11,'#ded0a0');box(c,23,13,11,11,'#cbbc8c');box(c,22,13,1,12,'#6e5732');
      for(let y=15;y<22;y+=3){box(c,13,y,7,1,'#857751');box(c,25,y,7,1,'#857751')}
      box(c,35,13,5,3,'#bd9952');box(c,37,7,2,7,'#e0c787');box(c,37,4,2,4,'#f5c968');
    });
    makeSprite('plant',32,42,c=>{
      box(c,10,28,13,11,'#765439');box(c,9,27,15,4,'#a07e52');box(c,11,38,11,2,'#3c3824');
      const leaves=[[12,17,5,15],[6,13,8,6],[19,12,8,6],[13,5,7,12],[4,21,11,5],[18,22,10,5]];
      leaves.forEach(([x,y,w,h],i)=>{box(c,x,y,w,h,['#3a5331','#527044','#79905a'][i%3]);box(c,x,y,w,1,'#acb87844')});
    });
    makeSprite('chair',32,32,c=>{box(c,7,11,19,13,'#4f3823');box(c,6,8,20,5,'#916539');box(c,9,24,3,6,'#41321e');box(c,22,24,3,6,'#41321e');box(c,9,15,14,7,'#7b4a38')});
    makeSprite('gate',32,52,c=>{
      box(c,0,8,4,40,'#4b5341');box(c,28,8,4,40,'#4b5341');
      for(let x=6;x<29;x+=6){box(c,x,7,3,40,'#2a3528');box(c,x,7,1,40,'#9ca184')}
      for(const y of [15,36]){box(c,2,y,28,4,'#46513b');box(c,3,y,26,1,'#9da37f')}
      box(c,12,24,9,9,'#b09a52');box(c,15,27,3,5,'#323d27');box(c,14,20,5,4,'#b5ab70');box(c,15,21,3,3,'#303b27');
    });
    makeSprite('banner',32,57,c=>{
      box(c,1,5,30,4,'#9c8750');box(c,5,9,23,37,'#5a2825');box(c,6,10,2,33,'#a8904c');box(c,25,10,2,33,'#a8904c');
      box(c,8,46,17,5,'#5a2825');box(c,11,51,11,3,'#5a2825');box(c,14,19,6,18,'#c7b776');box(c,9,18,6,10,'#b7a261');box(c,20,17,5,10,'#b7a261');box(c,17,13,6,8,'#d9c98b');box(c,22,16,4,2,'#dfce8d');
    });
  }

  // The character is drawn at 32 px: green cloak, leather boots, a silver gorget
  // and a satchel. A two-frame gait changes legs/arms, not the camera perspective.
  function drawCharacter(c, x, y, facing, walking, time, archivist=false) {
    const step=walking&&!reduceMotion?(Math.floor(time/110)%2?1:-1):0;
    const back=facing==='north',side=facing==='west'?-1:facing==='east'?1:0;
    const coat=archivist?'#506c78':'#4d6c45',light=archivist?'#7a969a':'#789165';
    c.fillStyle='#0c150f66';c.beginPath();c.ellipse(x+16,y+29,10,4,0,0,Math.PI*2);c.fill();
    box(c,x+9,y+24+step,6,7,'#443325');box(c,x+18,y+24-step,6,7,'#443325');
    box(c,x+9,y+29+step,7,3,'#27271d');box(c,x+18,y+29-step,7,3,'#27271d');
    box(c,x+8,y+12,17,14,coat);box(c,x+7,y+15,19,9,coat);box(c,x+10,y+24,13,4,'#344c31');
    box(c,x+8,y+15,3,10,light);box(c,x+21,y+14,4,12,'#2b4532');
    if(back){box(c,x+11,y+13,10,13,'#58794f');box(c,x+16,y+15,2,11,'#749466')}
    else {box(c,x+12,y+13,9,5,'#9bada0');box(c,x+12,y+14,9,1,'#d1d2b1');box(c,x+12,y+20,10,3,'#5a4328');box(c,x+15,y+20,3,2,'#c2a65c')}
    box(c,x+5,y+16-step,4,8,coat);box(c,x+24,y+16+step,4,8,coat);
    box(c,x+5,y+23-step,4,3,'#b79565');box(c,x+24,y+23+step,4,3,'#b79565');
    box(c,x+24,y+19,5,7,'#8f683d');box(c,x+25,y+20,3,1,'#c39b5b');
    box(c,x+11,y+3,11,11,'#3a3023');box(c,x+10,y+2,12,5,'#59422a');box(c,x+12,y+1,8,2,'#725638');
    if(!back){box(c,x+12+side*2,y+7,8,7,'#c7a67a');box(c,x+12+side*2,y+6,8,2,'#d6bc8f');box(c,x+13+side*3,y+9,2,1,'#292d25');if(!side)box(c,x+18,y+9,2,1,'#292d25');box(c,x+15+side*2,y+13,3,1,'#8e6b4c')}
    else {box(c,x+11,y+5,11,7,'#59422a');box(c,x+13,y+5,7,2,'#725638')}
  }
  function drawPortrait() {
    const c=$('portrait').getContext('2d');c.clearRect(0,0,48,56);c.imageSmoothingEnabled=false;
    c.save();c.translate(0,4);c.scale(1.5,1.5);drawCharacter(c,0,0,'south',false,0);c.restore();
  }
  function resize() {
    const small=scene.getBoundingClientRect().width<580;
    scene.width=small?384:640;scene.height=small?384:480;g.imageSmoothingEnabled=false;
  }
  function screenPosition(x,y) {
    return {x:Math.round((x-camera.x)*TILE),y:Math.round((y-camera.y)*TILE)};
  }
  function drawGround(x,y,t) {
    const p=screenPosition(x,y),variant=Math.floor(hash(x,y)*6);
    g.drawImage(sprites.get('floor'+variant),p.x,p.y);
    if(x>=13&&x<=15){
      box(g,p.x,p.y,32,32,'#694f32');box(g,p.x+1,p.y,30,32,'#745b3b');
      if(x===13) {box(g,p.x+2,p.y,2,32,'#b29a57');box(g,p.x+6,p.y,1,32,'#3d3e25')}
      if(x===15) {box(g,p.x+28,p.y,2,32,'#b29a57');box(g,p.x+25,p.y,1,32,'#3d3e25')}
      for(let i=0;i<6;i++)box(g,p.x+7+Math.floor(hash(x+i,y)*17),p.y+Math.floor(hash(y,x+i)*30),2,1,'#b69b5a33');
    }
    if((x===11||x===17)&&y%6===4){box(g,p.x+9,p.y+8,14,14,'#3b4433');box(g,p.x+12,p.y+11,8,8,'#8c8b5b')}
    if(t.wing){const n=t.section;if((x===8||x===20)&&y===roomCentres[n]){box(g,p.x,p.y+8,32,16,'#594432');box(g,p.x,p.y+9,32,1,'#a48a4b');box(g,p.x,p.y+22,32,1,'#a48a4b')}}
  }
  function drawObject(x,y,t,time) {
    const p=screenPosition(x,y),variant=Math.floor(hash(x,y)*3);
    if(t.kind==='wall'){
      g.drawImage(sprites.get('wall'+variant),p.x,p.y-20);
      // Wall sconces at chamber entrances.
      if((x===10||x===18)&&roomCentres.some(c=>y===c-1))drawTorch(p.x+16,p.y-2,time,x+y);
    } else if(t.kind==='shelf')g.drawImage(sprites.get('shelf'+variant),p.x,p.y-16);
    else if(t.kind==='desk'||t.kind==='lectern')g.drawImage(sprites.get('desk'),p.x-8,p.y-8);
    else if(t.kind==='chair')g.drawImage(sprites.get('chair'),p.x,p.y);
    else if(t.kind==='plant')g.drawImage(sprites.get('plant'),p.x,p.y-10);
    else if(t.kind==='banner')g.drawImage(sprites.get('banner'),p.x,p.y-25);
    else if(t.kind==='gate'){
      if(!gateOpen(t))g.drawImage(sprites.get('gate'),p.x,p.y-20);
      else {box(g,p.x+2,p.y-10,3,38,'#8e9575');box(g,p.x+28,p.y-10,3,38,'#8e9575');box(g,p.x,p.y+26,32,2,'#aaa077')}
    } else if(t.kind==='archivist')drawCharacter(g,p.x,p.y-6,'south',false,time,true);
  }
  function drawTorch(x,y,time,seed) {
    box(g,x-3,y+2,6,9,'#4a3926');box(g,x-5,y+8,10,3,'#baa064');box(g,x-1,y-2,3,12,'#c39950');
    const flicker=reduceMotion?0:Math.floor(Math.sin(time/120+seed)*2);
    box(g,x-2,y-8+flicker,5,10,'#b97632');box(g,x-1,y-6+flicker,3,7,'#f0c96b');box(g,x,y-5+flicker,1,5,'#fff3be');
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
  function draw(time) {
    const viewX=scene.width/TILE,viewY=scene.height/TILE;
    camera.x=Math.max(0,Math.min(WIDTH-viewX,player.drawX+.5-viewX/2));
    camera.y=Math.max(0,Math.min(HEIGHT-viewY,player.drawY+.5-viewY/2));
    g.fillStyle='#10160f';g.fillRect(0,0,scene.width,scene.height);
    const left=Math.max(0,Math.floor(camera.x)-1),right=Math.min(WIDTH-1,Math.ceil(camera.x+viewX)+1);
    const top=Math.max(0,Math.floor(camera.y)-1),bottom=Math.min(HEIGHT-1,Math.ceil(camera.y+viewY)+2);
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){const t=tile(x,y);if(t)drawGround(x,y,t)}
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
      if(o.t.kind==='player'){const p=screenPosition(o.x,o.y);drawCharacter(g,p.x,p.y-7,player.facing,player.moving,time)}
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
    const ease=reduceMotion?1:1-Math.exp(-delta/45);
    player.drawX+=(player.x-player.drawX)*ease;player.drawY+=(player.y-player.drawY)*ease;
    if(now-lastStep>180)player.moving=false;
    $('scene-note').textContent=now<noticeUntil?notice:state.light?'Tap the floor to walk · E to read nearby books':'The archive is dark. Cast Utevo lux to find your way.';
    $('interact').querySelector('span').textContent=describe(nearestObject());
    draw(now);
  }
  buildMap();buildSprites();drawPortrait();resize();syncLocation();
  new ResizeObserver(resize).observe(scene.parentElement);
  requestAnimationFrame(frame);
  // Read-only state for diagnostics and interaction tests; the map remains local.
  window.libraryWorld=Object.freeze({
    get position(){return {x:player.x,y:player.y}},
    get camera(){return {...camera}},
    get moving(){return player.moving||route.length>0},
    inspectCell(x,y){const t=tile(x,y);return t?{...t,walkable:Boolean(walkable(x,y))}:null}
  });
})();
