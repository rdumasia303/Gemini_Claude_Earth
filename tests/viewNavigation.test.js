import test from 'node:test';
import assert from 'node:assert/strict';
import {placeLabel,GENTLE_DAYS_PER_SECOND} from '../src/viewNavigation.js';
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
