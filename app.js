'use strict';
/* Local concept prototype. Role previews affect scenery only; no authentication is performed.
   Public source data is preserved in data/library.json. Private books are metadata stubs. */
const $ = id => document.getElementById(id);
const tileMode = document.body.dataset.view === 'tiles';
const state = { started:tileMode, light:false, brightness:0, position:1.5, target:1.5, role:'visitor', section:0, books:[], ranks:[], collection:null, wing:null, room:null, book:null, chapter:0 };
const sections = [
  {name:'The Open Shelves', subtitle:'STORIES FOR EVERY TRAVELLER', rank:null, z:3.5, mark:'♧', desc:'Legends, poetry and chronicles. These shelves are open to every traveller.'},
  {name:'The Companions’ Hall', subtitle:'COMPANION', rank:'companion', z:8.5, mark:'⚑', desc:'The ordinances of the Order, kept beyond the first iron gate.'},
  {name:'The Illuminated Archive', subtitle:'ILLUMINATED', rank:'illuminated', z:13.5, mark:'☼', desc:'The history of the Argent Gryphon, entrusted to the Illuminated.'},
  {name:'The Lorekeepers’ Vault', subtitle:'LOREKEEPER', rank:'lorekeeper', z:18.5, mark:'⌘', desc:'Chronicles, correspondence and relics. Knowledge kept under seal.'},
  {name:'The Inner Sanctum', subtitle:'OATHSWORN · LEGION', rank:'oathsworn', z:23.5, mark:'♜', desc:'The deepest chambers contain separate collections for the Chancery and the Legion.'}
];
const rankName = key => state.ranks.find(r=>r.key===key)?.name || key;
// Scenery preview of the two public branches and the independent Hidden Path.
// Production must obtain allowed collections and private text from the authenticated server.
function canEnter(required) {
  if(state.nativeLibrary)return !required||(state.nativeGrants[state.role]||['public']).includes(required.toLowerCase());
  if (!required) return true;
  const mine = state.ranks.find(r=>r.key===state.role);
  const needed = state.ranks.find(r=>r.key===required);
  if (!mine || mine.access==='none') return false;
  const hidden=['initiate','adept','devoted'];
  // Hidden Path degrees form their own hierarchy. Public office grants no initiation.
  if(hidden.includes(required))return hidden.includes(state.role)&&hidden.indexOf(state.role)>=hidden.indexOf(required);
  if(hidden.includes(state.role))return required==='companion';
  if (mine.access==='all' || mine.key===required) return true;
  const order = ['oathsworn','lorekeeper','illuminated','shieldbearer','companion'];
  if (mine.branch==='chancery' || mine.branch==='none') {
    return order.includes(mine.key) && order.includes(required) && order.indexOf(mine.key)<=order.indexOf(required);
  }
  const legion = ['silverheart','chevalier','vanguard','shieldbearer','companion'];
  return legion.includes(mine.key) && legion.includes(required) && legion.indexOf(mine.key)<=legion.indexOf(required);
}
function collectionOpen(index){return index===4?(canEnter('oathsworn')||canEnter('chevalier')):canEnter(sections[index].rank)}
function gateRequirement(index){return index===4?'Oathsworn or Chevalier':rankName(sections[index].rank)}
function sectionBooks(index) {
  if (index===null) return state.books.filter(b=>!['initiate','adept','devoted'].includes(b.minRank)||canEnter(b.minRank));
  return state.books.filter(b=> index===0 ? !b.minRank : index===4 ? ['oathsworn','silverheart','chevalier'].includes(b.minRank) : b.minRank===sections[index].rank);
}
function updateUI() {
  if(state.nativeLibrary){updateNativeUI();return;}
  const closest = sections.reduce((best,s,i)=>Math.abs(s.z-state.target)<Math.abs(sections[best].z-state.target)?i:best,0);
  state.section=closest;
  $('collections').replaceChildren(...(tileMode&&state.floor===1?[]:sections).map((s,i)=>{
    const button=document.createElement('button'); button.className='collection'+(closest===i?' active':'')+(!collectionOpen(i)?' locked':'');
    button.innerHTML=`<span class="mark" aria-hidden="true">${s.mark}</span><span class="collection-copy"><strong>${s.name}</strong><small>${i===0?'13 VOLUMES · OPEN TO ALL':s.subtitle}</small></span><span class="access-symbol" aria-hidden="true">${collectionOpen(i)?'↗':'▣'}</span>`;
    button.setAttribute('aria-label',s.name+(collectionOpen(i)?', open collection':', inspect locked gate'));
    button.addEventListener('click',()=>{state.target=s.z;updateUI();openCollection(i)});return button;
  }));
  if(tileMode&&state.floor===1&&canEnter('initiate')){
    for(const rank of ['initiate','adept','devoted']){
      if(!canEnter(rank))continue;
      const button=document.createElement('button');button.className='collection';
      const copy=document.createElement('span');copy.className='collection-copy';
      const title=document.createElement('strong');title.textContent=rankName(rank);
      const note=document.createElement('small');note.textContent='THE HIDDEN PATH · BELOW THE ARCHIVES';
      copy.append(title,note);button.append(copy);
      button.addEventListener('click',()=>openCollection(null,null,{rank,title:rankName(rank)+' · The Hidden Path'}));
      $('collections').append(button);
    }
  }
  $('light').setAttribute('aria-pressed',String(state.light));
  $('spell-status').textContent=state.light?'LIGHT IS ACTIVE':'CAST LIGHT';
  if(state.light)state.started=true;
  $('dark-message').classList.toggle('vanish',state.started);
  $('dark-message').hidden=state.started;
  $('place-label').textContent=closest===0?'THE OUTER ARCHIVE':sections[closest].name.toUpperCase();
  $('depth-label').textContent=`${closest===0?'ENTRANCE':'CHAMBER'} · ${String(closest+1).padStart(2,'0')}`;
  if(!tileMode){$('back').disabled=state.target<=1.5; $('forward').disabled=state.target>=25;}
  $('scene-note').textContent=state.light?(closest===0?'The open shelves welcome every traveller.':collectionOpen(closest)?'The iron gate yields to your rank.':'An iron gate bars the way. '+gateRequirement(closest)+' access required.'):'You stand at the threshold.';
  const left=$('shelf-left'), right=$('shelf-right');
  left.hidden=right.hidden=!state.light;
  left.textContent=closest===0?'Legends & chronicles':collectionOpen(closest)?'Enter the collection':'Inspect the iron gate';
  right.textContent=closest===0?'Poetry & tales':'View the volumes';
  $('role-note').textContent=state.role==='visitor'?'Public shelves are open to all travellers.':'Previewing '+rankName(state.role)+' gates. Private texts are not included.';
  if(tileMode)document.dispatchEvent(new Event('archive:update'));
}
function updateNativeUI(){
 $('collections').replaceChildren(...state.nativeRooms.filter(r=>!['initiate','adept','devoted'].includes(r.rank)||canEnter(r.rank)).map(room=>{
  const button=document.createElement('button');button.className='collection'+(canEnter(room.rank)?'':' locked');
  const copy=document.createElement('span');copy.className='collection-copy';
  const title=document.createElement('strong');title.textContent=room.title;
  const detail=document.createElement('small');detail.textContent=canEnter(room.rank)?`${room.volumes} VOLUMES`:`${rankName(room.rank)} · LOCKED`;
  copy.append(title,detail);button.append(copy);
  button.onclick=()=>openCollection(null,null,{rank:room.rank,title:room.title});return button;
 }));
 $('light').setAttribute('aria-pressed',String(state.light));$('spell-status').textContent=state.light?'LIGHT IS ACTIVE':'CAST LIGHT';
 $('role-note').textContent='Exploring as '+(state.role==='visitor'?'Traveller · public access':rankName(state.role))+'.';
 $('library-status').textContent=`${state.books.length} AVAILABLE VOLUMES · ${state.books.reduce((n,b)=>n+(b.entries||[]).length,0)} TEXTS`;
 $('dark-message').hidden=state.started;
 document.dispatchEvent(new Event('archive:update'));
}
function castLight(){state.light=!state.light;if(state.light){$('light-flash').classList.remove('cast');void $('light-flash').offsetWidth;$('light-flash').classList.add('cast')}updateUI()}
function walk(amount){if(tileMode){document.dispatchEvent(new CustomEvent('archive:walk',{detail:amount}));return;}state.target=Math.max(1.5,Math.min(25,state.target+amount));updateUI()}
$('light').addEventListener('click',castLight);
if(!tileMode)$('start-light').addEventListener('click',()=>{if(!state.light)castLight();$('scene').focus({preventScroll:true})});
$('forward').addEventListener('click',()=>walk(1.4));$('back').addEventListener('click',()=>walk(-1.4));
$('role').addEventListener('change',e=>{state.role=e.target.value;updateUI()});
$('catalogue').addEventListener('click',()=>openCollection(null));
$('shelf-left').addEventListener('click',()=>openCollection(state.section,'left'));$('shelf-right').addEventListener('click',()=>openCollection(state.section,'right'));
$('help-open').addEventListener('click',()=>$('help').showModal());
$('search').addEventListener('input',renderBooks);
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
document.addEventListener('keydown',e=>{
  if(tileMode||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea,button,a'))return;
  if(['w','W','ArrowUp','s','S','ArrowDown','l','L'].includes(e.key))e.preventDefault();
  if(['w','W','ArrowUp'].includes(e.key))walk(1.1);
  if(['s','S','ArrowDown'].includes(e.key))walk(-1.1);
  if(['l','L'].includes(e.key)&&!e.repeat)castLight();
});
function openCollection(index,wing=null,room=null) {
  state.collection=index;state.wing=wing;state.room=room;$('search').value='';
  const s=index===null?null:sections[index];
  $('shelf-kicker').textContent=s&&!collectionOpen(index)?'BEYOND THE IRON GATE':'THE ARGENT COLLECTION';
  $('shelf-title').textContent=index===0&&wing?(wing==='left'?'Legends & chronicles':'Poetry & tales'):s?s.name:'All volumes';
  $('shelf-description').textContent=s?s.desc+(s.rank&&!collectionOpen(index)?' This gate requires '+gateRequirement(index)+' access.':''):'Browse the public archive and the catalogue of sealed volumes.';
  if(room){
    $('shelf-title').textContent=room.title;
    $('shelf-kicker').textContent='ROOM CATALOGUE';
    $('shelf-description').textContent=state.nativeLibrary?
      (!canEnter(room.rank)?rankName(room.rank)+' access required.':'Books assigned to this room. '+(room.rank==='public'?'Open to every Traveller.':'')):
      'Volumes kept in this room. '+(room.rank?rankName(room.rank)+' collection. Private texts remain sealed in this prototype.':'Open to every traveller.');
  }
  renderBooks();$('shelf-dialog').showModal();
}
function textOnly(html){const d=new DOMParser().parseFromString(html||'','text/html');return d.body.textContent||''}
function renderBooks(){
  const q=$('search').value.toLowerCase().trim();
  const narrative=new Set(['legends-of-the-argent-gryphon','gray-butchers','the-argent-gryphon','benjen-stonehaze','chronicle-of-an-explorer-druid','hellgate-sidney-s-story']);
  const available=state.nativeLibrary?
    state.books.filter(b=>(!state.room?.rank||canEnter(state.room.rank)&&b.rooms.includes(state.room.rank))&&(!state.room?.bookIds||state.room.bookIds.includes(b.id))):
    state.room&&state.room.rank?state.books.filter(b=>state.room.rank==='warden'?b.locked:b.minRank===state.room.rank):sectionBooks(state.collection);
  const permitted=available.filter(b=>!['initiate','adept','devoted'].includes(b.minRank)||canEnter(b.minRank));
  const books=permitted.filter(b=>state.collection!==0||!state.wing||(state.wing==='left'?narrative.has(b.slug):!narrative.has(b.slug))).filter(b=>(b.name+' '+(b.entries||[]).map(e=>e.title+' '+textOnly(e.body)).join(' ')).toLowerCase().includes(q));
  $('book-grid').replaceChildren(...books.map(b=>{
    const button=document.createElement('button');button.className='book-card'+(b.locked?' sealed':'');
    const sprite=document.createElement('img');sprite.className='pixel-book';sprite.src=bookSprite(state.books.indexOf(b));sprite.alt='';
    const copy=document.createElement('span'),title=document.createElement('strong'),detail=document.createElement('small');title.textContent=b.name;
    const bookAllowed=state.nativeLibrary?b.rooms.some(canEnter):canEnter(b.minRank);
    detail.textContent=b.locked?(bookAllowed?'Members-only · text not included in this preview':rankName(b.minRank)+' · Sealed'):(b.entries.length+' '+(b.entries.length===1?'chapter':'chapters')+' · Read book');
    copy.append(title,detail);button.append(sprite,copy);button.addEventListener('click',()=>{
      if(b.locked){$('shelf-description').textContent=bookAllowed?'These shelves hold members-only books. Their texts are available in the main archive.':'This volume is sealed. '+rankName(b.minRank)+' access is required. You can preview ranks under “Explore as”.';return;}
      openBook(b);
    });return button;
  }));
  if(!books.length){const p=document.createElement('p');p.className='empty-results';p.textContent=state.nativeLibrary&&!q?'No books are assigned to this room yet.':'No volumes match your search.';$('book-grid').append(p)}
}
/* Small original pixel-art inventory books: drawn at 32×32 and scaled with nearest-neighbour.
   Inspired by the Tibia inventory reference, without relying on external image hosts. */
const covers=['#6a3430','#3b574c','#39516d','#765c31','#664b6b','#476542','#795a39'];
function bookSprite(seed){
 if(tileMode&&window.TibiaArt)return window.TibiaArt.bookURL(seed);
 const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');const r=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 // Tilted top face and stepped edges retain an inventory-sprite silhouette.
 r(4,7,21,19,'#171a15');r(6,5,19,2,'#171a15');r(25,8,2,18,'#171a15');r(6,26,19,2,'#171a15');
 r(6,8,18,17,'#b5a27a');r(7,10,17,1,'#e3d2aa');r(7,13,17,1,'#e3d2aa');r(7,22,17,1,'#7c704e');r(7,24,17,1,'#e3d2aa');
 r(5,6,19,16,covers[seed%covers.length]);r(4,8,3,15,'#35291d');r(7,7,16,1,'#ffffff22');r(7,8,1,13,'#ffffff19');r(8,20,16,2,'#141813');
 r(9,8,12,1,'#b69b5755');r(9,18,12,1,'#b69b5755');r(9,8,1,11,'#b69b5755');r(20,8,1,11,'#b69b5755');
 if(seed%3===0){r(10,7,2,13,'#bc9b4e');r(18,7,2,13,'#bc9b4e');r(11,9,1,9,'#69502d')}
 else if(seed%3===1){r(14,10,2,7,'#cfb369');r(12,12,6,2,'#cfb369');r(14,12,2,2,'#f3de98')}
 else {r(12,10,6,6,'#baa268');r(13,11,4,4,covers[seed%covers.length]);r(14,12,2,2,'#d9bd75')}
 r(22,12,4,3,'#ae8c41');r(24,13,1,1,'#f1d586');return c.toDataURL();
}
function openBook(book){if(state.nativeLibrary&&!state.books.includes(book))return;state.book=book;state.chapter=0;$('shelf-dialog').close();$('reader-book').textContent=book.name;
 $('chapters').replaceChildren(...book.entries.map((entry,i)=>{const b=document.createElement('button');b.textContent=String(i+1).padStart(2,'0')+'  '+entry.title;b.addEventListener('click',()=>{state.chapter=i;renderChapter()});return b}));
 renderChapter();$('reader').showModal();
}
// Public source HTML is treated as untrusted. Only readable formatting survives import.
function safeBody(html){
 const doc=new DOMParser().parseFromString(html||'','text/html');
 const allowed=new Set(['P','DIV','SPAN','BR','B','STRONG','I','EM','U','S','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','HR','A','FIGURE','FIGCAPTION','IMG','TABLE','THEAD','TBODY','TR','TH','TD','SUP','SUB']);
 const forbidden=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','LINK','META','SVG','MATH','TEMPLATE']);
 const safeUrl=value=>{try{const u=new URL(value,state.nativeLibrary?location.href:'https://argentgryphon.com/');return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
 function clean(parent){for(const node of [...parent.childNodes]){
  if(node.nodeType!==1)continue;
  if(forbidden.has(node.tagName)){node.remove();continue}
  clean(node);if(!allowed.has(node.tagName)){node.replaceWith(...node.childNodes);continue}
  const href=node.getAttribute('href'),src=node.getAttribute('src'),alt=node.getAttribute('alt');
  for(const attr of [...node.attributes])node.removeAttribute(attr.name);
  if(node.tagName==='A'&&href&&safeUrl(href)){node.href=safeUrl(href);node.target='_blank';node.rel='noopener noreferrer'}
  if(node.tagName==='IMG'){if(src&&safeUrl(src)){node.src=safeUrl(src);node.alt=alt||'';node.loading='lazy'}else node.remove()}
 }}clean(doc.body);const fragment=document.createDocumentFragment();fragment.append(...doc.body.childNodes);return fragment;
}
function renderChapter(){
 const book=state.book,chapter=book.entries[state.chapter];
 $('chapter-number').textContent='CHAPTER '+String(state.chapter+1).padStart(2,'0')+' / '+String(book.entries.length).padStart(2,'0');
 $('chapter-title').textContent=chapter.title;$('chapter-body').replaceChildren(safeBody(chapter.body));
 [...$('chapters').children].forEach((b,i)=>b.setAttribute('aria-current',String(i===state.chapter)));
 $('chapter-prev').disabled=state.chapter===0;$('chapter-next').disabled=state.chapter===book.entries.length-1;
 $('original-link').href='https://argentgryphon.com/library/'+encodeURIComponent(book.slug||book.id)+'/'+(state.chapter+1);
 $('reader').scrollTop=0;
}
$('chapter-prev').addEventListener('click',()=>{if(state.chapter>0){state.chapter--;renderChapter()}});
$('chapter-next').addEventListener('click',()=>{if(state.chapter<state.book.entries.length-1){state.chapter++;renderChapter()}});
$('reader-back').addEventListener('click',()=>{$('reader').close();openCollection(state.collection,state.wing,state.room)});

async function initialise(){
 try{
  const responses=await Promise.all([fetch(document.body.dataset.booksUrl||'data/library.json'),fetch('data/ranks.json')]);if(responses.some(r=>!r.ok))throw new Error('Archive files could not be loaded');
  const [books,ranks]=await Promise.all(responses.map(r=>r.json()));state.books=document.body.dataset.staticLibrary?books.filter(b=>b.rooms.includes('public')):books;state.ranks=ranks.ranks;
  for(const rank of state.ranks){const o=document.createElement('option');o.value=rank.key;o.textContent=rank.name;$('role').append(o)}
  const publicBooks=books.filter(b=>!b.locked),chapters=publicBooks.reduce((n,b)=>n+b.entries.length,0);
  $('library-status').textContent=publicBooks.length+' OPEN VOLUMES · '+chapters+' CHAPTERS · '+books.filter(b=>b.locked&&!['initiate','adept','devoted'].includes(b.minRank)).length+' SEALED VOLUMES';updateUI();
 }catch(error){$('library-status').textContent='The library is unavailable. Please reload the page.';console.error(error)}
}
updateUI();initialise();
