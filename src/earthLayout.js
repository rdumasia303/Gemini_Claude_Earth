import './earth-layout.css';
// Group desktop HUD panels into four clean regions so Earth breathes in the centre,
// the Shoggoth audit dock owns the bottom stage, and the side rails stay uncluttered.
const REGIONS=[
 ['earth-rail left',['.planet-heading','.earth-scenes','.earth-neighbours','.celestial-controls']],
 ['earth-stage top cinema-keep',['.view-tools']],
 ['earth-stage bottom',['#ground-descend','#earth-shot-caption','#shoggoth-terminal','.spectral-controls']],
 ['earth-rail right',['.hud-ticker','.live-deck','#layer-panel','.earth-lab','.hud-iss','.hud-coords','.hud-stats']],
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
   if(!el||el.parentElement===region||el.closest('.mobile-pane,#earth-mobile-tools'))continue;
   if(el.previousSibling?.nodeType===Node.COMMENT_NODE)region.append(el.previousSibling);
   region.append(el);
  }
 };
 adapt();
 window.addEventListener('resize',adapt);
}
