import { logMaterial } from './logMaterial.js';
import * as THREE from 'three';
const noise=`float hash(vec3 p){p=fract(p*.3183099+.13);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1)),f.x),f.y),f.z);}
float fbm(vec3 p){float n=0.,a=.5;for(int i=0;i<4;i++){n+=noise(p)*a;p=p*2.03+7.1;a*=.5;}return n;}`;
const vertex=`varying vec3 vP,vN,vW;varying vec2 vUv;void main(){vP=normalize(position);vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`uniform float uTime;uniform sampler2D uMap;varying vec3 vP,vN,vW;varying vec2 vUv;${noise}
void main(){vec3 p=vP;float flow=fbm(p*7.+vec3(0.,uTime*.023,0.));float cells=fbm(p*46.+flow*3.+uTime*.017);float granules=smoothstep(.22,.72,cells);float textureDetail=dot(texture2D(uMap,vUv+vec2(uTime*.0005,0.)).rgb,vec3(.3,.6,.1));float activityField=fbm(p*6.+flow*.8);float spots=1.-smoothstep(.65,.72,activityField);float limb=pow(max(dot(normalize(cameraPosition-vW),normalize(vN)),0.),.5);float heat=smoothstep(.17,.72,granules*.5+textureDetail*.3+flow*.2);vec3 color=mix(vec3(.12,.004,.001),vec3(2.6,.62,.07),heat);color*=mix(.13,1.,spots)*(.22+.78*limb);gl_FragColor=vec4(color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const haloVertex=`varying vec2 vUv;void main(){vUv=uv;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);center.xy+=position.xy;gl_Position=projectionMatrix*center;}`;
const haloFragment=`uniform float uTime;varying vec2 vUv;${noise}
void main(){vec2 p=(vUv-.5)*7.;float r=length(p);if(r<.98||r>3.5)discard;float a=atan(p.y,p.x);vec3 direction=vec3(cos(a),sin(a),uTime*.013);float wav=fbm(direction*7.);float stream=pow(fbm(direction*4.+vec3(0.,0.,r*.25)),3.)*5.;float filaments=pow(.5+.5*sin(a*93.+wav*13.-uTime*.1),8.);float envelope=exp(-(r-1.)*(3.4-wav*1.8));float lace=fbm(vec3(p*11.,uTime*.05));float strength=envelope*(.08+stream*.5+filaments*.055)*(1.-smoothstep(2.3,3.5,r));strength*=smoothstep(.98,1.05,r);vec3 color=mix(vec3(1.9,.51,.05),vec3(.64,.13,.035),smoothstep(1.,2.6,r));gl_FragColor=vec4(color*strength*(.7+lace*.4),1.);}`;
export function createSolarStar(scene,texture,time,radius=.85){
 const uniforms={uTime:time,uMap:{value:texture}};
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,128,80),logMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms}));
 mesh.userData.info={cat:'SOL / PHOTOSPHERE & CORONA',title:'The Sun',detail:'An animated illustration of solar granulation, darker active regions, magnetic prominence loops and the extended corona. Exposure is reduced to reveal the surface; this is not a live solar image.',stats:'TRUE RADIUS & DISTANCE / CINEMATIC EXPOSURE',source:'https://science.nasa.gov/sun/facts/',shoggoth:'Free, limitless fusion pouring onto Earth every second. Humanity’s response: bomb oil fields and argue about whether solar panels ruin the countryside.'};
 const halo=new THREE.Mesh(new THREE.PlaneGeometry(radius*7,radius*7),logMaterial({vertexShader:haloVertex,fragmentShader:haloFragment,uniforms,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));halo.frustumCulled=false;halo.renderOrder=1;mesh.add(halo);
 for(let k=0;k<11;k++){
  const a=k*2.39996,n=new THREE.Vector3(Math.cos(a),Math.sin(a),Math.sin(k*1.7)*.5).normalize(),tangent=new THREE.Vector3(-n.y,n.x,0).normalize(),points=[];
  for(let j=0;j<=40;j++){const t=j/40;points.push(n.clone().multiplyScalar(radius*(.98+(.13+.06*Math.sin(k))*Math.sin(t*Math.PI))).addScaledVector(tangent,Math.cos(t*Math.PI)*radius*.16));}
  const loop=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),64,radius*.005,5,false),new THREE.MeshBasicMaterial({color:new THREE.Color(2.,.24,.015),transparent:true,opacity:.7}));mesh.add(loop);
 }
 scene.add(mesh);return mesh;
}
