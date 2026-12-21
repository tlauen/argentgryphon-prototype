'use strict';
(async()=>{
  const $=id=>document.getElementById(id),F=ArchiveMapFile,M=ArchiveMap;
  const canvas=$('map'),context=canvas.getContext('2d'),scroll=$('map-scroll');
  const entries=[
    {id:'checker',category:'ground',label:'Rutegolv',sprite:'floorLight',ground:'checker'},
    {id:'gold',category:'ground',label:'Gult golv · automatisk kant',sprite:'roomFloorNW',ground:'gold'},
    {id:'void',category:'ground',label:'Void · utanfor huset',sprite:'void',ground:'void'},
    {id:'carpet',category:'ground',label:'Raudt teppe',sprite:'carpetCentre',carpet:true},
    {id:'no-carpet',category:'ground',label:'Fjern teppe',sprite:'floorDark',noCarpet:true},
    ...['NW','North','NE','West','Centre','East','SW','South','SE'].map(edge=>({id:'gold-'+edge,category:'ground',label:({NW:'Nordvest',North:'Nordkant',NE:'Nord­aust',West:'Vestkant',Centre:'Midten',East:'Austkant',SW:'Sørvest',South:'Sørkant',SE:'Søraust'})[edge],sprite:'roomFloor'+edge,ground:'roomFloor'+edge})),
    {id:'wall',category:'building',label:'Kvit vegg · automatisk',sprite:'wallCorner',kind:'wall'},
    {id:'wall-ns',category:'building',label:'Vegg · nord–sør',sprite:'wallVertical',kind:'wall',wallPiece:'wallVertical'},
    {id:'wall-ew',category:'building',label:'Vegg · aust–vest',sprite:'wallHorizontal',kind:'wall',wallPiece:'wallHorizontal'},
    {id:'wall-post',category:'building',label:'Hjørnestolpe · nordvest',sprite:'wallPost',kind:'wall',wallPiece:'wallPost'},
    {id:'gate',category:'building',label:'Dør · sjå tilgang under',sprite:'gateOpen',kind:'gate'},
    {id:'board',category:'building',label:'Tavle på vegg',sprite:'roomBoard',decor:'board'},
    {id:'clear-wall',category:'building',label:'Fjern tavle, lampe og pynt',sprite:'wallVertical',decor:'clear'},
    {id:'shelf',category:'furniture',label:'Bokhylle · automatisk ende',sprite:'shelfMiddle',kind:'shelf'},
    {id:'table',category:'furniture',label:'Tomt bord · 00523',sprite:'table',kind:'table'},
    {id:'desk',category:'furniture',label:'Bord med brun bok og lys',sprite:'table',kind:'desk'},
    {id:'lectern',category:'furniture',label:'Bord med bok 01220',sprite:'hallBook',kind:'lectern'},
    {id:'chair',category:'furniture',label:'Stol · mot nord',sprite:'chair',kind:'chair',chairFacing:'north'},
    {id:'chair-south',category:'furniture',label:'Stol · mot sør',sprite:'chairSouth',kind:'chair',chairFacing:'south'},
    {id:'shield',category:'decoration',label:'Skjold på bord',sprite:'gryphonShield',kind:'shieldTable'},
    {id:'light',category:'decoration',label:'Ståande lys',sprite:'standingLight',kind:'standingLight'},
    {id:'lamp',category:'decoration',label:'Vegglampe · aust',sprite:'wallLampEast',decor:'lampArt',value:'wallLampEast'},
    {id:'lamp-south',category:'decoration',label:'Vegglampe · sør',sprite:'wallLampSouth',decor:'lampArt',value:'wallLampSouth'},
    {id:'griffin-banner',category:'decoration',label:'Griffin-banner · sør',sprite:'griffinBanner',decor:'wallArt',value:'griffinBanner'},
    {id:'griffin-banner-east',category:'decoration',label:'Griffin-banner · aust',sprite:'griffinBannerEast',decor:'wallArt',value:'griffinBannerEast'},
    {id:'plant',category:'decoration',label:'Plante',sprite:'plant',kind:'plant'},
    {id:'statue',category:'decoration',label:'Statue · 2 × 2 ruter',sprite:'statue',kind:'statue'},
    {id:'archivist',category:'people',label:'Mannen i svart kappe',outfit:'archivist',kind:'archivist'},
    {id:'spawn',category:'people',label:'Start for spelaren',outfit:'traveller',spawn:true}
  ];
  let map;
  try{await M.ready;map=M.createDefault()}
  catch{$('save-status').textContent='Standardkartet kunne ikkje lastast. Prøv å laste sida på nytt.';return}
  let tool='paint',selected=entries[0],art,renderer;
  let undo=[],redo=[],stroke=null,painting=false,lastPoint=null,hover=null,moveSource=null,moveDrag=null,pan=null;
  let zoom=Number($('zoom').value),toastTimer,dirty=true,ready=false;
  const encode=()=>JSON.stringify(map);
  function message(text){$('message').textContent=text;$('message').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('message').hidden=true,5000)}
  function persist(){
    try{localStorage.setItem(F.draftKey,encode());$('save-status').textContent='Lagra i denne nettlesaren';}
    catch{$('save-status').textContent='Kunne ikkje lagre i nettlesaren. Last ned kartet for å ta vare på det.';}
  }
  function buttons(){$('undo').disabled=!undo.length;$('redo').disabled=!redo.length}
  function begin(){if(stroke===null)stroke=encode()}
  function commit(){
    if(stroke===null)return;
    if(stroke!==encode()){undo.push(stroke);if(undo.length>60)undo.shift();redo=[];persist();}
    stroke=null;buttons();dirty=true;
  }
  function setMap(next){map=next;moveSource=null;moveDrag=null;resize();dirty=true;}
  function travelHistory(from,to){
    endStroke();if(!from.length)return;
    to.push(encode());setMap(F.validate(JSON.parse(from.pop())));persist();buttons();
  }
  try{const saved=localStorage.getItem(F.draftKey);if(saved){map=F.validate(JSON.parse(saved));$('save-status').textContent='Opna det lagra kartet ditt';}}
  catch{message('Det lagra kartet kunne ikkje opnast. Standardkartet er vist. Last inn ei kartfil dersom du har ei.');}
  // One-time cleanup of the old banners in existing browser drafts. It is a
  // single undoable change and never clears walls, floors or other furniture.
  try{
    const key='argent-library-banner-cleanup-v24';
    if(!localStorage.getItem(key)){
      const before=encode();let removed=0;
      for(const row of map.cells)for(const t of row){
        if(t&&['banner','wallHangingEast','wallHangingSouth'].includes(t.wallArt)){delete t.wallArt;removed++;}
        if(t?.kind==='banner'){t.kind='floor';removed++;}
      }
      if(removed){undo.push(before);persist();message('Dei gamle bannera er fjerna. Veggane er bevarte, og du kan angre.');}
      localStorage.setItem(key,'1');
    }
  }catch{ /* The draft remains usable when browser storage is unavailable. */ }
  const cell=(x,y)=>map.cells[y]?.[x]||null;
  const inside=p=>p&&p.x>=0&&p.y>=0&&p.x<map.width&&p.y<map.height;
  function floorOf(t){
    const out={kind:'floor',ground:t?.ground||'void'};
    for(const key of ['section','wing','carpet','autoGold','autoCarpet'])if(t?.[key]!==undefined)out[key]=t[key];
    return out;
  }
  const room=()=>({section:Number($('collection').value),wing:$('wing').value});
  function statueAt(p){
    if(cell(p.x,p.y)?.kind!=='statuePart')return p;
    for(let y=p.y;y<=p.y+1;y++)for(let x=p.x;x<=p.x+1;x++)if(cell(x,y)?.kind==='statue')return{x,y};
    return p;
  }
  function removeAt(p){
    p=statueAt(p);const t=cell(p.x,p.y);if(!t)return;
    if(t.kind==='statue')for(const [dx,dy]of [[-1,-1],[0,-1],[-1,0]]){
      const x=p.x+dx,y=p.y+dy;if(cell(x,y)?.kind==='statuePart')map.cells[y][x]=floorOf(cell(x,y));
    }
    map.cells[p.y][p.x]=floorOf(t);
  }
  function statueFits(p,source=null){
    return [[0,0],[-1,-1],[0,-1],[-1,0]].every(([dx,dy])=>{
      const point={x:p.x+dx,y:p.y+dy};if(!inside(point))return false;
      if(source&&point.x>=source.x-1&&point.x<=source.x&&point.y>=source.y-1&&point.y<=source.y)return true;
      return !cell(point.x,point.y)||cell(point.x,point.y).kind==='floor';
    });
  }
  function addStatueParts(p){for(const [dx,dy]of [[-1,-1],[0,-1],[-1,0]]){const x=p.x+dx,y=p.y+dy;map.cells[y][x]={...floorOf(cell(x,y)),kind:'statuePart'}}}
  function stamp(p){
    if(!inside(p))return;
    const t=cell(p.x,p.y),base=floorOf(t);
    if(tool==='erase'){removeAt(p);dirty=true;return;}
    if(selected.spawn){
      if(base.ground==='void'||(t&&!['floor','chair'].includes(t.kind))){message('Vel eit tomt golvfelt som startstad.');return;}
      map.spawn={...p};dirty=true;return;
    }
    if(selected.ground){
      if(selected.ground==='void'){
        if(t&&t.kind!=='floor'){delete t.carpet;delete t.autoCarpet;delete t.autoGold;t.ground='void'}
        else map.cells[p.y][p.x]=null;
      }else{
        const target=t||base;
        target.ground=selected.ground==='checker'?((p.x+p.y)%2===0?'floorLight':'floorDark'):selected.ground==='gold'?'roomFloorCentre':selected.ground;
        if(selected.ground==='gold')target.autoGold=true;else delete target.autoGold;
        map.cells[p.y][p.x]=target;
      }
    }else if(selected.carpet){
      const target=t||{kind:'floor',ground:(p.x+p.y)%2===0?'floorLight':'floorDark'};
      if(target.ground==='void')target.ground=(p.x+p.y)%2===0?'floorLight':'floorDark';
      target.carpet='carpetCentre';target.autoCarpet=true;map.cells[p.y][p.x]=target;
    }else if(selected.noCarpet){if(t){delete t.carpet;delete t.autoCarpet}}
    else if(selected.decor){
      if(t?.kind!=='wall'){message('Plasser ein vegg først. Tavler, vegglamper og veggpynt heng på veggen.');return;}
      if(selected.decor==='clear'){delete t.board;delete t.lampArt;delete t.wallArt}
      else if(selected.decor==='board')t.board={...room(),rank:$('rank').value||null};else t[selected.decor]=selected.value;
    }else if(selected.kind){
      if(selected.kind==='statue'&&!statueFits(p)){message('Statuen treng fire ledige ruter: denne, nord, vest og nordvest.');return;}
      removeAt(p);
      const target={...floorOf(cell(p.x,p.y)),kind:selected.kind,...room()};
      if(selected.kind==='wall'){
        if(selected.wallPiece)target.wallPiece=selected.wallPiece;
        if(t?.kind==='wall')for(const key of ['board','wallArt','lampArt'])if(t[key]!==undefined)target[key]=F.clone(t[key]);
      }
      if(selected.kind==='gate')target.rank=$('rank').value||null;
      if(selected.chairFacing)target.chairFacing=selected.chairFacing;
      if(selected.kind==='archivist'){
        for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++)if(cell(x,y)?.kind==='archivist')removeAt({x,y});
      }
      map.cells[p.y][p.x]=target;
      if(selected.kind==='statue')addStatueParts(p);
    }
    dirty=true;
  }
  function moveTo(destination){
    if(!moveSource||!inside(destination))return false;
    const source=statueAt(moveSource),object=cell(source.x,source.y),target=cell(destination.x,destination.y);
    if(!object||object.kind==='floor'){moveSource=null;return false}
    if(source.x===destination.x&&source.y===destination.y)return false;
    if(object.kind==='statue'?!statueFits(destination,source):(target&&target.kind!=='floor')){message('Vel ei ledig rute å flytte til.');return false}
    begin();const item=F.clone(object),ground=floorOf(target);
    removeAt(source);
    // Keep the destination floor, carpet and trim; move only the object/room data.
    for(const key of ['ground','carpet','autoGold','autoCarpet'])delete item[key];
    map.cells[destination.y][destination.x]={...ground,...item};
    if(item.kind==='statue')addStatueParts(destination);
    moveSource=null;moveDrag=null;commit();return true;
  }
  function toolHelp(){
    $('tool-help').textContent=({paint:'Vel noko under og teikn på kartet.',erase:'Trykk eller dra for å fjerne ting. Golvet blir verande.',move:'Dra ein ting til ei ledig rute, eller trykk på tingen og så den nye ruta.',pan:'Dra for å flytte utsnittet. På mobil kan du òg sveipe kartet.'})[tool];
    canvas.classList.toggle('pan',tool==='pan');canvas.classList.toggle('moving',tool==='move');
    for(const button of $('tools').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
  }
  function selectTool(next){endStroke();tool=next;moveSource=null;moveDrag=null;toolHelp();dirty=true}
  function palette(){
    $('palette').replaceChildren(...entries.filter(e=>e.category===$('category').value).map(entry=>{
      const button=document.createElement('button');button.dataset.entry=entry.id;button.setAttribute('aria-pressed',String(selected===entry));
      const image=document.createElement('img');image.alt='';
      const graphic=entry.outfit?art.outfit(entry.outfit,'south'):art.item(entry.sprite);
      if(graphic.toDataURL)image.src=graphic.toDataURL();else image.src=graphic.src;
      const label=document.createElement('span');label.textContent=entry.label;button.append(image,label);
      button.addEventListener('click',()=>{selected=entry;selectTool('paint');palette();$('selection').textContent='Valt: '+selected.label});return button;
    }));
  }
  function resize(){
    canvas.width=(map.width+2)*32;canvas.height=(map.height+2)*32;
    canvas.style.width=canvas.width*zoom+'px';canvas.style.height=canvas.height*zoom+'px';context.imageSmoothingEnabled=false;
    if(art)renderer=M.createRenderer(art,context,map.cells,(x,y)=>({x:(x+1)*32,y:(y+1)*32}),t=>!t.rank,matchMedia('(prefers-reduced-motion: reduce)').matches);
    $('coordinates').textContent='↑ Nord · '+map.width+' × '+map.height+' ruter';dirty=true;
  }
  function pointAt(e){const r=canvas.getBoundingClientRect();return{x:Math.floor((e.clientX-r.left)*canvas.width/r.width/32)-1,y:Math.floor((e.clientY-r.top)*canvas.height/r.height/32)-1}}
  function lineBetween(a,b){
    if(!a)return stamp(b);let x=a.x,y=a.y;const dx=Math.abs(b.x-x),dy=Math.abs(b.y-y),sx=x<b.x?1:-1,sy=y<b.y?1:-1;let error=dx-dy;
    while(true){stamp({x,y});if(x===b.x&&y===b.y)break;const twice=2*error;if(twice>-dy){error-=dy;x+=sx}if(twice<dx){error+=dx;y+=sy}}
  }
  function describe(p){
    if(!inside(p))return;
    const t=cell(p.x,p.y);
    $('coordinates').textContent='↑ Nord · '+p.x+' · '+p.y;
    const name=t?(t.wallPiece?entries.find(e=>e.wallPiece===t.wallPiece)?.label:entries.find(e=>e.kind===t.kind)?.label)||(t.kind==='floor'?'Golv':t.kind==='statuePart'?'Del av statue':t.kind):'Void';
    $('selection').textContent=moveSource?'Flytt til ei ledig rute. Escape avbryt.':(tool==='paint'?'Valt: '+selected.label+' · ':'')+'Her: '+name;
  }
  function endStroke(){if(painting){painting=false;lastPoint=null;commit()}pan=null}
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!ready)return;
    if(tool==='pan'){
      if(e.pointerType!=='touch'){pan={x:e.clientX,y:e.clientY,left:scroll.scrollLeft,top:scroll.scrollTop};canvas.setPointerCapture(e.pointerId);e.preventDefault()}
      return;
    }
    const p=pointAt(e);if(!inside(p))return;e.preventDefault();canvas.setPointerCapture(e.pointerId);hover=p;describe(p);
    if(tool==='move'){
      if(moveSource){moveTo(p);return}
      const source=statueAt(p);if(!cell(source.x,source.y)||cell(source.x,source.y).kind==='floor'){message('Vel ein vegg, eit møbel eller ein annan ting å flytte.');return}
      moveSource=source;moveDrag={...p};dirty=true;return;
    }
    begin();painting=true;lastPoint=p;stamp(p);
  });
  canvas.addEventListener('pointermove',e=>{
    if(pan){scroll.scrollLeft=pan.left-(e.clientX-pan.x);scroll.scrollTop=pan.top-(e.clientY-pan.y);return}
    const p=pointAt(e);hover=inside(p)?p:null;
    if(painting&&inside(p)){lineBetween(lastPoint,p);lastPoint=p}
    if(hover)describe(hover);dirty=true;
  });
  canvas.addEventListener('pointerup',e=>{
    if(tool==='move'&&moveDrag){const p=pointAt(e);if(p.x!==moveDrag.x||p.y!==moveDrag.y)moveTo(p);moveDrag=null;dirty=true}
    endStroke();
  });
  canvas.addEventListener('pointercancel',()=>{moveDrag=null;moveSource=null;endStroke();dirty=true});
  canvas.addEventListener('lostpointercapture',endStroke);
  canvas.addEventListener('pointerleave',()=>{if(!painting){hover=null;dirty=true}});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  $('tools').addEventListener('click',e=>{const button=e.target.closest('[data-tool]');if(button)selectTool(button.dataset.tool)});
  $('category').addEventListener('change',palette);
  $('zoom').addEventListener('change',()=>{zoom=Number($('zoom').value);resize()});
  $('grid').addEventListener('change',()=>dirty=true);
  $('undo').addEventListener('click',()=>travelHistory(undo,redo));$('redo').addEventListener('click',()=>travelHistory(redo,undo));
  document.addEventListener('keydown',e=>{
    if(e.target.matches('input,select,textarea'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)travelHistory(redo,undo);else travelHistory(undo,redo)}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();travelHistory(redo,undo)}
    if(e.key==='Escape'){moveSource=null;moveDrag=null;dirty=true;toolHelp()}
  });
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(delta){e.preventDefault();hover=hover||{...map.spawn};hover={x:Math.max(0,Math.min(map.width-1,hover.x+delta[0])),y:Math.max(0,Math.min(map.height-1,hover.y+delta[1]))};describe(hover);dirty=true;return}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();const p=hover||map.spawn;if(tool==='move'){if(moveSource)moveTo(p);else if(cell(p.x,p.y)?.kind!=='floor')moveSource=statueAt(p)}else if(tool!=='pan'){begin();stamp(p);commit()}dirty=true}
  });
  $('restore').addEventListener('click',()=>{endStroke();begin();setMap(M.createDefault());commit();message('Standardkartet er henta. Du kan angre.');});
  $('clear').addEventListener('click',()=>{
    endStroke();begin();const next={...map,cells:Array.from({length:map.height},()=>Array(map.width).fill(null))};next.cells[map.spawn.y][map.spawn.x]={kind:'floor',ground:'floorLight'};setMap(next);commit();message('Kartet er tømt. Ei golvrute ved startstaden er behalden. Du kan angre.');
  });
  $('export').addEventListener('click',()=>{
    endStroke();const text=JSON.stringify(F.validate(map),null,2)+'\n';const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='argent-bibliotek-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Kartfila er lasta ned. Du kan sende henne vidare.');
  });
  $('import').addEventListener('click',()=>$('file').click());
  $('file').addEventListener('change',async()=>{
    const file=$('file').files[0];if(!file)return;
    try{if(file.size>2_000_000)throw Error('Kartfila er for stor (maks 2 MB).');const next=F.validate(JSON.parse(await file.text()));endStroke();begin();setMap(next);commit();message('Kartfila er opna. Du kan angre.');}
    catch(error){message(error instanceof SyntaxError?'Dette er ikkje ei gyldig kartfil.':error.message)}finally{$('file').value=''}
  });
  $('preview').addEventListener('click',e=>{
    endStroke();if(!F.canStart(map)){e.preventDefault();message('Startstaden må vere på eit ledig golvfelt. Vel «Personar og start» for å flytte han.');return}
    try{localStorage.setItem(F.previewKey,JSON.stringify(F.validate(map)))}catch{e.preventDefault();message('Nettlesaren kunne ikkje lagre førehandsvisinga. Last ned kartet for å ta vare på det.')}
  });
  function draw(time){
    if(!renderer)return;dirty=false;context.imageSmoothingEnabled=false;
    context.fillStyle='#0b110d';context.fillRect(0,0,canvas.width,canvas.height);
    for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++)renderer.drawGround(x,y,cell(x,y));
    const objects=[];
    for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){const t=cell(x,y);if(t&&t.kind!=='floor')objects.push({x,y,t})}
    renderer.drawObjects(objects,time);
    if($('grid').checked){
      context.strokeStyle='#dbdec026';context.lineWidth=1;context.beginPath();
      for(let x=0;x<=map.width;x++){context.moveTo((x+1)*32+.5,32);context.lineTo((x+1)*32+.5,(map.height+1)*32)}
      for(let y=0;y<=map.height;y++){context.moveTo(32,(y+1)*32+.5);context.lineTo((map.width+1)*32,(y+1)*32+.5)}context.stroke();
    }
    const start={x:(map.spawn.x+1)*32,y:(map.spawn.y+1)*32};
    context.strokeStyle='#c5e1a9';context.lineWidth=2;context.strokeRect(start.x+3,start.y+3,26,26);
    context.fillStyle='#101b12dd';context.fillRect(start.x+2,start.y-12,29,12);context.fillStyle='#d8edc0';context.font='bold 8px monospace';context.textAlign='center';context.fillText('START',start.x+16,start.y-3);
    for(const [point,color]of [[moveSource,'#80d5f0'],[hover,'#ffe092']])if(point){context.strokeStyle=color;context.lineWidth=2;context.strokeRect((point.x+1)*32+1,(point.y+1)*32+1,30,30)}
  }
  try{art=await window.tibiaArtReady;palette();resize();ready=true;document.body.dataset.builderReady='true';if($('save-status').textContent==='Opnar huset…')$('save-status').textContent='Standardkartet er klart';}
  catch{message('Grafikken kunne ikkje lastast. Prøv å laste sida på nytt.');$('save-status').textContent='Grafikken kunne ikkje lastast';return}
  toolHelp();buttons();let lastFrame=0;
  function frame(time){requestAnimationFrame(frame);if(document.hidden)return;if(dirty||time-lastFrame>240){draw(time);lastFrame=time}}
  requestAnimationFrame(frame);
})();
