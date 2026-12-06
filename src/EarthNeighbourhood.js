import * as THREE from 'three';
import { BODIES } from './planetData.js';
import { geoVector } from './Globe.js';
import { AU,EARTH_KM,epochDays,heliocentric,ROTATION_DAYS } from './celestialPhysics.js';
import { naturalMaterial,bindSun } from './NaturalMaterial.js';
import { PlanetMoons } from './PlanetMoons.js';
import { LITE_GRAPHICS, sharedTexture } from './textureCache.js';
export class EarthNeighbourhood {
 constructor(scene,globe,orbits){
  Object.assign(this,{scene,globe,orbits});this.group=new THREE.Group();scene.add(this.group);this.bodies=[];this.days=epochDays();this.startDays=this.days;this.speed=.005;this.paused=matchMedia('(prefers-reduced-motion: reduce)').matches;this.orientation=new THREE.Quaternion();this.pathsVisible=false;this.paths=new THREE.Group();scene.add(this.paths);
  const moonMap=orbits.moonMesh.material.map,segments=LITE_GRAPHICS?48:96;
  for(const data of BODIES.filter(p=>!['earth','sun'].includes(p.id))){
   const r=data.km/EARTH_KM,map=sharedTexture(data.texture);
   const root=new THREE.Group(),axis=new THREE.Group();axis.rotation.z=THREE.MathUtils.degToRad(data.tilt||0);root.add(axis);this.group.add(root);
   const surface=new THREE.Mesh(new THREE.SphereGeometry(r,segments,segments/1.5),naturalMaterial(map));axis.add(surface);bindSun(surface,globe.sunMesh);
   let extent=r;
   if(data.rings){
    const inner=(data.id==='saturn'?66900:38000)/EARTH_KM,outer=(data.id==='saturn'?140180:51149)/EARTH_KM,geometry=new THREE.RingGeometry(inner,outer,192),pos=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,(Math.hypot(pos.getX(i),pos.getY(i))-inner)/(outer-inner),.5);
    const ringMap=sharedTexture('saturn_ring_2k.png');
    const ringMat=naturalMaterial(ringMap);Object.assign(ringMat,{side:THREE.DoubleSide,transparent:true,depthWrite:false});const ring=new THREE.Mesh(geometry,ringMat);ring.rotation.x=Math.PI/2;axis.add(ring);bindSun(ring,globe.sunMesh,root,r);extent=outer;
   }
   const info={cat:data.kind,title:data.name,detail:data.fact+' '+data.detail,source:data.source,stats:`DIAMETER ≈ ${(data.km*2).toLocaleString()} KM · TRUE SIZE & DISTANCE · JPL APPROXIMATE ORBIT`,shoggoth:data.verdict};root.userData.info=info;
   const moons=new PlanetMoons(root,data,globe.sunMesh,moonMap);
   this.bodies.push({mesh:root,surface,axis,data,radius:extent,info,moons});
  }
  this.earth={mesh:globe.earth,data:{id:'earth',name:'Earth',kind:'OUR HOME WORLD'},radius:1,info:{cat:'TERRESTRIAL PLANET',title:'Earth',detail:'Our only inhabited world. Mean radius 6,371 km.',stats:'TRUE SIZE & DISTANCE',source:'https://science.nasa.gov/earth/',shoggoth:'One biosphere. No replacement parts.'}};
  this.sun={mesh:globe.sunMesh,data:{id:'sun',name:'The Sun',kind:'SOLAR PHOTOSPHERE'},radius:695700/EARTH_KM,info:globe.sunMesh.userData.info};
  this.moon={mesh:orbits.moonMesh,data:{id:'moon',name:'The Moon',kind:'EARTH’S NATURAL SATELLITE'},radius:1737.4/EARTH_KM,info:orbits.moonMesh.userData.info};
  const moonMaterial=naturalMaterial(moonMap);orbits.moonMesh.material.dispose();orbits.moonMesh.material=moonMaterial;bindSun(orbits.moonMesh,globe.sunMesh,globe.earth,1);
  this.orient(globe.sunDir);
  globe.orbitLighting=direction=>this.orient(direction);
  for(const data of BODIES.filter(p=>p.id!=='sun')){
   const points=Array.from({length:257},(_,i)=>new THREE.Vector3(...heliocentric(data.id,this.days,i/256*Math.PI*2)));
   const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:data.color,transparent:true,opacity:.28,depthWrite:false}));this.paths.add(path);
  }
  this.update(0);
 }
 orient(direction){const toSun=new THREE.Vector3(...heliocentric('earth',this.days)).negate().normalize();this.orientation.setFromUnitVectors(toSun,direction.clone().normalize());}
 resize(){}
 get(id){return id==='earth'?this.earth:id==='sun'?this.sun:id==='moon'?this.moon:this.bodies.find(b=>b.data.id===id)||this.bodies.flatMap(b=>b.moons.items).find(m=>m.data.id===id);}
 get targets(){return [this.sun.mesh,this.moon.mesh,...this.bodies.flatMap(b=>[b.axis,...b.moons.items.map(m=>m.mesh)])];}
 resetDate(){this.days=epochDays();this.startDays=this.days;this.update(0);}
 update(delta){
  if(!this.paused)this.days=Math.min(epochDays(Date.UTC(2049,11,31)),this.days+Math.min(delta,.25)*this.speed);
  const earth=new THREE.Vector3(...heliocentric('earth',this.days));
  this.globe.sunMesh.position.copy(earth).negate().applyQuaternion(this.orientation);
  this.globe.sunDir.copy(this.globe.sunMesh.position).normalize();this.globe.light.position.copy(this.globe.sunDir).multiplyScalar(5);this.globe.sunLight.position.copy(this.globe.sunMesh.position);
  this.paths.position.copy(this.globe.sunMesh.position);this.paths.quaternion.copy(this.orientation);this.paths.visible=this.pathsVisible;
  for(const b of this.bodies){b.mesh.position.set(...heliocentric(b.data.id,this.days)).sub(earth).applyQuaternion(this.orientation);b.axis.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1),THREE.MathUtils.degToRad(b.data.tilt||0)).premultiply(this.orientation);b.surface.rotation.y=(this.days-this.startDays)/Math.abs(ROTATION_DAYS[b.data.id])*Math.PI*2;b.moons.group.quaternion.copy(b.axis.quaternion);b.moons.update(this.days-this.startDays,this.moonPathsBody===b.data.id);}
  this.orbits.setLunarTime(this.days-this.startDays,this.orientation);
  const status=document.getElementById('celestial-date');if(status)status.textContent=new Date(Date.UTC(2000,0,1,12)+this.days*86400000).toISOString().slice(0,16).replace('T',' ')+' UTC';
 }
 systemFrame(){const center=this.sun.mesh.getWorldPosition(new THREE.Vector3()),radius=31*AU;return {center,radius};}
}
