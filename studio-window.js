'use strict';
(()=>{
 const experience=document.getElementById('experience'),main=document.querySelector('main');
 const slider=document.getElementById('window-size'),output=document.getElementById('window-dimensions'),fit=document.getElementById('window-fit');
 const viewport=experience.querySelector('.viewport'),controls=experience.querySelector('.control-bar');
 const storageKey='argent-studio-window-size';
 let preference={mode:'manual',size:608},scheduled=false;
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved&&['fit','manual'].includes(saved.mode)&&Number.isFinite(saved.size))preference={mode:saved.mode,size:Math.max(160,Math.min(1200,saved.size))};
 }catch{}
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(preference));}catch{}}
 function panelHeight(){experience.style.setProperty('--library-panel-height',(viewport.getBoundingClientRect().height+controls.getBoundingClientRect().height)+'px');}
 function apply(){
  scheduled=false;
  const style=getComputedStyle(main),content=main.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const mobile=matchMedia('(max-width:740px)').matches;
  const available=Math.max(160,Math.floor((content-(mobile?2:282))/16)*16);
  const maximum=Math.min(1200,available),minimum=Math.min(320,maximum);
  const fitting=mobile?maximum:Math.floor(Math.max(minimum,innerHeight-experience.offsetTop-160-24)/16)*16;
  const size=Math.max(minimum,Math.min(maximum,preference.mode==='fit'?fitting:preference.size));
  slider.min=String(minimum);slider.max=String(maximum);slider.value=String(size);
  slider.setAttribute('aria-valuetext',`${size} × ${size} pixels`);
  output.value=`${size} × ${size}`;fit.setAttribute('aria-pressed',String(preference.mode==='fit'));
  experience.style.setProperty('--studio-game-size',size+'px');
  panelHeight();
 }
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(apply);}}
 slider.addEventListener('input',()=>{preference={mode:'manual',size:Number(slider.value)};save();apply();});
 fit.addEventListener('click',()=>{preference.mode='fit';save();apply();});
 addEventListener('resize',schedule);
 new ResizeObserver(panelHeight).observe(controls);
 apply();
})();
