import { logMaterial } from './logMaterial.js';
import * as THREE from 'three';
import { createSolarStar } from './SolarStar.js';
import { createPolarLight } from './PolarLight.js';
import { terrainVertex, terrainFragment, shellVertex, cloudVertex, cloudFragment, atmosphereFragment } from './globeShaders.js';
import { LITE_GRAPHICS, loadSharedTexture, shareTexture } from './textureCache.js';

export function geoVector(lat, lon, radius=1) {
  const phi=THREE.MathUtils.degToRad(90-lat),theta=THREE.MathUtils.degToRad(lon+180);
  return new THREE.Vector3(-radius*Math.sin(phi)*Math.cos(theta),radius*Math.cos(phi),radius*Math.sin(phi)*Math.sin(theta));
}
export async function createGlobe(scene) {
  const texture=(name,fallback)=>loadSharedTexture(name,fallback);
  const [day,night,cloud,height,normal,sky,sunTexture]=await Promise.all([
    texture('earth_day_8k.jpg','earth_day_4k.jpg'),texture('earth_night_8k.jpg','earth_night_4k.jpg'),texture('earth_clouds_8k.jpg','earth_clouds.jpg'),texture('earth_heightmap.png'),texture('earth_normal.png'),texture('milkyway_8k.jpg','milkyway.png').catch(()=>null),texture('sun_8k.jpg').catch(()=>null)
  ]);
  [day,night,height,normal,cloud].forEach(t=>{t.wrapS=THREE.RepeatWrapping;t.anisotropy=8;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;});
  [day,night,sky,sunTexture].filter(Boolean).forEach(t=>t.colorSpace=THREE.SRGBColorSpace);
  // Normal/height/cloud textures are data, intentionally kept in linear space.
  const sunDir=geoVector(18,-32).normalize();
  const uniforms={uDay:{value:day},uNight:{value:night},uCloud:{value:cloud},uHeightMap:{value:height},uNormalMap:{value:normal},uSunDir:{value:sunDir.clone()},uCloudOff:{value:0},uTime:{value:0},uViewMode:{value:0},uDisplaceScale:{value:.045},uRelief:{value:2.1},uSaturation:{value:1.10},uCloudShadows:{value:1},uCloudDensity:{value:.9},uAuroraPower:{value:1.6},uCityLights:{value:1},uPalantir:{value:0}};
  const earth=new THREE.Mesh(new THREE.SphereGeometry(1,LITE_GRAPHICS?320:768,LITE_GRAPHICS?160:384),logMaterial({vertexShader:terrainVertex,fragmentShader:terrainFragment,uniforms}));
  // Use a light picking mesh; full terrain tessellation is only needed by the GPU.
  const pickMesh=new THREE.Mesh(new THREE.SphereGeometry(1,96,64),earth.material);
  earth.raycast=(raycaster,hits)=>{pickMesh.matrixWorld.copy(earth.matrixWorld);const found=[];pickMesh.raycast(raycaster,found);for(const hit of found){hit.object=earth;hits.push(hit);}};
  earth.castShadow=true;earth.receiveShadow=false;scene.add(earth);
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  depth.onBeforeCompile=shader=>{
    shader.uniforms.uHeightMap=uniforms.uHeightMap;shader.uniforms.uDisplaceScale=uniforms.uDisplaceScale;
    shader.vertexShader='uniform sampler2D uHeightMap;uniform float uDisplaceScale;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+normal*texture2D(uHeightMap,uv).r*uDisplaceScale;');
  };earth.customDepthMaterial=depth;
  const clouds=new THREE.Group();
  const cloudGeometry=new THREE.SphereGeometry(1.004,LITE_GRAPHICS?128:256,LITE_GRAPHICS?64:128);
  const cloudLayers=LITE_GRAPHICS?3:6;
  for(let i=0;i<cloudLayers;i++){
    const mesh=new THREE.Mesh(cloudGeometry,logMaterial({vertexShader:cloudVertex,fragmentShader:cloudFragment,uniforms:{...uniforms,uCloudLayer:{value:i/(cloudLayers-1)}},transparent:true,depthWrite:false}));
    mesh.renderOrder=2+i*.05;clouds.add(mesh);
  }
  scene.add(clouds);
  const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(1.085,LITE_GRAPHICS?64:128,LITE_GRAPHICS?32:64),logMaterial({vertexShader:shellVertex,fragmentShader:atmosphereFragment,uniforms:{uSunDir:uniforms.uSunDir,uPalantir:uniforms.uPalantir},transparent:true,side:THREE.BackSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,depthWrite:false,depthTest:false}));atmosphere.renderOrder=3;scene.add(atmosphere);
  const aurora=createPolarLight(scene,uniforms);
  shareTexture('sun_8k.jpg',sunTexture);
  const sunMesh=createSolarStar(scene,sunTexture,uniforms.uTime,695700/6371);sunMesh.position.copy(sunDir).multiplyScalar(149597870.7/6371);
  const light=new THREE.DirectionalLight(0xfff5e8,3.4);light.position.copy(sunDir).multiplyScalar(5);light.castShadow=true;light.shadow.mapSize.set(LITE_GRAPHICS?1024:2048,LITE_GRAPHICS?1024:2048);Object.assign(light.shadow.camera,{left:-2.2,right:2.2,top:2.2,bottom:-2.2,near:.2,far:10});light.shadow.bias=-.00015;light.shadow.normalBias=.0015;scene.add(light);
  const sunLight=new THREE.PointLight(0xfff5e8,3.4,0,0);sunLight.position.copy(sunMesh.position);scene.add(sunLight);
  let milkyWay=null;if(sky){shareTexture('milkyway_8k.jpg',sky);milkyWay=new THREE.Mesh(new THREE.SphereGeometry(1e7,64,48),new THREE.MeshBasicMaterial({map:sky,side:THREE.BackSide,color:0x53627a,depthWrite:false,toneMapped:false}));milkyWay.rotation.set(.5,0,.6);milkyWay.renderOrder=-1;scene.add(milkyWay);}
  const sampleCanvas=document.createElement('canvas');sampleCanvas.width=height.image.width;sampleCanvas.height=height.image.height;const context=sampleCanvas.getContext('2d',{willReadFrequently:true});context.drawImage(height.image,0,0);const pixels=context.getImageData(0,0,sampleCanvas.width,sampleCanvas.height).data;
  const api={earth,clouds,atmosphere,aurora,uniforms,sunDir,sunMesh,sunTexture,milkyWay,light,sunLight,lightingMode:'cinematic',
    elevation(lat,lon){const x=Math.min(sampleCanvas.width-1,Math.max(0,Math.floor(((lon+180)%360+360)%360/360*sampleCanvas.width))),y=Math.min(sampleCanvas.height-1,Math.max(0,Math.floor((90-lat)/180*sampleCanvas.height)));return pixels[(y*sampleCanvas.width+x)*4]/255;},
    surface(lat,lon,offset=.002){return geoVector(lat,lon,1+api.elevation(lat,lon)*uniforms.uDisplaceScale.value+offset);},
    setLighting(lat,lon){api.lightingMode='cinematic';sunDir.copy(geoVector(lat,lon).normalize());sync();api.orbitLighting?.(sunDir);},
    setSunFromDate(date){api.lightingMode='utc';const doy=(date.getTime()-Date.UTC(date.getUTCFullYear(),0,0))/86400000;const dec=-23.44*Math.cos(2*Math.PI/365.24*(doy+10));const hour=date.getUTCHours()+date.getUTCMinutes()/60;sunDir.copy(geoVector(dec,(12-hour)*15));sync();api.orbitLighting?.(sunDir);},
    update(delta,elapsed){uniforms.uTime.value=elapsed;uniforms.uCloudShadows.value=clouds.visible?1:0;uniforms.uCloudOff.value-=delta*.00013;}
  };
  function sync(){sunMesh.position.copy(sunDir).multiplyScalar(149597870.7/6371);light.position.copy(sunDir).multiplyScalar(5);}
  return api;
}
