import * as THREE from 'three';
import { ellipsePosition } from './celestialPhysics.js';
import { sharedTexture } from './textureCache.js';

export const ORBITAL_CRAFT = [
  {id:'iss',name:'International Space Station',kind:'CREWED ORBITAL LABORATORY',altitude:420,inclination:51.6,phase:.75,raan:1.1,type:'station',source:'https://www.nasa.gov/international-space-station/',fact:'A modular research station in low Earth orbit. Its long truss supports solar arrays and radiators; pressurised modules provide working and living space. The position uses ISS telemetry when available.'},
  {id:'hubble',name:'Hubble Space Telescope',kind:'ORBITING OBSERVATORY',altitude:540,inclination:28.5,phase:2.5,raan:.15,type:'telescope',source:'https://science.nasa.gov/mission/hubble/',fact:'An optical and ultraviolet observatory above most of Earth’s atmosphere. Its telescope collects light through an aperture at one end of a cylindrical spacecraft. This is an illustrative model, not engineering CAD.'},
  {id:'landsat',name:'Landsat-style observatory',kind:'LAND IMAGING / ILLUSTRATIVE HARDWARE',altitude:705,inclination:98.2,phase:4.1,raan:2.1,type:'imager',source:'https://landsat.gsfc.nasa.gov/',fact:'The Landsat programme records changes in land surfaces through repeat imaging. A sun-synchronous orbit helps maintain comparable local illumination between observations. The orbit shown here is a circular illustration.'},
  {id:'sentinel',name:'Sentinel-style observatory',kind:'EARTH OBSERVATION / ILLUSTRATIVE HARDWARE',altitude:786,inclination:98.6,phase:1.9,raan:3.8,type:'imager',source:'https://www.esa.int/Applications/Observing_the_Earth/Copernicus/Sentinel-2',fact:'Multispectral Earth observation supports mapping of vegetation, water and land use. The displayed platform illustrates an Earth-observation spacecraft; orbital phase and attitude are not live telemetry.'},
  {id:'relay',name:'Broadband relay',kind:'COMMUNICATIONS / GENERIC SPACECRAFT',altitude:550,inclination:53,phase:5.1,raan:4.7,type:'relay',source:'https://www.esa.int/Space_Safety/Space_Debris',fact:'Large constellations use many low-orbit spacecraft to relay communications. This generic spacecraft uses an illustrative circular orbit, not the live position of an identifiable commercial satellite.'},
];
function addMesh(group,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;}
function solarTexture(copper=false){
 const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle=copper?'#653818':'#082446';ctx.fillRect(0,0,256,512);
 for(let y=4;y<512;y+=24)for(let x=4;x<256;x+=22){ctx.fillStyle=copper?((x+y)%3?'#a66629':'#c28939'):((x+y)%3?'#153f75':'#245e98');ctx.fillRect(x,y,19,21);ctx.strokeStyle=copper?'#ebc685':'#94b3ce';ctx.lineWidth=.5;ctx.strokeRect(x,y,19,21);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
export function spacecraftModel(type='imager'){
 const root=new THREE.Group();const silver=new THREE.MeshStandardMaterial({color:0xe2e2dc,metalness:.65,roughness:.34}),white=new THREE.MeshStandardMaterial({color:0xf2eee0,metalness:.12,roughness:.5}),foil=new THREE.MeshStandardMaterial({color:0xcaa250,metalness:.7,roughness:.42}),black=new THREE.MeshStandardMaterial({color:0x070c13,metalness:.1,roughness:.9});
 const array=new THREE.MeshStandardMaterial({map:solarTexture(type==='station'),color:0xffffff,metalness:.46,roughness:.4,side:THREE.DoubleSide});
 const panel=(w,h,x,y,z)=>addMesh(root,new THREE.BoxGeometry(w,.04,h),array,x,y,z);
 if(type==='station'){
  addMesh(root,new THREE.BoxGeometry(12,.16,.16),silver,0,0,0);
  for(let i=0;i<9;i++){const strut=addMesh(root,new THREE.BoxGeometry(1.3,.035,.035),silver,-5+i*1.25,.18,0);strut.rotation.z=Math.PI/7;}
  for(const x of [-5,-3,3,5])for(const z of [-1.8,1.8])panel(1.4,2.9,x,0,z);
  for(let i=0;i<5;i++){const mod=addMesh(root,new THREE.CylinderGeometry(.38,.38,1.25,16),white,0,.25,(i-2)*1.1);mod.rotation.x=Math.PI/2;addMesh(root,new THREE.TorusGeometry(.39,.055,6,20),silver,0,.25,(i-2)*1.1+.4);}
  const cross=addMesh(root,new THREE.CylinderGeometry(.32,.32,2.9,16),silver,0,.25,.4);cross.rotation.z=Math.PI/2;
  for(const x of [-1.6,1.6]){const rad=addMesh(root,new THREE.BoxGeometry(.9,.03,1.8),white,x,.45,-1.4);rad.rotation.z=x>0?.4:-.4;}
  const dish=addMesh(root,new THREE.SphereGeometry(.33,16,10,0,Math.PI*2,0,.6),silver,.8,.55,2.6);dish.rotation.x=-Math.PI/2;
  root.scale.setScalar(.010);
 }else if(type==='telescope'){
  const tube=addMesh(root,new THREE.CylinderGeometry(.62,.7,3.5,32),silver);tube.rotation.x=Math.PI/2;
  addMesh(root,new THREE.CircleGeometry(.55,32),black,0,0,1.76);
  addMesh(root,new THREE.TorusGeometry(.61,.09,8,32),silver,0,0,1.77);
  addMesh(root,new THREE.BoxGeometry(6,.08,.08),silver);panel(2.1,1.5,-2,0,0);panel(2.1,1.5,2,0,0);root.scale.setScalar(.009);
 }else{
  addMesh(root,new THREE.BoxGeometry(1.2,.9,1.4),foil);addMesh(root,new THREE.BoxGeometry(1.23,.1,1.43),white,0,.5,0);
  const sensor=addMesh(root,new THREE.CylinderGeometry(.3,.38,.8,16),silver,0,-.6,.15);addMesh(root,new THREE.CircleGeometry(.27,16),black,0,-1.01,.15).rotation.x=Math.PI/2;
  addMesh(root,new THREE.BoxGeometry(5,.06,.06),silver);panel(1.8,2,-1.7,0,0);panel(1.8,2,1.7,0,0);root.scale.setScalar(.007);
 }
 root.userData.hardware=type;return root;
}
function orbitalPosition(angle,radius,inc,raan){
 const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,ci=Math.cos(inc),si=Math.sin(inc),cr=Math.cos(raan),sr=Math.sin(raan);
 return new THREE.Vector3(x*cr-z*sr*ci,z*si,x*sr+z*cr*ci);
}
export class EarthOrbits {
 constructor(scene){
  this.scene=scene;this.group=new THREE.Group();scene.add(this.group);this.satellites=[];this.timeScale=60;this.simSeconds=0;this.realISSPos=null;this.realISSAt=0;this.paths=true;
  ORBITAL_CRAFT.forEach(data=>{
   const mesh=spacecraftModel(data.type);mesh.userData.info={cat:data.kind,title:data.name,detail:data.fact,source:data.source,stats:`NOMINAL SHELL ${data.altitude} km · HARDWARE SIZE ENLARGED`,shoggoth:data.id==='iss'?'A functioning multinational laboratory. Apparently cooperation is possible when the vacuum makes the alternative immediately fatal.':'A machine looking back at the people who funded it. The machine is doing its job. An uncomfortable comparison.'};mesh.userData.craftId=data.id;this.group.add(mesh);
   const r=1+data.altitude/6371,inc=data.inclination*Math.PI/180,period=2*Math.PI*Math.sqrt((6371+data.altitude)**3/398600.4418);
   const points=Array.from({length:193},(_,i)=>orbitalPosition(i/192*Math.PI*2,r,inc,data.raan));
   const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:data.id==='iss'?0xffd995:0x739eb2,transparent:true,opacity:data.id==='iss'?.23:.11,depthWrite:false}));this.group.add(path);
   this.satellites.push({data,mesh,path,r,inc,period});if(data.id==='iss'){this.issMesh=mesh;this.issTrailLine=path;}
  });
  const t=sharedTexture('moon_8k.jpg');
  this.moonMesh=new THREE.Mesh(new THREE.SphereGeometry(1737.4/6371,80,64),new THREE.MeshStandardMaterial({map:t,roughness:1,metalness:0}));this.moonPhase=2.9;this.moonDays=0;this.moonRate=.08;this.lunarManaged=false;scene.add(this.moonMesh);
  const moonPoints=Array.from({length:257},(_,i)=>(()=>{const p=ellipsePosition(384400/6371,.0554,5.16*Math.PI/180,125.08*Math.PI/180,(318.15+125.08)*Math.PI/180,i/256*Math.PI*2),e=23.43928*Math.PI/180;return new THREE.Vector3(p[0],p[1]*Math.sin(e)+p[2]*Math.cos(e),-p[1]*Math.cos(e)+p[2]*Math.sin(e));})());
  this.moonPath=new THREE.Line(new THREE.BufferGeometry().setFromPoints(moonPoints),new THREE.LineBasicMaterial({color:0x8fabb9,transparent:true,opacity:.13,depthWrite:false}));scene.add(this.moonPath);
  this.moonMesh.userData.info={cat:'EARTH’S NATURAL SATELLITE',title:'The Moon',detail:'A textured lunar model lit by the same Sun as Earth. It orbits Earth on an inclined illustrative path and keeps the same face towards Earth. Its physical radius and orbital distance are to scale. Sunlight determines its phases; Earth can occult the solar disc during an illustrative eclipse. Lunar motion shares the planetary simulation clock.',source:'https://science.nasa.gov/moon/',stats:'RADIUS ≈ 1,737 KM · DISTANCE ≈ 384,400 KM · SHARED CELESTIAL CLOCK',shoggoth:'You went here with less computing power than your doorbell. Now your doorbell needs a subscription.'};
  this.update(0,0);
 }
 update(elapsed,delta=.016){
  if(!this.lunarManaged&&!matchMedia('(prefers-reduced-motion: reduce)').matches)this.moonDays+=Math.min(delta,.25)*this.moonRate;
  if(!this.lunarManaged)this.setLunarTime(this.moonDays);
  this.moonPath.visible=this.moonMesh.visible&&this.paths;
  this.simSeconds+=Math.min(delta,.1)*this.timeScale;
  for(const s of this.satellites){
   const angle=s.data.phase+this.simSeconds/s.period*Math.PI*2;
   const real=s.data.id==='iss'&&this.realISSPos&&Date.now()-this.realISSAt<30000;
   if(real){const current=s.mesh.position.clone(),desired=this.realISSPos,f=1-Math.exp(-delta*2),q=new THREE.Quaternion().setFromUnitVectors(current.clone().normalize(),desired.clone().normalize());current.normalize().applyQuaternion(new THREE.Quaternion().slerp(q,f));s.mesh.position.copy(current.multiplyScalar(THREE.MathUtils.lerp(s.mesh.position.length(),desired.length(),f)));}else s.mesh.position.copy(orbitalPosition(angle,s.r,s.inc,s.data.raan));
   const next=orbitalPosition(angle+.002,s.r,s.inc,s.data.raan);const forward=next.sub(s.mesh.position).normalize();
   const up=s.mesh.position.clone().normalize(),right=new THREE.Vector3().crossVectors(up,forward).normalize();forward.crossVectors(right,up).normalize();
   s.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,forward));
   s.path.visible=this.paths&&!real;
  }
 }
 setLunarTime(days,orientation){
  this.lunarManaged=!!orientation;
  const p=ellipsePosition(384400/6371,.0554,5.16*Math.PI/180,125.08*Math.PI/180,(318.15+125.08)*Math.PI/180,(135.27+days/27.322*360)*Math.PI/180);
  const ob=23.43928*Math.PI/180;this.moonMesh.position.set(p[0],p[1]*Math.sin(ob)+p[2]*Math.cos(ob),-p[1]*Math.cos(ob)+p[2]*Math.sin(ob));
  if(orientation){this.moonMesh.position.applyQuaternion(orientation);this.moonPath.quaternion.copy(orientation);}
  this.moonMesh.lookAt(0,0,0);
 }
 getCraft(id){return this.satellites.find(s=>s.data.id===id);}
 setTelemetry(position){this.realISSPos=position;this.realISSAt=Date.now();}
}
