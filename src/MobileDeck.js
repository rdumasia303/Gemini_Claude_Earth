import './mobile-deck.css';

// Move existing controls, preserving their handlers and each view's query scope.
// Desktop anchors restore the original layouts when the breakpoint changes.
export function initMobileDeck(){
 const media=matchMedia('(max-width: 900px)'),decks=[];
 const configs=[
  {mode:'earth',root:'#hud',groups:[['.live-deck','.earth-neighbours'],['#earth-mobile-tools','.celestial-controls','.view-tools','.hud-ticker'],['#earth-shot-caption']],title:()=>document.querySelector('#earth-shot-caption strong')?.textContent||'Earth',mirror:{source:'#shoggoth-text',next:'#next-thought'}},
  {mode:'solar',root:'#solar-view',groups:[['.solar-footer','.solar-actions'],['.solar-explore','.solar-time'],['#planet-dossier']]},
  {mode:'surface',root:'#surface-view',groups:[['.city-search-wrap','.surface-footer'],['.city-mode-controls'],['.city-intel']]},
 ];
 function mount(config){
  const root=document.querySelector(config.root);if(!root||root.dataset.mobileDeck||!root.querySelector(config.groups[0][0]))return;
  root.dataset.mobileDeck='ready';const deck=document.createElement('div');deck.className='mobile-deck';deck.dataset.mode=config.mode;
  deck.innerHTML=`<button class="mobile-scrim" aria-label="Close panel" hidden></button><section class="mobile-sheet" hidden><header><strong></strong><button aria-label="Close panel">×</button></header><div class="mobile-sheet-scroll"></div><p class="mobile-desktop-note">Best viewed on desktop — the full instrument deck needs a wider screen.</p></section><nav class="mobile-tabs" aria-label="${config.mode} navigation">${['Explore','Controls','Details'].map((name,i)=>`<button data-pane="${i}" aria-expanded="false">${name}</button>`).join('')}</nav>`;
  const content=deck.querySelector('.mobile-sheet-scroll'),sheet=deck.querySelector('.mobile-sheet'),scrim=deck.querySelector('.mobile-scrim'),tabs=[...deck.querySelectorAll('[data-pane]')];
  const groups=config.groups.map((selectors,i)=>{const pane=document.createElement('div');pane.className='mobile-pane';pane.id=`mobile-${config.mode}-${i}`;pane.hidden=true;content.append(pane);tabs[i].setAttribute('aria-controls',pane.id);return {pane,items:selectors.map(selector=>{const el=root.querySelector(selector);if(!el)return null;const anchor=document.createComment('desktop layout');el.before(anchor);return {el,anchor};}).filter(Boolean)};});
  root.append(deck);let open=-1;
  const close=()=>{open=-1;deck.classList.remove('sheet-open');sheet.hidden=scrim.hidden=true;tabs.forEach(b=>b.setAttribute('aria-expanded','false'));};
  const show=i=>{if(open===i){close();return;}open=i;deck.classList.add('sheet-open');sheet.hidden=scrim.hidden=false;sheet.querySelector('strong').textContent=tabs[i].textContent;sheet.setAttribute('aria-label',tabs[i].textContent);groups.forEach((g,j)=>g.pane.hidden=j!==i);tabs.forEach((b,j)=>b.setAttribute('aria-expanded',String(i===j)));content.scrollTop=0;};
  tabs.forEach((b,i)=>b.onclick=()=>show(i));scrim.onclick=close;sheet.querySelector('header button').onclick=()=>{const tab=tabs[open];close();tab?.focus();};
  root.addEventListener('click',e=>{if(!media.matches)return;if(e.target.closest('[data-neighbour],[data-planet],[data-destination],[data-earth-shot],.nearby-place,#city-measure,#city-orbit,#neighbour-details,#solar-inner,#solar-overview,#solar-compare,#solar-return,#city-return'))close();});
  root.addEventListener('change',e=>{if(media.matches&&e.target.matches('#solar-moons,.neighbour-actions select,#volcano-select,#craft-select'))close();});
  const adapt=()=>{close();for(const {pane,items} of groups)for(const {el,anchor} of items){if(media.matches){if(el.parentElement!==pane)pane.append(el);}else if(el.previousSibling!==anchor)anchor.after(el);}};
  if(config.title){const title=document.createElement('div');title.className='mobile-context';deck.append(title);const update=()=>title.textContent=config.title();new MutationObserver(update).observe(document.querySelector('#earth-shot-caption'),{childList:true,subtree:true});update();}
  // The auditor never goes quiet on a phone: its live line stays on the globe in
  // full, and a tap asks for the next paradox.
  if(config.mirror){
   const source=document.querySelector(config.mirror.source);
   if(source){
    const line=document.createElement('button');line.className='mobile-shoggoth';line.setAttribute('aria-label','Another Shoggoth paradox');line.onclick=()=>document.querySelector(config.mirror.next)?.click();deck.append(line);
    let frame=0;const sync=()=>{frame=0;line.textContent=source.textContent;};
    new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(sync);}).observe(source,{childList:true,subtree:true,characterData:true});sync();
   }
  }
  decks.push({adapt,close,isOpen:()=>open>=0});adapt();
 }
 for(const config of configs){mount(config);const root=document.querySelector(config.root);if(root)new MutationObserver(()=>mount(config)).observe(root,{childList:true});}
 // Existing Earth controls also respond to resize; run after their layout handler.
 window.addEventListener('resize',()=>decks.forEach(d=>d.adapt()));
 document.addEventListener('click',e=>{if(e.target.closest('[data-world-mode]'))decks.forEach(d=>d.close());});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&media.matches&&decks.some(d=>d.isOpen())){e.stopPropagation();e.preventDefault();decks.forEach(d=>d.close());}});
}
