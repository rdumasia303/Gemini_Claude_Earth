import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitFrame,placeCity,placeLabel,GENTLE_DAYS_PER_SECOND} from '../src/viewNavigation.js';
import {ROTATION_DAYS} from '../src/celestialPhysics.js';
const bounds={left:0,top:0,right:400,bottom:400};
test('clustered locators occupy separate, bounded rectangles',()=>{
 const occupied=[];
 for(let i=0;i<10;i++)placeLabel(200,200,85,28,occupied,bounds);
 assert.ok(occupied.length>1);
 for(const a of occupied){assert.ok(a.y>=0&&a.y+a.height<=400);for(const b of occupied)if(a!==b)assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);}
});
test('locators outside the viewing area are omitted',()=>{
 assert.equal(placeLabel(-100,200,85,28,[],bounds),null);
 assert.equal(placeLabel(200,600,85,28,[],bounds),null);
});
test('gentle playback takes over a minute even for the fastest planet rotation',()=>{
 for(const days of Object.values(ROTATION_DAYS))assert.ok(Math.abs(days)/GENTLE_DAYS_PER_SECOND>60);
});

test('a phone globe fits between its headline and audit',()=>{
 for(const [w,h,deck,card] of [[360,740,601,142],[390,844,697,153],[430,932,785,153]]){
  const {y,size}=orbitFrame(w,h,94,deck,card);
  assert.ok(y-size/2>=94+(h<=780?76:108));
  assert.ok(y+size/2<=deck-card-50);
 }
});
test('collapsing the filmstrip uses the released vertical space',()=>{
 const normal=orbitFrame(1440,900,72,690,203),large=orbitFrame(1440,900,72,795,203);
 assert.ok(large.size>normal.size);
 assert.ok(large.y>normal.y);
 assert.equal(large.x,normal.x);
});
test('the taller tablet headline clears the outer glow',()=>{
 const {y,size}=orbitFrame(760,1024,94,877,165);
 assert.ok(y-size*.55>215);
});
test('city dots keep their projected position and do not overlap or cross the edges',()=>{
 const taken=[];
 assert.ok(placeCity(100,120,'Oslo',taken,bounds));
 assert.equal(placeCity(125,130,'Bergen',taken,bounds),false);
 assert.equal(placeCity(390,100,'New York',taken,bounds),false);
 assert.ok(placeCity(110,160,'Hamburg',taken,bounds));
 assert.equal(taken.length,2);
});
