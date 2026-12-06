import * as THREE from 'three';
// Phones cannot hold the 8K set: four 8192×4096 maps alone cost roughly 700 MB of
// GPU memory with mipmaps, which loses the WebGL context the moment the solar
// atlas asks for its own textures. Small screens get the reduced set instead, and
// every view shares one upload per file rather than loading a private copy.
export const LITE_VARIANTS={
 'earth_day_8k.jpg':'earth_day_4k.jpg','earth_night_8k.jpg':'earth_night_4k.jpg',
 'earth_clouds_8k.jpg':'earth_clouds.jpg','milkyway_8k.jpg':'milkyway_2k.jpg',
 'moon_8k.jpg':'moon_2k.jpg','sun_8k.jpg':'sun_2k.jpg',
};
const query=q=>typeof matchMedia==='function'&&matchMedia(q).matches;
export const LITE_GRAPHICS=query('(max-width: 900px)')||(query('(pointer: coarse)')&&query('(max-width: 1400px)'))||(navigator.deviceMemory||8)<=4;
export function textureFile(name){return LITE_GRAPHICS&&LITE_VARIANTS[name]?LITE_VARIANTS[name]:name;}
export function textureURL(name){return `${import.meta.env.BASE_URL}textures/${textureFile(name)}`;}

const loader=new THREE.TextureLoader(),cache=new Map();
// One GPU upload per file, shared by the globe, the neighbourhood and the atlas.
export function sharedTexture(name,onError){
 const file=textureFile(name),cached=cache.get(file);if(cached)return cached;
 const texture=loader.load(textureURL(name),undefined,undefined,error=>onError?.(error));
 texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;cache.set(file,texture);return texture;
}
export function shareTexture(name,texture){if(texture)cache.set(textureFile(name),texture);return texture;}
export async function loadSharedTexture(name,fallback){
 const file=textureFile(name),cached=cache.get(file);if(cached)return cached;
 const texture=await loader.loadAsync(textureURL(name)).catch(error=>{if(!fallback)throw error;return loadSharedTexture(fallback);});
 cache.set(file,texture);return texture;
}
