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
  const ready=fetch('data/default-map.json?v=24').then(response=>{
    if(!response.ok)throw Error('Standardkartet kunne ikkje lastast.');
    return response.json();
  }).then(data=>{standardMap=data});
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
  function drawObject(x, y, t, time) {
    const p = screenPosition(x, y);
    if(t.kind==='wall'){
      drawNative(wallSprite(map,x,y),p);
      if(t.wallArt)drawNative(t.wallArt,p);
      if(t.board)drawNative('roomBoard',p);
      if(t.lampArt)drawNative(t.lampArt,p,reduceMotion?0:Math.floor(time/240));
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
    return {drawGround,drawObject};
  }
  return Object.freeze({TILE,roomCentres,ready,createDefault,requiredRank,wallSprite,groundAt,createRenderer});
})();
