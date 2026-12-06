import test from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';

// The lite tier only exists on phones, so a missing or oversized variant would
// never show up in desktop testing — it would just 404 on the device.
const load=async lite=>{
 globalThis.matchMedia=query=>({matches:lite&&query==='(max-width: 900px)'});
 return import('../src/textureCache.js?tier='+(lite?'lite':'full'));
};
const size=name=>statSync(new URL('../public/textures/'+name,import.meta.url)).size;

test('every lite texture variant exists and is smaller than the full one',async()=>{
 const {LITE_VARIANTS,LITE_GRAPHICS,textureFile}=await load(true);
 assert.equal(LITE_GRAPHICS,true);
 for(const [full,lite] of Object.entries(LITE_VARIANTS)){
  assert.equal(textureFile(full),lite);
  assert.ok(size(lite)<size(full),`${lite} should weigh less than ${full}`);
 }
});

test('wide screens keep the full-resolution set',async()=>{
 const {LITE_VARIANTS,LITE_GRAPHICS,textureFile}=await load(false);
 assert.equal(LITE_GRAPHICS,false);
 for(const full of Object.keys(LITE_VARIANTS))assert.equal(textureFile(full),full);
 assert.equal(textureFile('mars_2k.jpg'),'mars_2k.jpg');
});
