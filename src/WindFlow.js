import * as THREE from 'three';
import { logMaterial } from './logMaterial.js';
import { LITE_GRAPHICS } from './textureCache.js';

// Surface-wind streamlines. Particle positions (longitude, latitude as 0..1) live in
// a float texture advanced on the GPU through the Open-Meteo 10 m wind grid; each
// frame draws their short segments into an equirectangular trail texture that
// fades over time, and that texture is wrapped round a shell above the clouds.
const SIDE = LITE_GRAPHICS ? 128 : 256;          // particles = SIDE²
const TRAIL_W = LITE_GRAPHICS ? 1536 : 3072, TRAIL_H = TRAIL_W / 2;
const quadVertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const windLookup = `
uniform sampler2D uWind;uniform vec4 uGrid; // latMin, latMax, rows, cols
vec2 windAt(vec2 p){ // p: lon01, lat01
 float lat=p.y*180.-90.;float row=clamp((lat-uGrid.x)/(uGrid.y-uGrid.x),0.,1.);
 float v=(row*(uGrid.z-1.)+.5)/uGrid.z;
 // Beyond the sampled band, winds relax towards calm.
 float fade=1.-smoothstep(4.,16.,max(uGrid.x-lat,lat-uGrid.y));
 return texture2D(uWind,vec2(p.x,v)).xy*fade;
}`;
const updateFragment = `
uniform sampler2D uState;uniform float uSeed,uDt,uSpeed;
varying vec2 vUv;
${windLookup}
float rand(vec2 co){return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec4 s=texture2D(uState,vUv);vec2 p=s.xy;
 vec2 w=windAt(p);float speed=length(w);
 float cosLat=max(cos((p.y-.5)*3.14159265),.12);
 p+=vec2(w.x/cosLat/360.,w.y/180.)*uDt*uSpeed;
 p.x=fract(p.x);
 float age=s.z+uDt;
 vec2 seed=(p+vUv)*uSeed;
 float drop=.004+speed*.0003;
 if(rand(seed)<drop||age>s.w||p.y<.02||p.y>.98){
  p=vec2(rand(seed+1.3),rand(seed+2.1));
  // Uniform on the sphere, not in latitude.
  p.y=acos(1.-2.*p.y)/3.14159265;p.y=1.-p.y;
  age=0.;s.w=3.+rand(seed+3.7)*6.;
 }
 gl_FragColor=vec4(p,age,s.w);
}`;
const drawVertex = `
uniform sampler2D uPrev,uCurr;attribute vec2 aRef;attribute float aEnd;varying float vSpeed;varying float vFade;
${windLookup}
void main(){
 vec4 a=texture2D(uPrev,aRef),b=texture2D(uCurr,aRef);
 vec2 p=aEnd>.5?b.xy:a.xy;
 // Wrapped or respawned particles collapse to a point instead of a streak across the map.
 float jump=step(.02,abs(b.x-a.x))+step(.02,abs(b.y-a.y))+step(b.z,a.z-.0001);
 if(jump>0.)p=b.xy;
 vSpeed=length(windAt(b.xy));vFade=smoothstep(0.,.6,b.z)*(1.-smoothstep(b.w-1.,b.w,b.z));
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const drawFragment = `
varying float vSpeed;varying float vFade;
vec3 ramp(float s){
 vec3 c=mix(vec3(.10,.35,.9),vec3(.1,.9,1.),smoothstep(0.,5.,s));
 c=mix(c,vec3(.55,1.,.45),smoothstep(5.,9.,s));
 c=mix(c,vec3(1.,.85,.25),smoothstep(9.,14.,s));
 c=mix(c,vec3(1.,.35,.15),smoothstep(14.,20.,s));
 return mix(c,vec3(1.,.3,.85),smoothstep(20.,28.,s));
}
void main(){gl_FragColor=vec4(ramp(vSpeed)*(.22+min(vSpeed,20.)*.03)*vFade,1.);}`;
const fadeFragment = `uniform sampler2D uTrail;uniform float uFade;varying vec2 vUv;void main(){vec4 c=texture2D(uTrail,vUv);gl_FragColor=vec4(clamp(c.rgb*uFade-.0015,0.,.9),1.);}`;
const shellVertex = `varying vec2 vUv;varying vec3 vN,vW;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const shellFragment = `uniform sampler2D uTrail;uniform float uOpacity,uPalantir;varying vec2 vUv;varying vec3 vN,vW;
void main(){vec3 c=texture2D(uTrail,vUv).rgb;float facing=max(dot(normalize(vN),normalize(cameraPosition-vW)),0.);
 c*=uOpacity*(.35+.65*smoothstep(0.,.35,facing));c=mix(c,vec3(dot(c,vec3(.2,.6,.2)))*vec3(.4,1.,.7),uPalantir*.6);gl_FragColor=vec4(c*.9,1.);}`;

