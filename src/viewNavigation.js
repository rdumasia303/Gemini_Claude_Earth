// Keep locators apart without changing the physical scale of their bodies.
export function placeLabel(x,y,width,height,occupied,bounds){
 for(const dy of [0,-24,24,-48,48,-72,72]){
  const box={x:x-width/2,y:y+dy-height,width,height};
  if(box.x<bounds.left||box.y<bounds.top||box.x+width>bounds.right||box.y+height>bounds.bottom)continue;
  if(occupied.some(b=>box.x<b.x+b.width+5&&box.x+width+5>b.x&&box.y<b.y+b.height+5&&box.y+height+5>b.y))continue;
  occupied.push(box);return box;
 }
 return null;
}
export const GENTLE_DAYS_PER_SECOND=.005;

// Layout is in CSS pixels. The camera and projected labels use the same stage,
// whether the filmstrip is expanded, collapsed, or wrapped on a phone.
export function orbitFrame(w, h, top, bottom, terminalHeight) {
 const portrait = w <= 760 && h >= w;
 const gap = bottom - top;
 // Leave room for two lines of the fluid portrait headline and the halo.
 const headline = Math.min(w*.0735, h*.041);
 const start = top + (h <= 780 ? 80 : Math.max(116, headline*2.1+56));
 const end = bottom - terminalHeight - 50;
 const x = portrait ? w*.456 : w*(w < 1020 ? .632 : .615);
 const y = portrait ? (start+end)/2 : top+gap*.5;
 const size = portrait
  ? Math.min(w*.77, Math.max(130, end-start))
  : Math.min(gap*.876, w*(w < 1150 ? .435 : .51));
 const labelBounds = {
  left: portrait ? 8 : w*.37, right: w-(portrait ? 58 : Math.max(84,w*.095)),
  top: portrait ? start : top+14, bottom: portrait ? end-8 : bottom-68
 };
 return { w, h, x, y, size, labelBounds };
}

// City dots must stay on the geographic point, so omit a crowded label
// instead of moving it to another location. Higher tiers are placed first.
export function placeCity(x, y, name, occupied, bounds) {
 const width = name.length*7+19, height = 23;
 if (x<bounds.left || y<bounds.top || x+width>bounds.right || y+height>bounds.bottom) return false;
 if (occupied.some(b=>x<b.right && x+width>b.left && y<b.bottom && y+height>b.top)) return false;
 occupied.push({left:x, top:y, right:x+width, bottom:y+height});
 return true;
}
