import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { visibleSunFraction } from './celestialPhysics.js';

// Lens response to the Sun. Visibility is the analytic fraction of the solar disc
// not hidden behind Earth (plus a thin haze margin), so the starburst flares up
// as the Sun slips over the limb — the classic orbital-sunrise frame.
const flareShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(.5, .5) }, uVis: { value: 0 }, uLimb: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uStrength: { value: 1 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `
uniform sampler2D tDiffuse;uniform vec2 uSun;uniform float uVis,uLimb,uAspect,uTime,uStrength;varying vec2 vUv;
float h(float n){return fract(sin(n)*43758.5453);}
float vn(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
vec3 ghost(vec2 uv,vec2 c,float r,vec3 tint,float soft){vec2 d=(uv-c)*vec2(uAspect,1.);float l=length(d);return tint*smoothstep(r,r*soft,l);}
void main(){
 vec3 col=texture2D(tDiffuse,vUv).rgb;
 if(uVis<=0.){gl_FragColor=vec4(col,1.);return;}
 vec2 d=(vUv-uSun)*vec2(uAspect,1.);float r=length(d);float a=atan(d.y,d.x);
 float v=uVis*uStrength;
 // Core glare and wide veiling glow.
 vec3 glare=vec3(1.,.93,.82)*(exp(-r*70.)*2.6+exp(-r*14.)*.22+exp(-r*3.)*.035);
 // Diffraction starburst: sharpens and brightens as the disc is clipped by the limb.
 float spikes=pow(abs(cos(a*3.)),60.)+pow(abs(cos(a*3.+1.0472*.5)),90.)*.6;
 float fine=vn(a*38.+uTime*.05)*vn(a*71.-uTime*.03);
 float burst=(spikes*.8+pow(fine,3.)*.4)*exp(-r*(11.-uLimb*5.))*(.18+uLimb*.9);
 // Anamorphic streak.
 float streak=exp(-abs(d.y)*320.)*exp(-abs(d.x)*3.2)*.3;
 vec3 flare=glare+vec3(1.,.9,.75)*burst+vec3(.55,.75,1.)*streak;
 // Ghosts reflected through the optical centre.
 vec2 axis=vec2(.5)-uSun;
 flare+=ghost(vUv,uSun+axis*.55,.035,vec3(.06,.12,.09),.2);
 flare+=ghost(vUv,uSun+axis*1.25,.07,vec3(.035,.02,.05),.55);
 flare+=ghost(vUv,uSun+axis*1.6,.018,vec3(.12,.1,.06),.1);
 flare+=ghost(vUv,uSun+axis*2.1,.12,vec3(.03,.06,.08),.8);
 vec2 hd=(vUv-(uSun+axis*1.9))*vec2(uAspect,1.);float halo=exp(-pow((length(hd)-.28)/.012,2.))*.025;
 flare+=vec3(.3,.6,1.)*halo*vec3(1.,.8,.9);
 gl_FragColor=vec4(col+flare*v,1.);
}`,
};
const filmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: .022 }, uVignette: { value: .38 }, uAberration: { value: .00019 }, uPalantir: { value: 0 } },
  vertexShader: flareShader.vertexShader,
  fragmentShader: `
uniform sampler2D tDiffuse;uniform float uTime,uGrain,uVignette,uAberration,uPalantir;varying vec2 vUv;
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uTime*7.13)*43758.5453);}
void main(){
 vec2 c=vUv-.5;float r2=dot(c,c);
 vec2 off=c*r2*uAberration*18.;
 vec3 col=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
 col*=1.-uVignette*smoothstep(.12,.7,r2*2.2);
 float g=rnd(vUv*vec2(1731.,977.))-.5;col+=g*uGrain*(1.-dot(col,vec3(.33))*.6);
 if(uPalantir>0.){
  // Scrying glass: volcanic amber tint, scanlines and a slow sweeping refresh band.
  float lum=dot(col,vec3(.3,.59,.11));vec3 tint=mix(col,vec3(1.,.72,.42)*lum*1.18+col*.35,uPalantir*.34);
  float scan=.93+.07*sin(vUv.y*900.);float sweep=exp(-pow(fract(vUv.y-uTime*.07)-.5,2.)*900.)*.06;
  col=mix(col,tint*scan+vec3(1.,.55,.22)*sweep,uPalantir);
 }
 gl_FragColor=vec4(col,1.);
}`,
};

export class CinemaFX {
  constructor(composer, camera, globe, { insertAt }) {
    this.camera = camera; this.globe = globe; this.enabled = true;
    this.flare = new ShaderPass(flareShader); this.film = new ShaderPass(filmShader);
    composer.insertPass(this.flare, insertAt); composer.addPass(this.film);
    this._sun = new THREE.Vector3(); this._p = new THREE.Vector3();
  }
  update(elapsed, palantir = 0) {
    const u = this.flare.uniforms, cam = this.camera.position;
    this.film.uniforms.uTime.value = elapsed; u.uTime.value = elapsed; this.film.uniforms.uPalantir.value = palantir;
    u.uAspect.value = innerWidth / innerHeight;
    const sun = this.globe.sunMesh.getWorldPosition(this._sun);
    const p = this._p.copy(sun).project(this.camera);
    const onScreen = p.z < 1 && Math.abs(p.x) < 1.4 && Math.abs(p.y) < 1.4;
    let vis = 0, limb = 0;
    if (this.enabled && onScreen) {
      const rel = sun.clone().sub(cam), earth = cam.clone().negate();
      vis = visibleSunFraction(rel.toArray(), earth.toArray(), 1.012);
      // How close the Sun sits to the limb: drives the starburst.
      limb = vis > 0 && vis < 1 ? 1 - Math.abs(vis - .5) * 2 : 0;
      if (vis >= 1) {
        const angle = rel.angleTo(earth), limbAngle = Math.asin(Math.min(1, 1.02 / earth.length()));
        limb = Math.max(0, 1 - (angle - limbAngle) / .06);
      }
      vis *= THREE.MathUtils.smoothstep(1.4 - Math.max(Math.abs(p.x), Math.abs(p.y)), 0, .4);
    }
    u.uVis.value += (vis - u.uVis.value) * .35; u.uLimb.value += (limb - u.uLimb.value) * .2;
    u.uSun.value.set(p.x * .5 + .5, p.y * .5 + .5);
    this.flare.enabled = u.uVis.value > .002;
  }
}
