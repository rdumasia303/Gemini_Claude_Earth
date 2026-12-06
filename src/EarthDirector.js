import * as THREE from 'three';
import { VOLCANOES } from './LivingEarth.js';
import { geoVector } from './Globe.js';
import { placeLabel } from './viewNavigation.js';
import { ORBITAL_CRAFT } from './Orbits.js';
import { escapeHTML as esc } from './locationData.js';

const SHOTS={
 marble:{name:'The blue marble',tag:'OCEANS / CLOUD SHADOWS / TERRAIN',lat:35,lon:15,distance:3.5,sun:[-8,-32],relief:1,cloud:.95,aurora:2.1},
 aurora:{name:'The planet has a pulse.',tag:'POLAR STORM / VOLUMETRIC EMISSION',lat:64,lon:-35,distance:3.2,sun:[-18,110],relief:22,cloud:.58,aurora:2.8},
 relief:{name:'The Himalayas don’t negotiate.',tag:'RAKING SUNLIGHT / EXTREME RELIEF',lat:29,lon:87,distance:1.62,sun:[8,29],relief:52,cloud:.24,aurora:1.5},
 dawn:{name:'The edge of everything.',tag:'ORBITAL DAWN / ATMOSPHERIC SCATTERING',lat:18,lon:-35,distance:1.32,sun:[5,42],relief:8,cloud:.95,aurora:1.5,horizon:true},
 night:{name:'Eight billion night lights.',tag:'NIGHT SIDE / ELECTRICAL CIVILISATION',lat:33,lon:34,distance:2.95,sun:[-12,-150],relief:1,cloud:.5,aurora:2.4},
 sunrise:{name:'First light. Every 92 minutes.',tag:'ORBITAL SUNRISE / LIMB DIFFRACTION',lat:8,lon:-28,distance:1.28,sun:[0,0],relief:6,cloud:.95,aurora:1.2,sunrise:true},
 fire:{name:'The crust has complaints.',tag:'VOLCANIC SITES / ERUPTION ILLUSTRATION',lat:20,lon:31,distance:2.55,sun:[16,-23],relief:40,cloud:.45,aurora:1.8},
};
export class EarthDirector {
 constructor({scene,globe,orbits,neighbourhood,life,camera,controls,renderer,onStart,hud}){
  Object.assign(this,{scene,globe,orbits,neighbourhood,life,camera,controls,renderer,onStart,hud});this.shot='marble';this.follow=null;this.transition=null;this.previousFollow=null;
  const scenes=document.createElement('section');scenes.className='earth-scenes';scenes.innerHTML=`<div class="eyebrow">THE UNVARNISHED LITHOSPHERE</div>${Object.entries(SHOTS).map(([id,p],i)=>`<button data-earth-shot="${id}" class="earth-shot ${id==='marble'?'selected':''}"><span class="shot-orb ${id}"></span><span><small>0${i+1} / ${id.toUpperCase()}</small><strong>${p.name}</strong></span><b>↗</b></button>`).join('')}`;document.getElementById('hud').append(scenes);
  const lab=document.createElement('section');lab.className='earth-lab';lab.innerHTML=`<div class="earth-lab-header"><span>PLANET / DIRECTOR’S CONTROLS</span><button id="earth-lab-collapse" aria-expanded="true">−</button></div><div id="earth-lab-body"><div class="earth-toggles"><button data-earth-effect="flights" aria-pressed="true" class="selected">✈ AIR TRAFFIC</button><button data-earth-effect="volcanoes" aria-pressed="true" class="selected">△ VOLCANOES</button><button data-earth-effect="aurora" aria-pressed="true" class="selected">≋ AURORAS</button><button data-earth-effect="clouds" aria-pressed="true" class="selected">☁ CLOUDS</button><button data-earth-effect="satellites" aria-pressed="true" class="selected">⌁ SPACECRAFT</button><button data-earth-effect="storms" aria-pressed="true" class="selected">ϟ LIGHTNING</button></div><label class="earth-range">POLAR EMISSION <output id="aurora-value">2.1</output><input id="aurora-power" type="range" min="0" max="5" step="0.1" value="2.1" aria-label="Aurora emission intensity"></label><label class="earth-range">TERRAIN RELIEF <output id="relief-value">1×</output><input id="terrain-relief" type="range" min="1" max="60" step="1" value="1" aria-label="Terrain exaggeration"></label><div class="lab-sun-row"><button id="earth-lighting">◐ CINEMATIC SUN</button><button id="earth-bloom" class="selected" aria-pressed="true">✧ BLOOM</button></div><label class="craft-select-label">INSPECT ORBITAL HARDWARE<select id="craft-select"><option value="">Choose a spacecraft ↗</option>${ORBITAL_CRAFT.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select></label><label class="craft-select-label">ORBITAL SIMULATION<select id="orbit-speed"><option value="0">Paused</option><option value="1">1× real-time period</option><option value="60" selected>60× time / circular orbits</option><option value="600">600× time / circular orbits</option></select></label><label class="craft-select-label volcano-select">EXPLORE A VOLCANIC SITE<select id="volcano-select"><option value="">Choose a volcano ↗</option>${VOLCANOES.map((v,i)=>`<option value="${i}">${v.name} · ${v.region}</option>`).join('')}</select></label><details class="earth-source-files"><summary>SHOGGOTH / RECEIPTS ↗</summary><button data-case="cables">01 / The cloud is a wet hose.</button><button data-case="seeds">02 / Freeze the seeds. Torch the farm.</button><button data-case="ocean">03 / Unexplored. Already staked.</button></details><div class="lab-footnote">Hardware enlarged · flights, auroras, lightning & eruptions illustrated. ISS position uses telemetry when available. Click hardware or aircraft for a brief.</div></div>`;document.getElementById('hud').append(lab);
  const caption=document.createElement('div');caption.id='earth-shot-caption';caption.innerHTML='<span>01 / THE BLUE MARBLE</span><strong>Stunning planet. Zero self-awareness.</strong><small>ORBIT-COHERENT SUNLIGHT · TERRAIN EXAGGERATED</small>';document.getElementById('hud').append(caption);
  this.caption=caption;
  const sky=document.createElement('nav');sky.className='earth-neighbours';sky.setAttribute('aria-label','Explore the Earth neighbourhood');sky.innerHTML=`<span>THE NEIGHBOURHOOD <small>TRUE SCALE / REAL WORLDS</small></span><button data-neighbour="earth">⊕ HOME</button><button data-neighbour="wide">◎ SYSTEM</button>${['sun','moon','mercury','venus','mars','jupiter','saturn','uranus','neptune'].map(id=>{const b=this.neighbourhood.get(id);return `<button data-neighbour="${id}" title="Inspect ${b.data.name} in the Earth scene">${b.data.name.replace('The ','')}</button>`;}).join('')}`;document.getElementById('hud').append(sky);
  const time=document.createElement('div');time.className='celestial-controls';time.innerHTML='<label>CELESTIAL TIME <select id="celestial-speed"><option value="0">Paused</option><option value="0.000011574074074">Real time</option><option value="0.005" selected>Gentle · 1 day / 200 sec</option><option value="0.05">Explore · 1 day / 20 sec</option><option value="1">1 day / second</option><option value="10">10 days / second</option><option value="30">30 days / second</option></select></label><output id="celestial-date"></output><button id="celestial-now">RESET TO NOW</button><span>TRUE RADII & DISTANCES · LABELS LOCATE SMALL BODIES</span>';document.getElementById('hud').append(time);
  const labels=document.createElement('div');labels.id='celestial-labels';document.getElementById('hud').append(labels);this.skyLabels=[];
  for(const b of [...this.neighbourhood.bodies,this.neighbourhood.sun,this.neighbourhood.moon,this.neighbourhood.earth,...this.neighbourhood.bodies.flatMap(p=>p.moons.items)]){const el=document.createElement('button');el.className='celestial-locator';el.textContent=b.data.name;el.onclick=()=>this.focusNeighbour(b.data.id);labels.append(el);this.skyLabels.push({body:b,el});}
  this.bind();if(this.neighbourhood.paused)document.getElementById('celestial-speed').value='0';
  this.controls.addEventListener('start',()=>{this.transition=null;this.controls.enabled=true;});
  const toggle=document.createElement('button');toggle.id='earth-tools-toggle';toggle.textContent='☷ EARTH CONTROLS';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','earth-mobile-tools');document.getElementById('hud').append(toggle);
  const drawer=document.createElement('section');drawer.id='earth-mobile-tools';drawer.hidden=true;document.getElementById('hud').append(drawer);
  const moving=[lab,scenes,document.querySelector('.spectral-controls'),document.querySelector('.hud-layers')].filter(Boolean).map(el=>{const marker=document.createComment('desktop controls');el.before(marker);return {el,marker};});
  toggle.onclick=()=>{drawer.hidden=!drawer.hidden;toggle.textContent=drawer.hidden?'☷ EARTH CONTROLS':'× CLOSE CONTROLS';toggle.setAttribute('aria-expanded',String(!drawer.hidden));};
  const responsive=()=>{for(const {el,marker} of moving){if(innerWidth<=900)drawer.append(el);else marker.after(el);}if(innerWidth<=900){document.getElementById('earth-lab-body').hidden=false;document.getElementById('earth-lab-collapse').setAttribute('aria-expanded','true');}else drawer.hidden=true;};responsive();window.addEventListener('resize',responsive);

 }
 bind(){
  document.querySelectorAll('[data-neighbour]').forEach(b=>b.onclick=()=>b.dataset.neighbour==='earth'?this.select('marble'):b.dataset.neighbour==='wide'?this.wideOrbit():this.focusNeighbour(b.dataset.neighbour));
  document.querySelectorAll('[data-earth-shot]').forEach(b=>b.onclick=()=>this.select(b.dataset.earthShot));
  document.getElementById('aurora-power').oninput=e=>{this.globe.uniforms.uAuroraPower.value=+e.target.value;document.getElementById('aurora-value').textContent=e.target.value;};
  document.getElementById('terrain-relief').oninput=e=>this.setRelief(+e.target.value);
  document.querySelectorAll('[data-earth-effect]').forEach(b=>b.onclick=()=>{
   const name=b.dataset.earthEffect,target=name==='satellites'?this.orbits.group:name==='clouds'?this.globe.clouds:name==='aurora'?this.globe.aurora:this.life[name];target.visible=!target.visible;b.classList.toggle('selected',target.visible);b.setAttribute('aria-pressed',String(target.visible));
   if(name==='volcanoes')document.querySelector('.volcano-select').hidden=!target.visible;
   if(name==='satellites'&&!target.visible&&this.follow)this.select('marble');
  });
  document.getElementById('earth-lighting').onclick=()=>{
   if(this.globe.lightingMode==='cinematic'){this.globe.setSunFromDate(new Date());this.setLightingLabel('UTC SUN / NOW');}
   else{this.globe.setLighting(...SHOTS[this.shot].sun);this.setLightingLabel('CINEMATIC SUN');}
  };
  document.getElementById('celestial-speed').onchange=e=>{this.neighbourhood.speed=+e.target.value;this.neighbourhood.paused=+e.target.value===0;};
  document.getElementById('celestial-now').onclick=()=>this.neighbourhood.resetDate();
  document.getElementById('orbit-speed').onchange=e=>this.orbits.timeScale=+e.target.value;
  document.getElementById('volcano-select').onchange=e=>{if(e.target.value!=='')this.focusVolcano(+e.target.value);};
  document.getElementById('craft-select').onchange=e=>{if(e.target.value)this.focusCraft(e.target.value);};
  document.getElementById('earth-lab-collapse').onclick=e=>{const body=document.getElementById('earth-lab-body');body.hidden=!body.hidden;e.currentTarget.textContent=body.hidden?'+':'−';e.currentTarget.setAttribute('aria-expanded',String(!body.hidden));};
 }
 setLightingLabel(label){document.getElementById('earth-lighting').textContent='◐ '+label;document.getElementById('sun-label').textContent=label==='CINEMATIC SUN'?'CINEMATIC': 'NOW · UTC';document.getElementById('sun-offset').value='0';}
 setRelief(x){this.globe.uniforms.uDisplaceScale.value=.0014*x;this.globe.uniforms.uRelief.value=.9+Math.log(x)*.36;document.getElementById('terrain-relief').value=x;document.getElementById('relief-value').textContent=x+'×';}
 clear(){this.sunrise=null;this.camera.near=.01;this.camera.updateProjectionMatrix();const drawer=document.getElementById('earth-mobile-tools');if(drawer){drawer.hidden=true;const toggle=document.getElementById('earth-tools-toggle');toggle.textContent='☷ EARTH CONTROLS';toggle.setAttribute('aria-expanded','false');}this.follow=null;this.previousFollow=null;this.transition=null;this.controls.target.set(0,0,0);this.controls.minDistance=1.08;this.controls.maxDistance=5e6;document.getElementById('craft-select').value='';document.body.classList.remove('neighbour-focus');this.neighbourhood.pathsVisible=false;this.neighbourhood.moonPathsBody=null;document.querySelectorAll('[data-neighbour]').forEach(b=>b.classList.remove('selected'));}
 select(id,animate=true){
  const p=SHOTS[id];if(!p)return;this.onStart();this.clear();this.shot=id;this.setRelief(p.relief);this.globe.uniforms.uViewMode.value=0;this.globe.uniforms.uCloudDensity.value=p.cloud;this.globe.uniforms.uAuroraPower.value=p.aurora;document.getElementById('aurora-power').value=p.aurora;document.getElementById('aurora-value').textContent=p.aurora;this.globe.setLighting(...p.sun);this.setLightingLabel('CINEMATIC SUN');
  this.globe.aurora.visible=true;this.globe.clouds.visible=true;
  if(id==='fire'){this.life.volcanoes.visible=true;this.syncEffect('volcanoes',true);document.querySelector('.volcano-select').hidden=false;}
  this.syncEffect('aurora',true);this.syncEffect('clouds',true);
  document.querySelectorAll('[data-spectrum]').forEach(b=>{b.classList.toggle('selected',b.dataset.spectrum==='0');b.setAttribute('aria-pressed',String(b.dataset.spectrum==='0'));});
  document.querySelectorAll('[data-earth-shot]').forEach(b=>b.classList.toggle('selected',b.dataset.earthShot===id));
  if(p.sunrise){this.startSunrise(p,animate);this.caption.innerHTML=`<span>${p.tag}</span><strong>${p.name}</strong><small>SUN RISING OVER THE LIMB · ATMOSPHERE THICKENED FOR VISIBILITY</small>`;return;}
  this.scene.updateMatrixWorld(true);const to=geoVector(p.lat,p.lon,innerWidth<=900&&id!=='relief'&&!p.horizon?Math.max(p.distance,1.1/Math.sin(Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))*this.camera.aspect))):p.distance).applyMatrix4(this.globe.earth.matrixWorld);
  const target=p.horizon?geoVector(30,-10,.98).applyMatrix4(this.globe.earth.matrixWorld):new THREE.Vector3();
  if(p.horizon)this.controls.minDistance=.1;
  if(animate)this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:target};else{this.camera.position.copy(to);this.controls.target.copy(target);this.camera.lookAt(target);this.controls.update();}
  this.caption.innerHTML=`<span>${p.tag}</span><strong>${p.name}</strong><small>${id==='fire'?'ILLUSTRATIVE ERUPTIONS / NOT LIVE ALERTS':'ORBIT-COHERENT SUNLIGHT · TERRAIN '+p.relief+'×'}</small>`;
 }
 // Camera just above the limb, looking along the horizon; the Sun climbs from
 // behind the planet. Angles are in the Earth frame, then carried to world space.
 startSunrise(p,animate=true){
  const C=geoVector(p.lat,p.lon,p.distance),c=C.clone().normalize();
  const N=new THREE.Vector3(0,1,0).addScaledVector(c,-c.y).normalize();
  const theta=Math.acos(1/p.distance),T=c.clone().multiplyScalar(Math.cos(theta)).addScaledVector(N,Math.sin(theta));
  const D=T.clone().sub(C).normalize(),U=T.clone().addScaledVector(D,-T.dot(D)).normalize();
  this.sunrise={D,U,angle:-1.4,rate:.16};this.tickSunrise(0);
  this.scene.updateMatrixWorld(true);const m=this.globe.earth.matrixWorld;
  const to=C.clone().applyMatrix4(m),target=T.clone().addScaledVector(U,.1).applyMatrix4(m);
  this.controls.minDistance=.1;
  if(animate)this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:target};else{this.camera.position.copy(to);this.controls.target.copy(target);this.camera.lookAt(target);this.controls.update();}
 }
 tickSunrise(delta){
  const s=this.sunrise;if(!s)return;s.angle=Math.min(3.2,s.angle+delta*s.rate*(s.angle<.6?1:2.2));
  const a=THREE.MathUtils.degToRad(s.angle),S=s.D.clone().multiplyScalar(Math.cos(a)).addScaledVector(s.U,Math.sin(a)).normalize();
  this.globe.setLighting(THREE.MathUtils.radToDeg(Math.asin(S.y)),THREE.MathUtils.radToDeg(Math.atan2(-S.z,S.x)));
 }
 syncEffect(name,on){const b=document.querySelector(`[data-earth-effect="${name}"]`);b?.classList.toggle('selected',on);b?.setAttribute('aria-pressed',String(on));}
 focusVolcano(index){
  const site=this.life.volcanicSites[index];if(!site)return;this.onStart();this.clear();this.setRelief(20);
  this.globe.uniforms.uCloudDensity.value=.15;this.globe.setLighting(site.data.lat+20,site.data.lon-45);this.setLightingLabel('CINEMATIC SUN');
  this.scene.updateMatrixWorld(true);const to=geoVector(site.data.lat,site.data.lon,1.32).applyMatrix4(this.globe.earth.matrixWorld);
  this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:new THREE.Vector3()};
  this.caption.innerHTML=`<span>VOLCANIC SITE / ILLUSTRATIVE ERUPTION</span><strong>${esc(site.data.name)} · ${esc(site.data.region)}</strong><small><button id="volcano-details">GEOLOGY & PRIMARY SOURCE ↗</button></small>`;
  document.getElementById('volcano-details').onclick=()=>this.showInfo(site.root.userData.info);
 }
 wideOrbit(){
  this.onStart();this.clear();this.scene.updateMatrixWorld(true);document.body.classList.add('neighbour-focus');
  this.neighbourhood.pathsVisible=true;
  const {center,radius}=this.neighbourhood.systemFrame();const to=center.clone().add(new THREE.Vector3(.2,.85,1).normalize().multiplyScalar(radius*(innerWidth<900?7:3.2)));
  this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:center};
  this.caption.innerHTML='<span>SUN-CENTRED ORBITS / EARTH-CENTRED CAMERA FRAME</span><strong>Your postcode in the void.</strong><small>TRUE RADII & DISTANCES · JPL APPROXIMATE PLANETARY POSITIONS · USE LABELS TO FOCUS</small>';
  document.querySelector('[data-neighbour="wide"]').classList.add('selected');
 }
 focusNeighbour(id){
  const body=this.neighbourhood.get(id);if(!body)return;this.onStart();this.clear();this.follow=body;this.neighbourhood.pathsVisible=false;this.scene.updateMatrixWorld(true);document.body.classList.add('neighbour-focus');
  const position=body.mesh.getWorldPosition(new THREE.Vector3());
  const approach=id==='sun'?this.camera.position.clone().sub(position).normalize():this.globe.sunMesh.getWorldPosition(new THREE.Vector3()).sub(position).normalize().add(new THREE.Vector3(0,.2,.2)).normalize();
  const distance=body.radius*(innerWidth<900?8:3.8);
  const to=position.clone().addScaledVector(approach,distance);
  this.camera.near=Math.min(.01,body.radius*.02);this.camera.updateProjectionMatrix();this.controls.minDistance=body.radius*1.6;this.controls.maxDistance=5e6;
  if(this.camera.position.distanceTo(position)>distance*100){this.camera.position.copy(position).addScaledVector(approach,distance*1.7);this.controls.target.copy(position);}
  this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:position};this.previousFollow=position.clone();
  this.caption.innerHTML=`<span>${body.data.kind}</span><strong>${body.data.name}</strong><small>DRAG TO ORBIT · <button id="neighbour-details">FIELD NOTES & SOURCE ↗</button></small>`;
  document.getElementById('neighbour-details').onclick=()=>this.showInfo(body.info);
  const actions=document.createElement('div');actions.className='neighbour-actions';
  const back=document.createElement('button');back.textContent='⊕ EARTH';back.onclick=()=>this.select('marble');actions.append(back);
  const recenter=document.createElement('button');recenter.textContent='↺ RECENTER';recenter.onclick=()=>this.focusNeighbour(id);actions.append(recenter);
  for(const [label,factor] of [['＋',.7],['−',1.4]]){const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-label',factor<1?'Zoom in':'Zoom out');b.onclick=()=>{this.transition=null;const offset=this.camera.position.clone().sub(this.controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,this.controls.minDistance,this.controls.maxDistance));this.camera.position.copy(this.controls.target).add(offset);};actions.append(b);}
  if(body.moons?.items.length){const select=document.createElement('select');select.setAttribute('aria-label','Explore natural moons');select.innerHTML='<option value="">Moons…</option><option value="system">Planet & moon orbits</option>'+body.moons.items.map(m=>`<option value="${m.data.id}">${m.data.name}</option>`).join('');select.onchange=()=>{if(select.value==='system'){this.neighbourhood.moonPathsBody=body.data.id;const center=body.mesh.getWorldPosition(new THREE.Vector3()),distance=Math.max(...body.moons.items.map(m=>m.distance))*(innerWidth<900?7:3);this.transition={from:this.camera.position.clone(),to:center.clone().add(new THREE.Vector3(0,distance*.65,distance)),time:0,targetFrom:this.controls.target.clone(),targetTo:center};}else if(select.value)this.focusNeighbour(select.value);};actions.append(select);}
  this.caption.append(actions);

  document.querySelector(`[data-neighbour="${id}"]`)?.classList.add('selected');
 }
 focusCraft(id){
  const craft=this.orbits.getCraft(id);if(!craft)return;this.onStart();this.clear();this.follow=craft;this.orbits.group.visible=true;this.syncEffect('satellites',true);this.scene.updateMatrixWorld(true);
  const position=craft.mesh.getWorldPosition(new THREE.Vector3()),up=position.clone().normalize(),tangent=new THREE.Vector3().crossVectors(up,new THREE.Vector3(0,1,0)).normalize();
  const to=position.clone().addScaledVector(up,.26).addScaledVector(tangent,.25).add(new THREE.Vector3(0,.10,0));
  this.controls.minDistance=.13;this.controls.maxDistance=3;
  this.transition={from:this.camera.position.clone(),to,time:0,targetFrom:this.controls.target.clone(),targetTo:position};this.previousFollow=position.clone();
  this.globe.setLighting(20,Math.atan2(craft.mesh.position.z,-craft.mesh.position.x)*180/Math.PI-220);this.setLightingLabel('CINEMATIC SUN');
  document.getElementById('craft-select').value=id;document.querySelectorAll('[data-earth-shot]').forEach(b=>b.classList.remove('selected'));
  this.caption.innerHTML=`<span>ORBITAL HARDWARE STUDY / ${craft.data.kind}</span><strong>${craft.data.name}</strong><small>DRAG TO ORBIT CRAFT · HARDWARE ENLARGED · <button id="craft-details">MISSION DETAILS ↗</button></small>`;
  document.getElementById('craft-details').onclick=()=>this.showInfo({...craft.mesh.userData.info,source:craft.data.source});
 }
 updateLabels(){
  const p=new THREE.Vector3(),occupied=[];for(const {body,el} of this.skyLabels){const allowed=document.body.classList.contains('neighbour-focus')&&((!this.follow&&!body.distance)||(this.follow?.moons?.items.includes(body)));body.mesh.getWorldPosition(p);p.project(this.camera);const show=allowed&&p.z>-1&&p.z<1&&Math.abs(p.x)<.96&&Math.abs(p.y)<.9;const box=show?placeLabel((p.x*.5+.5)*innerWidth,(-p.y*.5+.5)*innerHeight,el.offsetWidth||85,28,occupied,{left:16,top:240,right:innerWidth-16,bottom:innerHeight-180}):null;el.hidden=!box;if(box){el.style.left=box.x+'px';el.style.top=box.y+'px';}}

 }
 get controlling(){return !!(this.follow||this.transition);}
 updateCamera(delta){
  let followPos=null;if(this.follow){this.scene.updateMatrixWorld(true);followPos=this.follow.mesh.getWorldPosition(new THREE.Vector3());}
  if(this.transition){
   const t=this.transition;t.time+=Math.min(delta,.35);const f=Math.min(1,t.time/(t.duration||1.8)),ease=t.ease==='out'?1-Math.pow(1-f,3):f*f*(3-2*f);
   if(this.follow&&followPos){const shift=followPos.clone().sub(t.targetTo);t.to.add(shift);t.targetTo.copy(followPos);}
   // A spherical path avoids cutting through Earth between geographic presets.
   {const start=t.from.clone().normalize(),end=t.to.clone().normalize(),q=new THREE.Quaternion().setFromUnitVectors(start,end);start.applyQuaternion(new THREE.Quaternion().slerp(q,ease));this.camera.position.copy(start.multiplyScalar(THREE.MathUtils.lerp(t.from.length(),t.to.length(),ease)));}
   this.controls.target.lerpVectors(t.targetFrom,t.targetTo,ease);this.camera.lookAt(this.controls.target);this.controls.enabled=true;if(f===1){this.transition=null;this.controls.enabled=true;}
  }else if(this.follow&&followPos){if(this.previousFollow)this.camera.position.add(followPos.clone().sub(this.previousFollow));this.controls.target.copy(followPos);this.controls.enabled=true;this.controls.update();}
  if(followPos)this.previousFollow=followPos;
 }
 showInfo(info){
  if(this.hud)this.hud.wikiRequest=(this.hud.wikiRequest||0)+1;
  const panel=document.getElementById('wiki-panel');panel.classList.add('open');document.getElementById('wiki-content').innerHTML=`<div class="dossier-tag">${esc(info.cat)}</div><h2>${esc(info.title)}</h2><p>${esc(info.detail)}</p><div class="source-note">${esc(info.stats)}</div>${info.source?`<a class="wiki-link" href="${esc(info.source)}" target="_blank" rel="noopener noreferrer">PRIMARY SOURCE / EXPLORE THE SCIENCE ↗</a>`:''}<div class="dossier-quote">${esc(info.shoggoth)}</div><div class="source-note">SHOGGOTH EDITORIAL / SATIRE</div>`;
 }
}
