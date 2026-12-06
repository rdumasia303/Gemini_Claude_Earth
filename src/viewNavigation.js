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
