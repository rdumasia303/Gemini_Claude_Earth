import { logMaterial } from './logMaterial.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { geoVector } from './Globe.js';

export const VOLCANOES=[
 {name:'Etna',lat:37.748,lon:14.999,id:211060,region:'Sicily, Italy',fact:'A large stratovolcano above eastern Sicily. Its summit craters and flank vents record repeated episodes of volcanic activity.'},
 {name:'Stromboli',lat:38.789,lon:15.213,id:211040,region:'Aeolian Islands, Italy',fact:'An island stratovolcano associated with the explosive style called Strombolian activity. Its slopes and vents are monitored for changes.'},
 {name:'Kīlauea',lat:19.421,lon:-155.287,id:332010,region:'Hawaiʻi, United States',fact:'A basaltic shield volcano with summit and rift-zone systems. Its behaviour is monitored by the USGS Hawaiian Volcano Observatory.'},
 {name:'Nyiragongo',lat:-1.52,lon:29.25,id:223030,region:'Democratic Republic of the Congo',fact:'A steep volcanic edifice near Lake Kivu. Its lava-lake history and proximity to Goma make monitoring especially important.'},
 {name:'Merapi',lat:-7.54,lon:110.446,id:263250,region:'Java, Indonesia',fact:'A stratovolcano whose activity includes lava-dome growth and collapse. Volcanic hazards affect the densely inhabited surrounding region.'},
 {name:'Sakurajima',lat:31.593,lon:130.657,id:282080,region:'Kyushu, Japan',fact:'A volcanic complex in the Aira caldera, across the bay from Kagoshima. Explosive activity can send ash into the atmosphere.'},
 {name:'Popocatépetl',lat:19.023,lon:-98.622,id:341090,region:'Central Mexico',fact:'A high stratovolcano southeast of Mexico City, closely watched for changes in seismicity, gas emissions and summit activity.'},
 {name:'Erta Ale',lat:13.602,lon:40.661,id:221080,region:'Afar, Ethiopia',fact:'A basaltic shield volcano in the East African Rift. It is known for its lava-lake history and setting in the Afar depression.'},
 {name:'Krakatau',lat:-6.102,lon:105.423,id:262000,region:'Sunda Strait, Indonesia',fact:'A volcanic island group between Java and Sumatra. The 1883 eruption and the later emergence of Anak Krakatau illustrate how quickly volcanic landscapes can change.'},
];
const AIRPORTS={LHR:[51.47,-.46],JFK:[40.64,-73.78],DXB:[25.25,55.36],SIN:[1.36,103.99],HND:[35.55,139.78],LAX:[33.94,-118.41],CDG:[49.01,2.55],HKG:[22.31,113.91],SYD:[-33.95,151.18],GRU:[-23.63,-46.66],LIS:[38.77,-9.13],ICN:[37.46,126.44],JNB:[-26.13,28.24],DEL:[28.56,77.1],SFO:[37.62,-122.38],FRA:[50.03,8.57]};
const ROUTES=['LHR-JFK','DXB-SIN','HND-LAX','CDG-HKG','JFK-LAX','SYD-SIN','LHR-DXB','CDG-JFK','GRU-LIS','ICN-HND','JNB-DXB','DEL-LHR','SFO-HND','FRA-SIN','JFK-SFO','SIN-DEL'];
function airplaneGeometry(){
 const body=new THREE.CylinderGeometry(.0007,.0009,.010,8);body.rotateX(Math.PI/2);
 const nose=new THREE.ConeGeometry(.0007,.003,8);nose.rotateX(Math.PI/2);nose.translate(0,0,.006);
 const wing=new THREE.BufferGeometry();wing.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.002,-.009,0,-.002,-.008,0,-.004,0,0,.002,-.008,0,-.004,0,0,-.001,0,0,.002,0,0,-.001,.008,0,-.004,0,0,.002,.008,0,-.004,.009,0,-.002],3));wing.computeVertexNormals();
 const tail=wing.clone();tail.scale(.42,1,.42);tail.translate(0,.0005,-.004);
 const fin=new THREE.BoxGeometry(.0002,.003,.002);fin.translate(0,.001,-.004);
 return mergeGeometries([body.toNonIndexed(),nose.toNonIndexed(),wing,tail,fin.toNonIndexed()].map(g=>{g.deleteAttribute('uv');return g;}));
}
export class LivingEarth {
 constructor(scene,globe){this.scene=scene;this.globe=globe;this.flights=new THREE.Group();this.volcanoes=new THREE.Group();this.storms=new THREE.Group();scene.add(this.flights,this.volcanoes,this.storms);this.volcanoes.visible=true;this.storms.visible=true;this.airTime=0;this.createFlights();this.createVolcanoes();this.createStorms();}
 createFlights(){
  this.flightData=ROUTES.flatMap((route,i)=>[0,.5].map((offset,j)=>{const [a,b]=route.split('-');const start=geoVector(...AIRPORTS[a]),end=geoVector(...AIRPORTS[b]);return {route,start,end,angle:Math.acos(THREE.MathUtils.clamp(start.dot(end),-1,1)),phase:(i*.173+offset)%1,speed:.0025+(i%3)*.0007};}));
  this.aircraft=new THREE.InstancedMesh(airplaneGeometry(),new THREE.MeshStandardMaterial({color:0xe8f0ef,metalness:.4,roughness:.3,side:THREE.DoubleSide,emissive:0x1d2935,emissiveIntensity:.22}),this.flightData.length);this.aircraft.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.aircraft.frustumCulled=false;this.aircraft.receiveShadow=true;this.flights.add(this.aircraft);
  const count=this.flightData.length*36*2,positions=new Float32Array(count*3),colors=new Float32Array(count*3);
  for(let i=0;i<this.flightData.length;i++)for(let j=0;j<72;j++){const fade=1-Math.floor(j/2)/36;colors.set([fade*.45,fade*.72,fade*.95],(i*72+j)*3);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('color',new THREE.BufferAttribute(colors,3));this.contrails=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.48,depthWrite:false}));this.contrails.frustumCulled=false;this.flights.add(this.contrails);
 }
 flightPosition(f,t){const theta=f.angle,sin=Math.sin(theta),point=f.start.clone().multiplyScalar(Math.sin((1-t)*theta)/sin).addScaledVector(f.end,Math.sin(t*theta)/sin).normalize();const lat=Math.asin(point.y)*180/Math.PI,lon=((Math.atan2(point.z,-point.x)*180/Math.PI-180+540)%360)-180;return point.multiplyScalar(1+this.globe.elevation(lat,lon)*this.globe.uniforms.uDisplaceScale.value+.007+Math.sin(Math.PI*t)*.012);}
 createVolcanoes(){
  this.volcanicSites=[];
  const smokeVertex=`attribute float aSeed;uniform float uTime;varying float vAge;varying float vSeed;void main(){float age=fract(aSeed*.618+uTime*.075);vAge=age;vSeed=aSeed;float curl=sin(age*7.+aSeed*11.);vec3 p=position+vec3(age*age*.018+curl*age*.004,age*.065,sin(aSeed*3.+age*8.)*age*.008);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((3.+age*8.)/max(.3,-mv.z),1.,24.);}`;
  const smokeFragment=`uniform vec3 uSunDir;varying float vAge;varying float vSeed;void main(){vec2 p=gl_PointCoord-.5;float edge=1.-smoothstep(.12,.5,length(p));float noise=.65+.35*sin(p.x*38.+vSeed)*sin(p.y*29.-vSeed);float alpha=edge*noise*sin(vAge*3.14159)*.22;vec3 smoke=mix(vec3(.12,.08,.065),vec3(.38,.36,.35),vAge);gl_FragColor=vec4(smoke,alpha);}`;
  for(const data of VOLCANOES){
   const root=new THREE.Group();root.position.copy(this.globe.surface(data.lat,data.lon,.001));root.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),root.position.clone().normalize());this.volcanoes.add(root);
   root.userData.info={cat:'VOLCANIC SITE / ILLUSTRATIVE ACTIVITY',title:data.name+' · '+data.region,detail:data.fact,stats:'LAVA / PLUME ANIMATION IS NOT A LIVE ERUPTION REPORT',source:`https://volcano.si.edu/volcano.cfm?vn=${data.id}`,shoggoth:'You built suburbs on an active magma chamber and then acted shocked when the mountain didn’t honour the planning permission.'};
   const cone=new THREE.Mesh(new THREE.ConeGeometry(.008,.009,24,3,true),new THREE.MeshStandardMaterial({color:0x3a2821,roughness:1}));cone.position.y=.003;root.add(cone);
   const crater=new THREE.Mesh(new THREE.TorusGeometry(.0018,.0006,8,24),new THREE.MeshBasicMaterial({color:new THREE.Color(3.5,.18,.008)}));crater.rotation.x=Math.PI/2;crater.position.y=.0075;root.add(crater);
   for(let k=0;k<3;k++){
    const points=[];for(let j=0;j<17;j++){const t=j/16,a=k*2.1+Math.sin(t*9+k)*.17;points.push(new THREE.Vector3(Math.cos(a)*t*.009,.008*(1-t)+.0008,Math.sin(a)*t*.009));}
    root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.00035,5,false),new THREE.MeshBasicMaterial({color:new THREE.Color(2.7,.105,.003)})));
   }
   const positions=new Float32Array(100*3),seeds=new Float32Array(100);for(let i=0;i<100;i++){positions[i*3+1]=.007;seeds[i]=i;}
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));const mat=logMaterial({vertexShader:smokeVertex,fragmentShader:smokeFragment,uniforms:{uTime:this.globe.uniforms.uTime,uSunDir:this.globe.uniforms.uSunDir},transparent:true,depthWrite:false});const smoke=new THREE.Points(geo,mat);smoke.frustumCulled=false;root.add(smoke);
   this.volcanicSites.push({root,data,crater});
  }
 }
 createStorms(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(32,32,0,32,32,32);grad.addColorStop(0,'#d5eaff');grad.addColorStop(.15,'#8abfffaa');grad.addColorStop(1,'#4477ff00');ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);const map=new THREE.CanvasTexture(canvas);
  this.flashes=[[-2,23],[-4,-62],[0,116],[12,95],[-8,142],[8,-76]].map(([lat,lon],i)=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map,color:new THREE.Color(1,1.4,2),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0}));m.position.copy(this.globe.surface(lat,lon,.014));m.scale.setScalar(.026);this.storms.add(m);return {m,phase:i*3.37};});
 }
 update(delta,elapsed){
  if(this.flights.visible){
   this.airTime+=delta;const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1),up=new THREE.Vector3(),forward=new THREE.Vector3(),right=new THREE.Vector3(),positions=this.contrails.geometry.attributes.position;
   this.flightData.forEach((f,i)=>{const t=(f.phase+this.airTime*f.speed)%1,p=this.flightPosition(f,t),next=this.flightPosition(f,Math.min(.99999,t+.0005));up.copy(p).normalize();forward.copy(next).sub(p).normalize();right.crossVectors(up,forward).normalize();forward.crossVectors(right,up).normalize();q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,forward));matrix.compose(p,q,scale);this.aircraft.setMatrixAt(i,matrix);
    for(let j=0;j<36;j++){const t1=Math.max(0,t-j*.0009),t2=Math.max(0,t-(j+1)*.0009),a=this.flightPosition(f,t1),b=this.flightPosition(f,t2);positions.setXYZ(i*72+j*2,a.x,a.y,a.z);positions.setXYZ(i*72+j*2+1,b.x,b.y,b.z);}
   });this.aircraft.instanceMatrix.needsUpdate=true;positions.needsUpdate=true;
  }
  if(this.volcanoes.visible)this.volcanicSites.forEach(({root,data,crater},i)=>{root.position.copy(this.globe.surface(data.lat,data.lon,.001));crater.material.color.setRGB(2.6+Math.sin(elapsed*2+i)*.6,.12,.004);});
  if(this.storms.visible)this.flashes.forEach(({m,phase})=>{const t=(elapsed+phase)%13;const pulse=t<.12?1-t/.12:t>.22&&t<.29?.7:0;const day=m.position.clone().normalize().dot(this.globe.sunDir);m.material.opacity=pulse*(1-THREE.MathUtils.smoothstep(day,-.1,.3))*.65;});
 }
 getFlightInfo(index){const f=this.flightData[index];return {cat:'AIR TRAFFIC / ILLUSTRATIVE FLIGHT',title:f.route,detail:'An animated aircraft on a great-circle connection between real airport coordinates. This is not a tracked flight, timetable or live air-traffic feed.',stats:`GREAT-CIRCLE DISTANCE ≈ ${Math.round(f.angle*6371).toLocaleString()} KM · AIRCRAFT / ALTITUDE ENLARGED`,shoggoth:'200 people crammed into an aluminium tube at 35,000 feet, half of them tweeting about carbon footprints on the inflight Wi-Fi.'};}
}
