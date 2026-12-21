'use strict';
// A deliberately small, versioned file format. Imported maps may only reference
// known local sprites and catalogue metadata; they never carry code or book text.
window.ArchiveMapFile=(()=>{
  const draftKey='argent-library-builder-v1',previewKey='argent-library-preview-v1';
  const kinds=new Set(['floor','table','wall','gate','shelf','desk','chair','plant','lectern','archivist','shieldTable','standingLight','statuePart','statue','banner']);
  const grounds=new Set(['void','floorLight','floorDark',...['Centre','North','South','West','East','NW','NE','SW','SE'].map(s=>'roomFloor'+s)]);
  const carpets=new Set(['carpetCentre','carpetLeft','carpetRight','carpetTop','carpetTopLeft','carpetTopRight','carpetBottom','carpetBottomLeft','carpetBottomRight']);
  const ranks=new Set(['companion','illuminated','lorekeeper','oathsworn','chevalier','silverheart','warden','shieldbearer','vanguard']);
  const clone=value=>JSON.parse(JSON.stringify(value));
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  function room(input){
    if(!input||typeof input!=='object'||!integer(input.section,0,4)||!['left','right'].includes(input.wing))throw Error('Ugyldig romtilknyting i kartfila.');
    const out={section:input.section,wing:input.wing};
    if(input.rank!==undefined){if(input.rank!==null&&!ranks.has(input.rank))throw Error('Ukjend tilgangsrolle i kartfila.');out.rank=input.rank;}
    return out;
  }
  function validate(input){
    if(!input||input.format!=='argent-library-map'||input.version!==1)throw Error('Vel ei kartfil frå bibliotekbyggjaren (utgåve 1).');
    const {width,height}=input;
    if(!integer(width,8,64)||!integer(height,8,64))throw Error('Kartet må vere mellom 8 og 64 ruter i kvar retning.');
    if(!input.spawn||!integer(input.spawn.x,0,width-1)||!integer(input.spawn.y,0,height-1))throw Error('Kartet har ein ugyldig startstad.');
    if(!Array.isArray(input.cells)||input.cells.length!==height)throw Error('Kartet har feil tal på rader.');
    const cells=input.cells.map(row=>{
      if(!Array.isArray(row)||row.length!==width)throw Error('Kartet har feil tal på kolonnar.');
      return row.map(t=>{
        if(t===null)return null;
        if(!t||!kinds.has(t.kind)||!grounds.has(t.ground))throw Error('Kartet inneheld ein ukjend rutetype eller golvtype.');
        const out={kind:t.kind,ground:t.ground};
        if(t.section!==undefined||t.wing!==undefined)Object.assign(out,room(t));
        if(['shelf','desk','lectern','gate'].includes(t.kind)&&out.section===undefined){out.section=0;out.wing='left';}
        if(t.rank!==undefined){if(t.rank!==null&&!ranks.has(t.rank))throw Error('Ukjend tilgangsrolle i kartfila.');out.rank=t.rank;}
        if(t.carpet!==undefined){if(!carpets.has(t.carpet))throw Error('Ukjend teppedel.');out.carpet=t.carpet;}
        if(t.autoGold!==undefined){if(typeof t.autoGold!=='boolean')throw Error('Ugyldig golvinnstilling.');out.autoGold=t.autoGold;}
        if(t.autoCarpet!==undefined){if(typeof t.autoCarpet!=='boolean')throw Error('Ugyldig teppeinnstilling.');out.autoCarpet=t.autoCarpet;}
        if(t.chairFacing!==undefined){if(!['north','south'].includes(t.chairFacing))throw Error('Ugyldig stolretning.');out.chairFacing=t.chairFacing;}
        if(t.wallPiece!==undefined){if(t.kind!=='wall'||!['wallVertical','wallHorizontal','wallCorner','wallPost'].includes(t.wallPiece))throw Error('Ukjend veggdel.');out.wallPiece=t.wallPiece;}
        if(t.board!==undefined)out.board=room(t.board);
        if(t.wallArt!==undefined){if(!['banner','wallHangingEast','wallHangingSouth','griffinBanner','griffinBannerEast'].includes(t.wallArt))throw Error('Ukjend veggpynt.');out.wallArt=t.wallArt;}
        if(t.lampArt!==undefined){if(!['wallLampEast','wallLampSouth'].includes(t.lampArt))throw Error('Ukjend vegglampe.');out.lampArt=t.lampArt;}
        return out;
      });
    });
    return {format:'argent-library-map',version:1,width,height,spawn:{x:input.spawn.x,y:input.spawn.y},cells};
  }
  const canStart=map=>{const t=map.cells[map.spawn.y]?.[map.spawn.x];return Boolean(t&&t.ground!=='void'&&(['floor','chair'].includes(t.kind)||(t.kind==='gate'&&!t.rank)))};
  return Object.freeze({draftKey,previewKey,clone,validate,canStart});
})();
