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
  function createDefault(){
    const WIDTH=29,HEIGHT=36;
    const map=Array.from({length:HEIGHT},()=>Array(WIDTH).fill(null));
    const tile=(x,y)=>map[y]?.[x]||null;
    const setTile=(x,y,kind,extra={})=>{map[y][x]={kind,...extra}};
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
    for(const x of [12,17])setTile(x,32,'shieldTable');
    setTile(12,33,'plant');setTile(16,33,'plant');
    for(const [x,y]of [[13,1],[14,1],[13,2]])setTile(x,y,'statuePart');
    setTile(14,2,'statue');
    // Four wall ornaments in total, spaced along the hall rather than at every door.
    for(const [x,y,name]of [[10,25,'wallHangingEast'],[19,19,'banner'],[10,13,'wallHangingSouth'],[19,7,'banner']]){
      tile(x,y).wallArt=name;
    }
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
    buildMap();
    for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
      const t=tile(x,y);if(!t)continue;
      t.ground=groundSpriteAt(x,y,t);
      if(x>=13&&x<=15&&y>=1&&y<=34){
        const edge=x===13?'Left':x===15?'Right':'';
        t.carpet=y===1?'carpetTop'+edge:y===34?'carpetBottom'+edge:x===14?'carpetCentre':'carpet'+edge;
      }
    }
    return {format:'argent-library-map',version:1,width:WIDTH,height:HEIGHT,spawn:{x:14,y:33},cells:map};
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
      drawNative('gryphonShield',{x:p.x,y:p.y-14});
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
  return Object.freeze({TILE,roomCentres,createDefault,requiredRank,wallSprite,groundAt,createRenderer});
})();
