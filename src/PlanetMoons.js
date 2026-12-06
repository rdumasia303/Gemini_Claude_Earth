import * as THREE from 'three';
import { EARTH_KM } from './celestialPhysics.js';
import { naturalMaterial,bindSun } from './NaturalMaterial.js';
// Rounded sizes and mean orbital periods/radii: JPL satellite physical/mean tables.
// Circular paths and epoch phases are illustrative; they are not satellite ephemerides.
export const MOONS={
 earth:[["Moon",1737.4,384400,27.322,5.16,0xffffff]],
 mars:[['Phobos',11.08,9375,.3187,1.1,0x948477],['Deimos',6.2,23458,1.2624,1.8,0xa79a89]],
 jupiter:[['Io',1821.49,421800,1.7691,.04,0xd9c484],['Europa',1560.8,671100,3.5512,.47,0xd2c6b1],['Ganymede',2631.2,1070400,7.1546,.2,0xa99882],['Callisto',2410.3,1882700,16.689,.28,0x8f8b84]],
 saturn:[['Enceladus',252.1,238400,1.3702,.02,0xe7f0f1],['Rhea',763.5,527200,4.5175,.3,0xc4c8c9],['Titan',2574.73,1221900,15.9454,.3,0xd5ae61],['Iapetus',734.5,3561700,79.331,7.6,0xa19889]],
 uranus:[['Miranda',235.8,129900,1.4135,4.3,0xb7bfc1],['Ariel',578.9,190900,2.5204,.04,0xc5cccc],['Umbriel',584.7,266000,4.1442,.13,0x8f9699],['Titania',788.9,436300,8.7059,.08,0xaaa9a6],['Oberon',761.4,583500,13.4632,.07,0xa39b94]],
 neptune:[['Triton',1353.4,354800,5.877,157.3,0xc9b8b1],['Proteus',210,117600,1.1223,.04,0x9ba1a3]],
};
export class PlanetMoons{
 constructor(root,planet,sun,map){
  this.root=root;this.planet=planet;this.items=[];this.group=new THREE.Group();this.group.rotation.z=THREE.MathUtils.degToRad(planet.tilt||0);root.add(this.group);
  (MOONS[planet.id]||[]).forEach(([name,km,orbit,period,inclination,color],i)=>{
   const r=km/EARTH_KM,distance=orbit/EARTH_KM,inc=THREE.MathUtils.degToRad(inclination),mesh=new THREE.Mesh(new THREE.SphereGeometry(r,40,24),naturalMaterial(map,color));this.group.add(mesh);bindSun(mesh,sun,root,planet.km/EARTH_KM);
   const info={cat:`${planet.name.toUpperCase()} / NATURAL SATELLITE`,title:name,detail:`A natural satellite of ${planet.name}. Its size and orbital distance share the same physical scale as the planets. The orbit uses a rounded mean period; the initial phase and lunar surface texture are illustrative.`,stats:`RADIUS ${km.toLocaleString()} KM · ORBIT ${orbit.toLocaleString()} KM · PERIOD ${period} DAYS`,source:'https://ssd.jpl.nasa.gov/sats/elem/',shoggoth:'Another world quietly following the laws of physics. No lobbying budget required.'};mesh.userData.info=info;
   const points=Array.from({length:129},(_,j)=>new THREE.Vector3(Math.cos(j/128*Math.PI*2)*distance,Math.sin(j/128*Math.PI*2)*Math.sin(inc)*distance,Math.sin(j/128*Math.PI*2)*Math.cos(inc)*distance));
   const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x748795,transparent:true,opacity:.17,depthWrite:false}));this.group.add(path);
   this.items.push({mesh,radius:r,info,data:{id:name.toLowerCase(),name,kind:info.cat},distance,period,inc,phase:i*2.39996,path});
  });
 }
 update(days,showPaths=false){for(const m of this.items){const a=m.phase+days/m.period*Math.PI*2;m.mesh.position.set(Math.cos(a)*m.distance,Math.sin(a)*Math.sin(m.inc)*m.distance,Math.sin(a)*Math.cos(m.inc)*m.distance);m.mesh.lookAt(this.root.getWorldPosition(new THREE.Vector3()));m.path.visible=showPaths;}}
}
