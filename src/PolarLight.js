import { logMaterial } from './logMaterial.js';
import * as THREE from 'three';
import { LITE_GRAPHICS } from './textureCache.js';

// Auroral curtains, ray-marched through a shell in the Earth's geographic frame.
// Where the aurora sits comes from NOAA SWPC's OVATION nowcast when it loads
// (a 1° probability grid); otherwise a Kp-sized statistical oval around the
// geomagnetic pole stands in. Within that band the structure is illustrative:
// folded sheets along magnetic latitude, vertical rays, a sharp green lower
// border near 100 km and faint red oxygen emission above it (heights exaggerated).
const STEPS = LITE_GRAPHICS ? 28 : 64;
const vertexShader = `
varying vec3 vLocal;
void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragmentShader = `
uniform vec3 uCameraLocal,uSunLocal,uMagN;
uniform sampler2D uNoise,uOval;
uniform float uTime,uPower,uHasOval,uKp;
varying vec3 vLocal;
#define INNER 1.012
#define OUTER 1.125
vec2 sphere(vec3 o,vec3 d,float r){float b=dot(o,d),q=b*b-dot(o,o)+r*r;return q<0.?vec2(1e4,-1e4):vec2(-b-sqrt(q),-b+sqrt(q));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNoise,(i+f+.5)/256.).r;}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.07+17.)*.28+noise(p*4.13-9.)*.17;}
float band(vec3 n){
 if(uHasOval>.5){
  float lat=asin(clamp(n.y,-1.,1.)),lon=atan(-n.z,n.x);
  float v=texture2D(uOval,vec2(fract(lon/6.2831853),(lat/3.1415927+.5)*(180./181.)+.5/181.)).r;
  return clamp(v*3.2,0.,1.6);
 }
 float ml=abs(asin(clamp(dot(n,uMagN),-1.,1.)));
 float c=radians(68.-uKp*1.6),w=radians(2.6+uKp*.55);
 return exp(-pow((ml-c)/w,2.))*(.55+uKp*.12);
}
vec3 emission(vec3 p,vec3 e1,vec3 e2){
 float r=length(p);vec3 n=p/r;float h=r-1.;
 float night=1.-smoothstep(-.18,.22,dot(n,uSunLocal));
 if(night<.01)return vec3(0.);
 float b=band(n);if(b<.015)return vec3(0.);
 float mlat=asin(clamp(dot(n,uMagN),-1.,1.));
 float mlon=atan(dot(n,e2),dot(n,e1));
 float t=uTime;
 // Large meanders and small kinks along the oval; a slow westward drift.
 vec2 lonCoord=vec2(cos(mlon),sin(mlon));
 float meander=fbm(lonCoord*3.2+vec2(t*.021,-t*.013))*2.-1.;
 float kink=noise(lonCoord*18.+vec2(t*.09,t*.05))-.5;
 float deg=abs(mlat)*57.2958;
 // A few discrete arcs: parallel folds ~5° apart, each lit only along stretches.
 float fold=deg*1.2+meander*3.2+kink*1.4;
 float id=floor(fold/6.2831853+.5);
 float sheet=pow(.5+.5*cos(fold),14.);
 float arcOn=smoothstep(.42,.78,fbm(lonCoord*2.3+vec2(id*3.7,id*1.9)+vec2(t*.012,0.)));
 sheet*=arcOn;
 // Vertical rays: brightness varies along the curtain but not with height.
 float rays=noise(lonCoord*150.+vec2(t*.3,-t*.2)+fold*.7);
 rays=.3+1.2*rays*rays;
 float pulse=.7+.3*sin(t*.8+mlon*9.+meander*5.);
 float base=.019+.004*meander;float x=h-base;
 float lower=smoothstep(-.002,.0012,x);
 float green=lower*exp(-max(x,0.)/.021);
 float red=smoothstep(.018,.045,x)*exp(-max(x-.045,0.)/.035)*.16;
 float fringe=lower*(1.-smoothstep(0.,.003,x))*.45;
 float structure=sheet*rays*pulse;
 float glow=.05*green*arcOn;
 vec3 c=vec3(.16,1.,.36)*green*structure*1.6+vec3(.95,.12,.35)*red*(structure+.04)+vec3(1.,.25,.7)*fringe*structure+vec3(.1,.8,.4)*glow;
 return c*b*night;
}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 vec3 ray=normalize(vLocal-uCameraLocal);vec2 outer=sphere(uCameraLocal,ray,OUTER);
 float near=max(outer.x,0.),far=outer.y;vec2 ground=sphere(uCameraLocal,ray,INNER);
 if(ground.x>0.)far=min(far,ground.x);if(far<=near)discard;
 vec3 e1=normalize(cross(uMagN,vec3(0.,0.,1.))),e2=cross(uMagN,e1);
 float stepSize=(far-near)/${STEPS}.;vec3 light=vec3(0.);float j=ign(gl_FragCoord.xy);
 for(int i=0;i<${STEPS};i++){
  vec3 p=uCameraLocal+ray*(near+(float(i)+j)*stepSize);
  light+=emission(p,e1,e2)*stepSize;
 }
 light*=uPower*19.;
 gl_FragColor=vec4(light,1.);
}`;

export function createPolarLight(scene, shared) {
  const size=256, data=new Uint8Array(size*size*4);
  let seed=39173;
  for(let i=0;i<size*size;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const x=(seed>>>24);data.set([x,x,x,255],i*4);}
  const noise=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;noise.minFilter=noise.magFilter=THREE.LinearFilter;noise.needsUpdate=true;
  const oval=new THREE.DataTexture(new Uint8Array(360*181*4),360,181,THREE.RGBAFormat);
  oval.wrapS=THREE.RepeatWrapping;oval.minFilter=oval.magFilter=THREE.LinearFilter;oval.needsUpdate=true;
  // IGRF geomagnetic north pole (~2025): 80.8°N, 72.6°W, in the globe's frame.
  const mlat=THREE.MathUtils.degToRad(80.8),mlon=THREE.MathUtils.degToRad(-72.6);
  const magN=new THREE.Vector3(Math.cos(mlat)*Math.cos(mlon),Math.sin(mlat),-Math.cos(mlat)*Math.sin(mlon));
  const uniforms={uCameraLocal:{value:new THREE.Vector3()},uSunLocal:{value:new THREE.Vector3()},uMagN:{value:magN},uNoise:{value:noise},uOval:{value:oval},uHasOval:{value:0},uKp:{value:3},uTime:{value:0},uPower:shared.uAuroraPower};
  const material=logMaterial({vertexShader,fragmentShader,uniforms,side:THREE.BackSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false});
  const volume=new THREE.Mesh(new THREE.SphereGeometry(1.13,80,48),material);
  volume.renderOrder=4;volume.frustumCulled=false;
  const inverse=new THREE.Matrix4();
  volume.onBeforeRender=(_renderer,_scene,camera)=>{
    uniforms.uTime.value=matchMedia('(prefers-reduced-motion: reduce)').matches?0:shared.uTime.value;
    inverse.copy(volume.matrixWorld).invert();
    uniforms.uCameraLocal.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    uniforms.uSunLocal.value.copy(shared.uSunDir.value).transformDirection(inverse);
  };
  volume.userData.live=null;
  // OVATION grid: [lon 0..359, lat -90..90, probability %]. One texel per degree.
  volume.setOvation=(coordinates,meta)=>{
    const px=oval.image.data;px.fill(0);
    for(const [lon,lat,v] of coordinates){const x=((Math.round(lon)%360)+360)%360,y=Math.round(lat)+90;if(y<0||y>180)continue;const i=(y*360+x)*4;px[i]=px[i+1]=px[i+2]=Math.min(255,v*2.55);px[i+3]=255;}
    oval.needsUpdate=true;uniforms.uHasOval.value=1;volume.userData.live=meta;
  };
  volume.setKp=kp=>{uniforms.uKp.value=kp;};
  scene.add(volume);return volume;
}
