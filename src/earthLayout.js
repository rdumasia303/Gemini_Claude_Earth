import './earth-layout.css';
// The Earth view used hand-tuned absolute offsets per panel, so any viewport the
// numbers were not tuned for stacked two panels on top of each other. Group them
// into four flowing regions instead: panels sit in a column, and a short viewport
// scrolls its rail rather than overlapping. Below 900px the regions collapse to
// display:contents and the mobile deck keeps its own layout.
const REGIONS=[
 ['earth-rail left',['.planet-heading','.launch-expeditions','.earth-scenes','.earth-neighbours','.celestial-controls']],
 ['earth-stage top cinema-keep',['.view-tools']],
 ['earth-stage bottom',['#ground-descend','#earth-shot-caption','.spectral-controls','.evidence-button']],
 ['earth-rail right',['.hud-ticker','.live-deck','.earth-lab','#shoggoth-terminal','.hud-iss','.hud-coords','.hud-stats']],
];
export function initEarthLayout(){
 const hud=document.getElementById('hud');if(!hud)return;
 const media=matchMedia('(min-width: 901px)');
 const regions=REGIONS.map(([className,selectors])=>{
  const region=document.createElement('div');region.className=className;hud.append(region);return {region,selectors};
 });
 const adapt=()=>{
  if(!media.matches)return;
  for(const {region,selectors} of regions)for(const selector of selectors){
   const el=hud.querySelector(selector);
   // The mobile deck and the director own their copies until the layout is wide
   // again; they hand each panel back to the marker they parked in this region.
   if(!el||el.parentElement===region||el.closest('.mobile-pane,#earth-mobile-tools'))continue;
   if(el.previousSibling?.nodeType===Node.COMMENT_NODE)region.append(el.previousSibling);
   region.append(el);
  }
 };
 adapt();
 // Runs before the mobile deck's own handler, which then restores its panels to
 // the anchors sitting inside these regions.
 window.addEventListener('resize',adapt);
}