export class WindFlow {
  constructor(scene, renderer, globe) {
    this.renderer = renderer; this.enabled = false; this.ready = false; this.opacity = 0;
    const floatType = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
    const rt = (w, h, type) => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false });
    this.state = [rt(SIDE, SIDE, floatType), rt(SIDE, SIDE, floatType)];
    this.trail = [0, 1].map(() => { const t = rt(TRAIL_W, TRAIL_H, THREE.HalfFloatType); t.texture.minFilter = THREE.LinearMipmapLinearFilter; t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = true; t.texture.wrapS = THREE.RepeatWrapping; return t; });
    this.windTex = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    this.gridU = { value: new THREE.Vector4(-70, 70, 1, 1) };
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quadCamera = camera;
    const quad = (fragmentShader, uniforms) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })); const s = new THREE.Scene(); s.add(m); return { scene: s, mesh: m }; };
    this.update_ = quad(updateFragment, { uState: { value: null }, uSeed: { value: 1 }, uDt: { value: .016 }, uSpeed: { value: .38 }, uWind: { value: this.windTex }, uGrid: this.gridU });
    this.fade = quad(fadeFragment, { uTrail: { value: null }, uFade: { value: .972 } });
    // Seed particle state.
    const init = new Float32Array(SIDE * SIDE * 4);
    for (let i = 0; i < SIDE * SIDE; i++) { init[i * 4] = Math.random(); init[i * 4 + 1] = 1 - Math.acos(1 - 2 * Math.random()) / Math.PI; init[i * 4 + 2] = Math.random() * 5; init[i * 4 + 3] = 3 + Math.random() * 6; }
    const seed = new THREE.DataTexture(init, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); seed.needsUpdate = true; this.seed = seed;
    // Two vertices per particle: previous and current position.
    const ref = new Float32Array(SIDE * SIDE * 4), end = new Float32Array(SIDE * SIDE * 2);
    for (let i = 0; i < SIDE * SIDE; i++) { const u = (i % SIDE + .5) / SIDE, v = (Math.floor(i / SIDE) + .5) / SIDE; ref.set([u, v, u, v], i * 4); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 6), 3)); g.setAttribute('aRef', new THREE.BufferAttribute(ref, 2)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({ vertexShader: drawVertex, fragmentShader: drawFragment, uniforms: { uPrev: { value: null }, uCurr: { value: null }, uWind: { value: this.windTex }, uGrid: this.gridU }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
    this.lines.frustumCulled = false; this.drawScene = new THREE.Scene(); this.drawScene.add(this.lines);
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1.0105, LITE_GRAPHICS ? 96 : 192, LITE_GRAPHICS ? 48 : 96), logMaterial({ vertexShader: shellVertex, fragmentShader: shellFragment, uniforms: { uTrail: { value: this.trail[0].texture }, uOpacity: { value: 0 }, uPalantir: globe.uniforms.uPalantir }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.shell.renderOrder = 3.5; this.shell.visible = false; scene.add(this.shell);
    this.current = 0; this.seeded = false;
  }
  setData(d) {
    const rows = d.lats.length, cols = d.lons.length, data = new Uint16Array(rows * cols * 4), h = THREE.DataUtils.toHalfFloat;
    // Texture columns start at longitude -180, matching the globe UVs.
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, o = i * 4; data[o] = h(d.u[i]); data[o + 1] = h(d.v[i]); data[o + 2] = h(d.temp[i] || 0); data[o + 3] = h(1); }
    this.windTex.dispose(); this.windTex = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType);
    this.windTex.wrapS = THREE.RepeatWrapping; this.windTex.minFilter = this.windTex.magFilter = THREE.LinearFilter; this.windTex.needsUpdate = true;
    this.update_.mesh.material.uniforms.uWind.value = this.windTex; this.lines.material.uniforms.uWind.value = this.windTex;
    this.gridU.value.set(d.lats[0], d.lats[rows - 1], rows, cols);
    this.data = d; this.ready = true;
  }
  setEnabled(on) { this.enabled = on; }
  render(delta) {
    const target = this.enabled && this.ready ? 1 : 0;
    this.opacity += (target - this.opacity) * Math.min(1, delta * 2.5);
    this.shell.visible = this.opacity > .01; this.shell.material.uniforms.uOpacity.value = this.opacity;
    if (!this.shell.visible) return;
    const r = this.renderer, prevTarget = r.getRenderTarget(), prevAuto = r.autoClear; r.autoClear = false;
    const [a, b] = this.current ? [this.state[1], this.state[0]] : [this.state[0], this.state[1]];
    const u = this.update_.mesh.material.uniforms;
    u.uState.value = this.seeded ? a.texture : this.seed; u.uSeed.value = Math.random() * 100 + 1; u.uDt.value = Math.min(delta, .05);
    r.setRenderTarget(b); r.render(this.update_.scene, this.quadCamera);
    if (!this.seeded) { r.setRenderTarget(a); r.render(this.update_.scene, this.quadCamera); this.seeded = true; }
    const [ta, tb] = this.current ? [this.trail[1], this.trail[0]] : [this.trail[0], this.trail[1]];
    this.fade.mesh.material.uniforms.uTrail.value = ta.texture;
    r.setRenderTarget(tb); r.render(this.fade.scene, this.quadCamera);
    this.lines.material.uniforms.uPrev.value = a.texture; this.lines.material.uniforms.uCurr.value = b.texture;
    r.render(this.drawScene, this.quadCamera);
    this.shell.material.uniforms.uTrail.value = tb.texture;
    r.setRenderTarget(prevTarget); r.autoClear = prevAuto; this.current ^= 1;
  }
  // Wind vector and temperature at a point, bilinear on the grid.
  sample(lat, lon) {
    const d = this.data; if (!d) return null; const rows = d.lats.length, cols = d.lons.length;
    const rf = THREE.MathUtils.clamp((lat - d.lats[0]) / d.step, 0, rows - 1), cf = (((lon + 180) / d.step) % cols + cols) % cols;
    const r0 = Math.floor(rf), r1 = Math.min(rows - 1, r0 + 1), c0 = Math.floor(cf), c1 = (c0 + 1) % cols, fr = rf - r0, fc = cf - c0;
    const lerp = arr => (arr[r0 * cols + c0] * (1 - fc) + arr[r0 * cols + c1] * fc) * (1 - fr) + (arr[r1 * cols + c0] * (1 - fc) + arr[r1 * cols + c1] * fc) * fr;
    const u = lerp(d.u), v = lerp(d.v); return { u, v, speed: Math.hypot(u, v), dir: (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, temp: lerp(d.temp) };
  }
}
