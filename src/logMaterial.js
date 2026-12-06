import * as THREE from 'three';
// Custom shaders need the same logarithmic depth transform as built-in materials.
export function logMaterial(options){
 // <logdepthbuf_vertex> calls isPerspectiveMatrix(), which is declared in <common>.
 const prelude=kind=>kind==='vertex'?'#include <common>\n':'';
 const inject=(source,kind)=>{if(source.includes('logdepthbuf_pars_'))return source;const i=source.lastIndexOf('}');return prelude(kind)+`#include <logdepthbuf_pars_${kind}>\n`+source.slice(0,i)+`\n#include <logdepthbuf_${kind}>\n`+source.slice(i);};
 return new THREE.ShaderMaterial({...options,vertexShader:inject(options.vertexShader,'vertex'),fragmentShader:inject(options.fragmentShader,'fragment')});
}
