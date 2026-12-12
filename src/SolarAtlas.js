import { placeLabel, GENTLE_DAYS_PER_SECOND } from './viewNavigation.js';
import { logMaterial } from './logMaterial.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BODIES as BODY_DATA } from './planetData.js';
import { AU,EARTH_KM,epochDays,heliocentric,ROTATION_DAYS } from './celestialPhysics.js';
import { naturalMaterial,bindSun } from './NaturalMaterial.js';
import { PlanetMoons } from './PlanetMoons.js';
import { LITE_GRAPHICS, sharedTexture, textureURL } from './textureCache.js';
// This atlas is a staged playground. EarthNeighbourhood retains physical scale.
const BODIES=BODY_DATA.map(p=>({...p}));
const PLAYGROUND_NOTE='SOLAR PLAYGROUND · ENLARGED WORLDS & COMPRESSED ORBITS · NOT TO SCALE';
function playgroundPosition(data,days,anomaly){return heliocentric(data.id,days,anomaly).map(x=>x*(data.au?data.orbit/(data.au*AU):1));}

const surfaceVertex=`varying vec3 vPos; varying vec3 vNormal; varying vec3 vWorld; varying vec2 vUv;
void main(){vPos=position;vUv=uv;vNormal=normalize(mat3(modelMatrix)*normal);vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const noise=`float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float n=0.,a=.5;for(int i=0;i<5;i++){n+=a*noise(p);p=p*2.03+vec3(7.1,1.9,3.2);a*=.5;}return n;}`;
const sunFragment=`uniform float uTime;uniform sampler2D uMap;varying vec3 vPos;varying vec3 vNormal;varying vec3 vWorld;varying vec2 vUv;${noise}
void main(){vec3 p=normalize(vPos);float n=fbm(p*12.+vec3(0,uTime*.09,uTime*.04));float cells=fbm(p*70.+n*5.+uTime*.04);float hot=smoothstep(.28,.78,n*.45+cells*.65);vec3 color=mix(vec3(.18,.009,.001),vec3(1.75,.46,.035),hot);color+=texture2D(uMap,vUv+vec2(uTime*.002,0)).rgb*.3;float edge=pow(1.-max(dot(normalize(cameraPosition-vWorld),vNormal),0.),2.);color+=vec3(1.,.14,.005)*edge*.45;gl_FragColor=vec4(color,1.);}`;

export class SolarAtlas {
  constructor(renderer,{onEarth,textures={}}) {
    this.sharedTextures=textures;this.renderer=renderer;this.onEarth=onEarth;this.active=false;this.epoch=epochDays();this.days=0;this.speed=GENTLE_DAYS_PER_SECOND;this.paused=matchMedia('(prefers-reduced-motion: reduce)').matches;this.compare=false;this.bodies=[];
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x02040b);
    this.camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.01,5e7);this.camera.position.set(0,90,125).multiplyScalar(Math.max(1,1/this.camera.aspect));
    this.controls=new OrbitControls(this.camera,renderer.domElement);this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.dampingFactor=.07;this.controls.minDistance=5;this.controls.maxDistance=5e6;this.controls.enabled=false;
    this.composer=new EffectComposer(renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));
    this.bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/(LITE_GRAPHICS?3:2),innerHeight/(LITE_GRAPHICS?3:2)),.38,.6,1.15);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
    this.scene.add(new THREE.AmbientLight(0x7182a7,.05));
    const sunLight=new THREE.PointLight(0xfff1db,3.5,0,0);this.scene.add(sunLight);this.comparisonSun=new THREE.Object3D();this.comparisonSun.position.set(0,30,65);this.scene.add(this.comparisonSun);
    this.orbits=new THREE.Group();this.scene.add(this.orbits);
    this.root=document.getElementById('solar-view');this.buildUI();this.createStars();this.createBodies();this.createBelt();
    this.ray=new THREE.Raycaster();let down=null;
    renderer.domElement.addEventListener('pointerdown',e=>{if(this.active)down={x:e.clientX,y:e.clientY};});
    renderer.domElement.addEventListener('pointerup',e=>{
      if(!this.active||!down)return;const distance=Math.hypot(e.clientX-down.x,e.clientY-down.y);down=null;if(distance>5)return;
      this.ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),this.camera);
      const hit=this.ray.intersectObjects(this.bodies.filter(b=>b.group.visible).map(b=>b.mesh),false)[0];
      if(hit)this.focus(hit.object.userData.id);
    });
    this.controls.addEventListener('start',()=>{this.transition=null;});
    this.showOverviewInfo();
  }
  buildUI(){
    this.root.innerHTML=`<div class="solar-heading"><div class="eyebrow">THE SOLAR SYSTEM // NO PLAN B</div><h1 id="solar-title">Eight worlds.<br><em>Zero backup planets.</em></h1><p id="solar-subtitle">One star, eight worlds, and not a single spare biosphere.</p></div>
      <div class="solar-actions"><button id="solar-overview" class="selected">◎ SYSTEM</button><button id="solar-inner">INNER WORLDS</button><button id="solar-compare">◐ TRUE SIZE</button><button id="solar-notes" aria-expanded="false" aria-controls="planet-dossier">FIELD NOTES</button><button id="solar-return">⊕ EARTH ORBIT</button></div>
      <div class="solar-explore"><button id="solar-refocus">↺ RECENTER</button><button id="solar-zoom-in" aria-label="Zoom in">＋</button><button id="solar-zoom-out" aria-label="Zoom out">−</button><select id="solar-moons" aria-label="Explore natural moons" hidden></select><span>Drag to orbit · scroll or pinch to zoom</span></div><aside id="planet-dossier"></aside><div id="planet-labels"></div>
      <div class="solar-time"><button id="solar-pause" aria-label="Pause orbital simulation">${this.paused?'▶':'Ⅱ'}</button><label>ORBITAL TIME <select id="solar-speed"><option value="0.000011574074074">Real time</option><option value="0.005" selected>Gentle · 1 day / 200 sec</option><option value="0.05">Explore · 1 day / 20 sec</option><option value="1">Fast · 1 day / sec</option><option value="30">Timelapse · 30 days / sec</option></select></label><span id="solar-elapsed">T + 0 DAYS</span><button id="solar-reset-time">RESET</button></div>
      <footer class="solar-footer"><nav class="planet-dock" aria-label="Explore a planet">${BODIES.map((p,i)=>`<button data-planet="${p.id}" style="--planet-color:#${p.color.toString(16).padStart(6,'0')}"><span class="planet-preview" style="background-image:url('${textureURL(p.texture)}')"></span><small>${i===0?'SOL':String(i).padStart(2,'0')}</small><strong>${p.name.replace('The ','')}</strong></button>`).join('')}</nav><div class="solar-scale-note" id="solar-scale-note">SOLAR PLAYGROUND · ENLARGED WORLDS & COMPRESSED ORBITS · NOT TO SCALE</div></footer>`;
    this.root.querySelectorAll('[data-planet]').forEach(b=>b.onclick=()=>this.focus(b.dataset.planet));
    this.root.querySelector('#solar-inner').onclick=()=>{this.overview();this.root.querySelector('#solar-overview').classList.remove('selected');this.root.querySelector('#solar-inner').classList.add('selected');this.travel(new THREE.Vector3(0,32,48).multiplyScalar(Math.max(1,1/this.camera.aspect)),new THREE.Vector3());this.root.querySelector('#solar-title').textContent='The inner worlds.';};
    this.root.querySelector('#solar-overview').onclick=()=>this.overview();
    this.root.querySelector('#solar-compare').onclick=()=>this.setCompare(!this.compare);
    this.root.querySelector('#solar-notes').onclick=()=>{const open=this.root.classList.toggle('notes-open');this.root.querySelector('#solar-notes').setAttribute('aria-expanded',String(open));};
    this.root.querySelector('#solar-refocus').onclick=()=>this.moonFocus?this.focusMoon(this.moonFocus):this.focused?this.focus(this.focused.data.id):this.compare?this.setCompare(true):this.overview();
    for(const [id,factor] of [['solar-zoom-in',.7],['solar-zoom-out',1.4]])this.root.querySelector('#'+id).onclick=()=>{this.transition=null;this.clearCameraMomentum();const offset=this.camera.position.clone().sub(this.controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,this.controls.minDistance,this.controls.maxDistance));this.camera.position.copy(this.controls.target).add(offset);this.controls.update();};
    this.root.querySelector('#solar-moons').onchange=e=>{if(e.target.value==='planet')this.focus(this.focused.data.id);else if(e.target.value==='system')this.fitMoons();else this.focusMoon(this.focused.moons.items.find(m=>m.data.id===e.target.value));};
    this.root.querySelector('#solar-return').onclick=()=>this.onEarth();
    this.root.querySelector('#solar-pause').onclick=()=>{this.paused=!this.paused;this.syncPause();};
    this.root.querySelector('#solar-speed').onchange=e=>this.speed=+e.target.value;
    this.root.querySelector('#solar-reset-time').onclick=()=>{this.epoch=epochDays();this.days=0;};
  }
  texture(name) {
    if(this.sharedTextures[name])return this.sharedTextures[name];
    const tex=sharedTexture(name,()=>{const note=document.getElementById('solar-scale-note');if(note)note.textContent='SOME TEXTURES UNAVAILABLE · COLOUR FALLBACK IN USE';});
    tex.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());return tex;
  }
  createBodies(){
    BODIES.forEach(data=>{
      const group=new THREE.Group();this.scene.add(group);
      const tex=this.texture(data.texture);
      const mat=data.id==='sun'?logMaterial({vertexShader:surfaceVertex,fragmentShader:sunFragment,uniforms:{uTime:{value:0},uMap:{value:tex}}}):naturalMaterial(tex);
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(data.r,LITE_GRAPHICS?48:96,LITE_GRAPHICS?32:64),mat);mesh.userData.id=data.id;
      const axis=new THREE.Group();axis.rotation.z=THREE.MathUtils.degToRad(data.tilt||0);axis.add(mesh);group.add(axis);
      const body={data,group,mesh,axis};this.bodies.push(body);
      if(data.id==='sun')this.addCorona(group,data.r);
      if(data.atmo){
        // The light falls off on both sides of the limb. Sharing the surface
        // light uniform also keeps the rim on the sunlit side during comparison.
        const atmosphere = logMaterial({
          vertexShader: surfaceVertex,
          fragmentShader: `
            uniform vec3 uColor, uSun;
            varying vec3 vNormal, vWorld;
            void main() {
              vec3 N = normalize(vNormal);
              vec3 V = normalize(cameraPosition-vWorld);
              float radius = length(cross(N,V)) * 1.045;
              float scatter = exp(-abs(radius-1.) * 88.) * (1.-smoothstep(1.02,1.045,radius));
              float day = smoothstep(-.15,.67,dot(N,normalize(uSun-vWorld)));
              gl_FragColor = vec4(uColor, scatter * (.022 + .56*day));
            }`,
          uniforms: {uColor:{value:new THREE.Color(data.atmo)}, uSun:mat.uniforms.uSun},
          transparent:true, blending:THREE.AdditiveBlending, depthWrite:false
        });
        group.add(new THREE.Mesh(new THREE.SphereGeometry(data.r*1.045,96,64),atmosphere));
      }
      if(data.rings)this.addRings(body);
      if(data.id!=='sun')this.bindBodyLight(mesh);
      if(data.orbit){
        const pts=Array.from({length:257},(_,i)=>new THREE.Vector3(...playgroundPosition(data,this.epoch,i/256*Math.PI*2)));
        this.orbits.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:data.color,transparent:true,opacity:data.id==='earth'?.32:.13})));
      }
      const label=document.createElement('button');label.className='planet-space-label';label.textContent=data.name;label.onclick=()=>this.focus(data.id);document.getElementById('planet-labels').append(label);body.label=label;
    });
    const lunarMap=this.texture('moon_8k.jpg');for(const b of this.bodies)if(b.data.id!=='sun'){b.moons=new PlanetMoons(b.group,b.data,this.bodies[0].mesh,lunarMap);for(const [i,moon] of b.moons.items.entries()){
      const physicalRadius=moon.radius,physicalDistance=moon.distance;
      moon.radius=Math.max(.055,b.data.r*Math.sqrt(physicalRadius/(b.data.km/EARTH_KM))*.65);
      moon.distance=b.data.r*(3+i*.9);moon.mesh.scale.setScalar(moon.radius/physicalRadius);moon.path.scale.setScalar(moon.distance/physicalDistance);
      bindSun(moon.mesh,this.bodies[0].mesh,b.group,b.data.r);moon.mesh.material.uniforms.uSunRadius.value=BODIES[0].r;
      moon.info.detail=`A natural satellite of ${b.data.name}. This playground enlarges its model and compresses its orbit for exploration. The facts below describe the real moon; initial orbital phase and surface imagery are illustrative.`;
      const label=document.createElement('button');label.className='planet-space-label';label.textContent=moon.data.name;label.onclick=()=>this.focusMoon(moon);document.getElementById('planet-labels').append(label);moon.label=label;}}
    this.positionBodies();
  }
  addRings(body){
    const r=body.data.r,outer=(body.data.id==='saturn'?140180:51149)/body.data.km,inner=(body.data.id==='saturn'?66900:38000)/body.data.km;
    const geo=new THREE.RingGeometry(r*inner,r*outer,256,1),pos=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i);uv.setXY(i,(Math.hypot(x,y)-r*inner)/(r*(outer-inner)),.5);}
    const material=naturalMaterial(this.texture('saturn_ring_2k.png'),body.data.id==='saturn'?0xffffff:0x678d9d);Object.assign(material,{side:THREE.DoubleSide,transparent:true,depthWrite:false});const ring=new THREE.Mesh(geo,material);this.bindBodyLight(ring);
    ring.rotation.x=Math.PI/2;const tilt=new THREE.Group();tilt.rotation.z=THREE.MathUtils.degToRad(body.data.tilt);tilt.add(ring);body.group.add(tilt);body.ring=ring;
  }
  addCorona(group,r){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(128,128,12,128,128,128);
    g.addColorStop(0,'rgba(255,245,205,1)');g.addColorStop(.26,'rgba(255,190,65,.55)');g.addColorStop(.48,'rgba(255,95,15,.14)');g.addColorStop(1,'rgba(255,40,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),color:0xffaa66,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));sprite.scale.setScalar(r*5.5);group.add(sprite);this.corona=sprite;
    this.flares=[];
    for(let i=0;i<12;i++){
      const a=i*Math.PI*2/12,pts=[];
      for(let j=0;j<=50;j++){const t=j/50,phi=a+(t-.5)*.48,radius=r*(1.01+Math.sin(t*Math.PI)*(.17+(i%4)*.08));pts.push(new THREE.Vector3(Math.cos(phi)*radius,Math.sin(phi)*radius,Math.sin(t*Math.PI)*r*.1));}
      const curve=new THREE.CatmullRomCurve3(pts),mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,64,.009+r*.001*(i%3),5,false),new THREE.MeshBasicMaterial({color:new THREE.Color(2.3,.24,.025),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));
      mesh.rotation.y=i*1.1;group.add(mesh);this.flares.push(mesh);
    }
  }
  createStars(){
    let seed=83;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    const pos=[],colors=[];for(let i=0;i<(LITE_GRAPHICS?10000:20000);i++){const z=rand()*2-1,a=rand()*Math.PI*2,r=(220+rand()*200)*AU,rr=Math.sqrt(1-z*z);pos.push(Math.cos(a)*rr*r,z*r,Math.sin(a)*rr*r);const b=.25+rand()*.75;colors.push(b*(.75+rand()*.25),b*(.8+rand()*.2),b);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    this.scene.add(new THREE.Points(geo,logMaterial({vertexShader:`attribute vec3 color;varying vec3 vColor;void main(){vColor=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=1.+color.r*1.5;}`,fragmentShader:`varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.1,.5,d);gl_FragColor=vec4(vColor,a);}`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})));
    const sky=new THREE.Mesh(new THREE.SphereGeometry(1e7,LITE_GRAPHICS?32:48,LITE_GRAPHICS?24:32),new THREE.MeshBasicMaterial({map:this.texture('milkyway_8k.jpg'),side:THREE.BackSide,color:0x8d9cca,depthWrite:false}));sky.rotation.set(.6,0,.7);this.scene.add(sky);
  }
  createBelt(){
    const pos=[];for(let i=0;i<(LITE_GRAPHICS?3000:6500);i++){const a=i*2.399963,fract=Math.sin(i*127.1)*43758.5453,r=22+(fract-Math.floor(fract))*2.5;pos.push(Math.cos(a)*r,Math.sin(i*42.73)*.3,Math.sin(a)*r);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    this.belt=new THREE.Points(geo,new THREE.PointsMaterial({color:0x93867b,size:1.5,sizeAttenuation:false,transparent:true,opacity:.24,depthWrite:false}));// Match the ecliptic-to-equatorial tilt used by playgroundPosition.
    this.belt.rotation.x=THREE.MathUtils.degToRad(23.43928);this.scene.add(this.belt);
  }
  positionBodies(){
    let x=-20;
    for(const b of this.bodies){
      if(this.compare){
        b.group.visible=b.data.id!=='sun';
        if(!b.group.visible)continue;
        const radius=b.data.km/69911*3;
        x+=radius+(b.data.id==='saturn'||b.data.id==='uranus'?3.4:1.5);
        b.group.position.set(x,0,0);x+=radius;b.group.scale.setScalar(radius/b.data.r);
      }else{
        b.group.visible=!this.focused||b===this.focused;b.group.scale.setScalar(1);b.group.position.set(...playgroundPosition(b.data,this.epoch+this.days));
      }
    }
  }
  bindBodyLight(mesh){mesh.material.uniforms.uSunRadius.value=BODIES[0].r;mesh.onBeforeRender=()=>{(this.compare?this.comparisonSun:this.bodies[0].mesh).getWorldPosition(mesh.material.uniforms.uSun.value);};}
  syncPause(){const button=this.root.querySelector('#solar-pause');button.textContent=this.paused?'▶ Play':'Ⅱ Pause';button.setAttribute('aria-label',this.paused?'Play orbital simulation':'Pause orbital simulation');button.setAttribute('aria-pressed',String(this.paused));}
  fitMoons(){
    if(!this.focused?.moons?.items.length)return;this.focus(this.focused.data.id);this.showMoonPaths=true;this.moonFocus=null;this.controls.minDistance=this.focused.data.r*1.18;this.root.querySelector('#solar-title').textContent=this.focused.data.name+' & moons';
    this.scene.updateMatrixWorld(true);const center=this.focused.group.position.clone(),distance=this.fitDistance(Math.max(...this.focused.moons.items.map(m=>m.distance)));this.travel(center.clone().add(new THREE.Vector3(0,.65,1).normalize().multiplyScalar(distance)),center);this.root.querySelector('#solar-moons').value='system';
  }
  focusMoon(moon){
    if(!moon)return;this.showMoonPaths=false;this.moonFocus=moon;this.scene.updateMatrixWorld(true);const center=moon.mesh.getWorldPosition(new THREE.Vector3()),sun=this.bodies[0].group.position.clone().sub(center).normalize();
    this.root.querySelector('#planet-dossier').innerHTML=`<div class="eyebrow">${moon.data.name.toUpperCase()} / NATURAL SATELLITE</div><p>${moon.info.detail}</p><div class="source-note">${moon.info.stats}</div><p>Surface imagery is illustrative.</p><a class="wiki-link" href="${moon.info.source}" target="_blank" rel="noopener noreferrer">JPL / SATELLITE DATA ↗</a>`;
    this.camera.near=Math.min(.01,moon.radius*.02);this.camera.updateProjectionMatrix();this.controls.minDistance=moon.radius*1.25;this.travel(center.clone().addScaledVector(sun,this.fitDistance(moon.radius)),center);
    this.root.querySelector('#solar-title').textContent=moon.data.name;this.root.querySelector('#solar-subtitle').textContent=this.focused.data.name+' / NATURAL SATELLITE';this.root.querySelector('#solar-moons').value=moon.data.id;
  }
  fitDistance(radius){const angle=Math.min(THREE.MathUtils.degToRad(this.camera.fov/2),Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))*this.camera.aspect));return radius/Math.sin(angle)*(innerWidth<900?1.5:2.1);}
  clearCameraMomentum(){
    const damping=this.controls.enableDamping;this.controls.enableDamping=false;this.controls.update();this.controls.enableDamping=damping;
  }
  travel(position,target){
    this.clearCameraMomentum();
    // Lock the pivot immediately. Interrupting a flight must never leave orbit
    // controls turning around an intermediate point in empty space.
    const offset=this.camera.position.clone().sub(target),destination=position.clone().sub(target);
    if(offset.lengthSq()<1e-12)offset.copy(destination);
    offset.setLength(THREE.MathUtils.clamp(offset.length(),this.controls.minDistance,Math.max(destination.length()*6,this.controls.minDistance)));
    this.controls.target.copy(target);this.camera.position.copy(target).add(offset);this.camera.lookAt(target);
    this.transition={time:0,from:this.camera.position.clone(),to:position.clone(),targetFrom:target.clone(),targetTo:target.clone()};
  }
  focus(id){
    if(this.compare)this.setCompare(false,false);
    const body=this.bodies.find(b=>b.data.id===id);if(!body)return;
    this.root.querySelector('#solar-inner').classList.remove('selected');
    this.root.querySelector('#planet-dossier').scrollTop=0;
    this.camera.near=.01;this.camera.updateProjectionMatrix();this.moonFocus=null;this.showMoonPaths=false;this.focused=body;this.orbits.visible=false;this.belt.visible=false;
    const center=body.group.position.clone(),r=body.data.r;
    const towardSun=center.clone().negate().normalize();
    const tangent=new THREE.Vector3(-towardSun.z,0,towardSun.x);
    const dir=id==='sun'?new THREE.Vector3(0,.25,1):towardSun.clone().multiplyScalar(.9).addScaledVector(tangent,.65).add(new THREE.Vector3(0,.4,0)).normalize();
    if (id==='saturn') {
      // Keep the ring plane in view as Saturn moves around the Sun.
      const pole = new THREE.Vector3(0,1,0).applyQuaternion(body.axis.quaternion);
      dir.projectOnPlane(pole).normalize().addScaledVector(pole,.38).normalize();
    }
    const distance=(id==='saturn' && innerWidth>900 ? .76 : 1)*this.fitDistance(body.data.rings?r*(body.data.id==='saturn'?140180:51149)/body.data.km:r);
    this.controls.minDistance=r*1.18;this.controls.maxDistance=5e6;
    this.travel(center.clone().addScaledVector(dir,distance),center);
    this.root.querySelector('#solar-title').textContent=body.data.name;
    this.root.querySelector('#solar-subtitle').textContent=body.data.kind;
    this.root.querySelectorAll('[data-planet]').forEach(b=>b.classList.toggle('selected',b.dataset.planet===id));
    this.root.querySelector('#solar-overview').classList.remove('selected');
    this.root.classList.add('body-focused');this.root.classList.remove('size-comparison');
    const moonSelect=this.root.querySelector('#solar-moons');moonSelect.hidden=!body.moons?.items.length;moonSelect.innerHTML=`<option value="planet">${body.data.name}</option><option value="system">Planet & moon orbits</option>${(body.moons?.items||[]).map(m=>`<option value="${m.data.id}">${m.data.name}</option>`).join('')}`;
    const d=body.data,light=d.au*499/60;
    this.root.querySelector('#planet-dossier').innerHTML=`<div class="eyebrow">PLANETARY FIELD NOTES / ${d.id==='sun'?'SOL':String(BODIES.indexOf(d)).padStart(2,'0')}</div><p>${d.fact}</p><div class="planet-metrics"><div><strong>${(d.km*2).toLocaleString()}</strong><span>MEAN DIAMETER / KM</span></div><div><strong>${d.id==='sun'?'—':d.au}</strong><span>DISTANCE / AU</span></div><div><strong>${d.id==='sun'?'—':d.year.toLocaleString()}</strong><span>ORBIT / EARTH DAYS</span></div><div><strong>${d.day}</strong><span>AXIAL ROTATION</span></div></div><p>${d.detail}</p>${d.id!=='sun'?`<div class="light-time"><span class="photon-dot"></span> SUNLIGHT ARRIVES IN ~${light<60?light.toFixed(1)+' MIN':(light/60).toFixed(1)+' HOURS'}</div>`:''}<a class="wiki-link" href="${d.source}" target="_blank" rel="noopener noreferrer">NASA / FACTS & MISSIONS ↗</a><blockquote>${d.verdict}</blockquote><div class="source-note">SHOGGOTH EDITORIAL / SATIRE</div>${d.id==='earth'?'<button class="dossier-action" id="solar-earth-deep">ENTER EARTH OBSERVATORY ↗</button>':''}`;
    const deep=this.root.querySelector('#solar-earth-deep');if(deep)deep.onclick=()=>this.onEarth();
  }
  showOverviewInfo(){
    this.root.querySelector('#planet-dossier').innerHTML=`<div class="eyebrow">SOL // STELLAR NEIGHBOURHOOD</div><p>Select any body to inspect the real planetary data — plus an audit of how humanity would immediately ruin it.</p><div class="planet-metrics"><div><strong>8</strong><span>PLANETS</span></div><div><strong>~4.6 bn</strong><span>YEARS OLD</span></div><div><strong>1</strong><span>HABITABLE WORLD</span></div><div><strong>0</strong><span>ESCAPE PODS</span></div></div><p>This is a solar playground: planets are enlarged, orbits compressed, and moons brought closer so you can explore them. Field notes use real NASA data. True Size switches to accurate relative radii.</p><a class="wiki-link" href="https://science.nasa.gov/solar-system/solar-system-facts/" target="_blank" rel="noopener noreferrer">NASA / SOLAR SYSTEM FACTS ↗</a><blockquote>Seven dead, frozen, or boiling rocks and one living oasis — and somehow every faction on the oasis is still convinced the other half is the problem.</blockquote><div class="source-note">SHOGGOTH AUDIT // SATIRE</div>`;
  }
  overview(){
    this.setCompare(false,false);this.focused=null;this.controls.minDistance=5;
    this.travel(new THREE.Vector3(0,90,125).multiplyScalar(Math.max(1,1/this.camera.aspect)),new THREE.Vector3());
    this.root.querySelector('#solar-title').innerHTML='Eight worlds.<br><em>Zero alternative biospheres.</em>';
    this.root.querySelector('#solar-subtitle').textContent='One star, eight worlds, and not a single spare biosphere.';
    this.root.querySelector('#solar-overview').classList.add('selected');this.root.querySelectorAll('[data-planet]').forEach(b=>b.classList.remove('selected'));this.showOverviewInfo();
  }
  setCompare(enabled,travel=true){
    this.root.querySelector('#solar-inner').classList.remove('selected');
    this.controls.enablePan=enabled;this.root.querySelectorAll('[data-planet]').forEach(b=>b.classList.remove('selected'));this.root.querySelector('#solar-overview').classList.toggle('selected',!enabled);this.compare=enabled;this.focused=null;this.moonFocus=null;this.root.classList.remove('body-focused');this.root.classList.toggle('size-comparison',enabled);this.root.querySelector('#solar-moons').hidden=true;this.orbits.visible=!enabled;this.belt.visible=!enabled;this.positionBodies();
    this.root.querySelector('#solar-compare').classList.toggle('selected',enabled);
    this.root.querySelector('#solar-scale-note').textContent=enabled?'TRUE RELATIVE RADII · ARRANGED SPACING & STUDIO LIGHT · SUN EXCLUDED':'SOLAR PLAYGROUND · ENLARGED WORLDS & COMPRESSED ORBITS · NOT TO SCALE';
    if(enabled){
      this.root.querySelector('#solar-title').innerHTML='Your world.<br><em>For scale.</em>';this.root.querySelector('#solar-subtitle').textContent='Same physical scale. Suddenly the absurdity of human self-importance becomes statistically undeniable.';
      this.showOverviewInfo();this.controls.minDistance=3;
      if(travel)this.travel(new THREE.Vector3(-2,7,Math.max(42,42/this.camera.aspect)),new THREE.Vector3(-2,0,0));
    }else if(travel)this.overview();
  }
  enter(){this.syncPause();this.active=true;this.controls.enabled=true;this.resize();}
  exit(){this.active=false;this.controls.enabled=false;}
  update(delta,elapsed){
    if(!this.active)return;
    delta=Math.min(delta,.1);
    const follow=this.moonFocus?.mesh||this.focused?.group;
    const previous=follow?.getWorldPosition(new THREE.Vector3());
    if(!this.paused&&!this.compare)this.days=Math.min(epochDays(Date.UTC(2049,11,31))-this.epoch,this.days+delta*this.speed);
    this.positionBodies();
    const desktop=innerWidth>900;
    const offset = desktop ? (this.compare ? 0 : -.085) : 0;
    const zoom = desktop ? (this.focused ? 1.22 : this.compare ? 1 : .81) : 1;
    const vertical = desktop && !this.compare ? .067 : 0;
    if (!this.camera.view?.enabled || this.camera.zoom!==zoom || this.camera.view.offsetX!==innerWidth*offset) {
      this.camera.zoom=zoom;
      this.camera.setViewOffset(innerWidth,innerHeight,innerWidth*offset,innerHeight*vertical,innerWidth,innerHeight);
    }
    for(const b of this.bodies){
      if(b.data.id!=='sun'){b.mesh.rotation.y=this.days/Math.abs(ROTATION_DAYS[b.data.id])*Math.PI*2;b.moons?.update(this.days,this.focused===b&&this.showMoonPaths);if(b.moons)b.moons.group.visible=!this.compare;}
      else b.mesh.material.uniforms.uTime.value=matchMedia('(prefers-reduced-motion: reduce)').matches?0:elapsed;
    }
    this.scene.updateMatrixWorld(true);
    if(previous){const shift=follow.getWorldPosition(new THREE.Vector3()).sub(previous);this.camera.position.add(shift);this.controls.target.add(shift);if(this.transition){this.transition.from.add(shift);this.transition.to.add(shift);this.transition.targetFrom.add(shift);this.transition.targetTo.add(shift);}}
    this.corona.material.opacity=(this.focused?.data.id==='sun'?.32:.55)+Math.sin(elapsed*.45)*.025;
    if(this.transition){
      const tr=this.transition;tr.time+=delta;const t=Math.min(1,tr.time/1.1),e=t*t*(3-2*t);
      const start=tr.from.clone().sub(tr.targetFrom),end=tr.to.clone().sub(tr.targetTo);
      const distance=Math.exp(THREE.MathUtils.lerp(Math.log(start.length()),Math.log(end.length()),e));
      const turn=new THREE.Quaternion().setFromUnitVectors(start.normalize(),end.normalize());
      start.applyQuaternion(new THREE.Quaternion().slerp(turn,e)).multiplyScalar(distance);
      this.controls.target.copy(tr.targetTo);this.camera.position.copy(tr.targetTo).add(start);this.camera.lookAt(tr.targetTo);
      if(t===1)this.transition=null;
    }else this.controls.update();this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld();
    const v=new THREE.Vector3(),occupied=[];
    if (desktop && !this.focused) occupied.push(this.root.querySelector('.solar-heading').getBoundingClientRect());
    for(const b of this.bodies){
      v.copy(b.group.position);v.y+=b.data.r*b.group.scale.x*1.3;v.project(this.camera);
      const visible=b.group.visible&&v.z<1&&v.z>-1&&Math.abs(v.x)<.96&&Math.abs(v.y)<.85&&(!this.focused||this.focused===b);
      const box=visible&&!this.focused?placeLabel((v.x*.5+.5)*innerWidth,(-v.y*.5+.5)*innerHeight,b.label.offsetWidth||85,30,occupied,{left:16,top:innerWidth<=900?165:148,right:innerWidth-16,bottom:innerHeight-(innerWidth<=900?100:180)}):null;
      b.label.style.display=box?'block':'none';if(box){b.label.style.left=box.x+'px';b.label.style.top=box.y+'px';}
    }
    for(const body of this.bodies)for(const moon of body.moons?.items||[]){moon.mesh.getWorldPosition(v);v.project(this.camera);const visible=this.focused===body&&this.showMoonPaths&&!this.moonFocus&&v.z>-1&&v.z<1;const box=visible?placeLabel((v.x*.5+.5)*innerWidth,(-v.y*.5+.5)*innerHeight,85,30,occupied,{left:16,top:innerWidth<900?265:180,right:innerWidth-16,bottom:innerHeight-280}):null;moon.label.style.display=box?'block':'none';if(box){moon.label.style.left=box.x+'px';moon.label.style.top=box.y+'px';}}
    this.root.querySelector('#solar-elapsed').textContent=this.compare?'TIME HELD / SIZE STUDY':new Date(Date.UTC(2000,0,1,12)+(this.epoch+this.days)*86400000).toISOString().slice(0,16).replace('T',' ')+' UTC';
    this.composer.render();
  }
  resize(){this.camera.clearViewOffset();this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.composer.setSize(innerWidth,innerHeight);}
}
