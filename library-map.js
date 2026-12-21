'use strict';
// Shared map data and drawing keep the builder and playable library identical.
window.ArchiveMap = (() => {
  const TILE=32,roomCentres=[28,22,16,10,4];
  function requiredRank(section, wing) {
    if (section === 0) return null;
    if (section === 1) return 'companion';
    if (wing === 'left') return ['','', 'illuminated', 'lorekeeper', 'oathsworn'][section];
    return ['', '', 'chevalier', 'silverheart', 'warden'][section];
  }
  let standardMap;
  async function loadStandard(){
    for(let attempt=0;attempt<3;attempt++){
      try{
        const response=await fetch('data/default-map.json?v=29'+(attempt?'&retry='+attempt:''));
        if(!response.ok)throw Error('Standardkartet kunne ikkje lastast.');
        standardMap=await response.json();return;
      }catch(error){
        if(!(error instanceof TypeError)||attempt===2)throw error;
        await new Promise(resolve=>setTimeout(resolve,120));
      }
    }
  }
  const ready=loadStandard();
  // Consumers show their own loading error; avoid an early unhandled rejection.
  ready.catch(()=>{});
  function createDefault(){
    if(!standardMap)throw Error('Standardkartet er ikkje ferdig lasta.');
    return ArchiveMapFile.validate(standardMap);
  }
  function wallSprite(map,x,y) {
    const tile=(x,y)=>map[y]?.[x]||null;
    const chosen=tile(x,y)?.wallPiece;
    if(chosen)return chosen;
    const joined=(x,y)=>['wall','gate'].includes(tile(x,y)?.kind);
    const north=joined(x,y-1),south=joined(x,y+1),east=joined(x+1,y),west=joined(x-1,y);
    // A south-west terminus has no western arm. A T-join opening east keeps its
    // vertical face; the next horizontal tile supplies the eastward connection.
    if(north&&east&&!west&&!south)return 'wallVertical';
    if(north&&south&&east&&!west)return 'wallVertical';
    return (north||south)&&(east||west)?'wallCorner':north||south?'wallVertical':'wallHorizontal';
  }
  function groundAt(map,x,y,t){
    if(!t)return 'void';
    if(!t.autoGold)return t.ground||'void';
    const gold=(x,y)=>map[y]?.[x]?.ground?.startsWith('roomFloor');
    const north=!gold(x,y-1),south=!gold(x,y+1),west=!gold(x-1,y),east=!gold(x+1,y);
    const edge=north?(west?'NW':east?'NE':'North'):south?(west?'SW':east?'SE':'South'):west?'West':east?'East':'Centre';
    return 'roomFloor'+edge;
  }
  function carpetAt(map,x,y,t){
    if(!t.autoCarpet)return t.carpet;
    const yes=(x,y)=>Boolean(map[y]?.[x]?.carpet);
    const north=!yes(x,y-1),south=!yes(x,y+1),west=!yes(x-1,y),east=!yes(x+1,y);
    const side=west?'Left':east?'Right':'';
    return north?'carpetTop'+side:south?'carpetBottom'+side:side?'carpet'+side:'carpetCentre';
  }
  function statueAnchor(map,x,y){
    if(map[y]?.[x]?.kind==='statue')return {x,y};
    if(map[y]?.[x]?.kind!=='statuePart')return null;
    for(let ay=y;ay<=y+1;ay++)for(let ax=x;ax<=x+1;ax++)if(map[ay]?.[ax]?.kind==='statue')return {x:ax,y:ay};
    return null;
  }
  function lightSources(map){
    const sources=[];
    for(let y=0;y<map.length;y++)for(let x=0;x<map[y].length;x++){
      const t=map[y][x];if(!t)continue;
      if(['desk','lectern'].includes(t.kind))sources.push({kind:'candle',x:x+.68,y:y-.05,radius:100});
      if(t.kind==='standingLight')sources.push({kind:'standingLight',x:x+.5,y:y+.15,radius:140});
      if(t.lampArt==='wallLampEast')sources.push({kind:'wallLampEast',x:x+.45,y:y-.65,radius:110});
      if(t.lampArt==='wallLampSouth')sources.push({kind:'wallLampSouth',x:x-.35,y:y+.15,radius:110});
    }
    return sources;
  }
  function createRenderer(art,g,map,screenPosition,gateOpen=()=>true,reduceMotion=false){
    const tile=(x,y)=>map[y]?.[x]||null;
    function drawGround(x,y,t){
      const p=screenPosition(x,y);
      g.drawImage(art.item(groundAt(map,x,y,t),0,x,y),p.x,p.y);
      if(t?.carpet)g.drawImage(art.item(carpetAt(map,x,y,t)),p.x,p.y);
    }
  function drawNative(name, p, frame = 0) {
    const sprite = art.item(name, frame);
    // The bottom-right 32 px cell is the object's map anchor in the original art.
    g.drawImage(sprite, p.x - (sprite.width - TILE), p.y - (sprite.height - TILE));
  }
  function drawWall(x,y,t){drawNative(wallSprite(map,x,y),screenPosition(x,y));}
  function drawWallDecorations(x,y,t,time){
    const p=screenPosition(x,y);
    if(t.wallArt){
      // These supplied 64 px images include 16 px of padding. Move the art
      // onto the plaster face rather than the wall's top/edge.
      const position=t.wallArt==='griffinBanner'?{x:p.x,y:p.y+16}:t.wallArt==='griffinBannerEast'?{x:p.x+16,y:p.y}:p;
      drawNative(t.wallArt,position);
    }
    if(t.board)drawNative('roomBoard',p);
    if(t.lampArt)drawNative(t.lampArt,p,reduceMotion?0:Math.floor(time/240));
  }
  function drawObject(x, y, t, time) {
    const p = screenPosition(x, y);
    if(t.kind==='wall'){
      drawWall(x,y,t);drawWallDecorations(x,y,t,time);
    } else if(t.kind==='shelf'){
      const left=tile(x-1,y)?.kind==='shelf',right=tile(x+1,y)?.kind==='shelf';
      drawNative(!left?'shelfLeft':!right?'shelfRight':'shelfMiddle',p);
    } else if (t.kind === 'desk' || t.kind === 'lectern') {
      drawNative('table', p);
      g.drawImage(art.item(t.kind==='lectern'?'hallBook':'tableBook'),p.x-1,p.y-3,24,24);
      g.drawImage(art.item('candle',reduceMotion?0:Math.floor(time/300)),p.x+14,p.y-6,16,16);
    } else if(t.kind==='shieldTable'){
      drawNative('table',p);
      drawNative('gryphonShield',{x:p.x-4,y:p.y-10});
    } else if(t.kind==='table')drawNative('table',p);
    else if (t.kind === 'chair') drawNative(t.chairFacing==='south'?'chairSouth':'chair', p);
    else if (t.kind === 'plant') {
      g.drawImage(art.item('pot'), p.x + 3, p.y + 8, 26, 26);
      g.drawImage(art.item('plant'), p.x, p.y - 8);
    } else if (t.kind === 'banner') drawNative('banner', p);
    else if (t.kind === 'statue') drawNative('statue', p);
    else if(t.kind==='standingLight')drawNative('standingLight',p);
    else if (t.kind === 'gate') drawNative(gateOpen(t) ? 'gateOpen' : 'gateClosed', p);
    else if (t.kind === 'archivist') g.drawImage(art.outfit('archivist','south'),p.x,p.y-6);
  }
    function drawObjects(objects,time,drawPlayer=()=>{}){
      const sorted=objects.slice().sort((a,b)=>a.y-b.y||a.x-b.x);
      for(let i=0;i<sorted.length;){
        let end=i+1;while(end<sorted.length&&sorted[end].y===sorted[i].y)end++;
        const row=sorted.slice(i,end);
        // Finish neighbouring wall faces before hanging their decorations.
        for(const o of row)if(o.t.kind==='wall')drawWall(o.x,o.y,o.t);
        for(const o of row)if(o.t.kind==='wall')drawWallDecorations(o.x,o.y,o.t,time);
        for(const o of row)if(o.t.kind!=='wall'){
          if(o.t.kind==='player')drawPlayer(o);else drawObject(o.x,o.y,o.t,time);
        }
        i=end;
      }
    }
    return {drawGround,drawObject,drawObjects};
  }
  return Object.freeze({TILE,roomCentres,ready,createDefault,requiredRank,wallSprite,groundAt,statueAnchor,lightSources,createRenderer});
})();
