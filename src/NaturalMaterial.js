import * as THREE from 'three';
import { logMaterial } from './logMaterial.js';
export function naturalMaterial(map,color=0xffffff){
 const uniforms={uMap:{value:map},uColor:{value:new THREE.Color(color)},uSun:{value:new THREE.Vector3(1,0,0)},uParent:{value:new THREE.Vector3()},uParentRadius:{value:0},uSunRadius:{value:695700/6371}};
 const vertexShader=`varying vec3 vNormal,vWorld;varying vec2 vUv;void main(){vUv=uv;vNormal=normalize(mat3(modelMatrix)*normal);vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 const fragmentShader=`uniform sampler2D uMap;uniform vec3 uColor,uSun,uParent;uniform float uParentRadius,uSunRadius;varying vec3 vNormal,vWorld;varying vec2 vUv;
 float visibility(vec3 s,vec3 o){float ds=length(s),d=length(o);if(uParentRadius<=0.||d>=ds)return 1.;float a=asin(clamp(uSunRadius/ds,0.,1.)),b=asin(clamp(uParentRadius/d,0.,1.)),c=acos(clamp(dot(s,o)/(ds*d),-1.,1.));if(c>=a+b)return 1.;if(c<=abs(a-b))return b>=a?0.:1.-b*b/(a*a);float x=clamp((c*c+a*a-b*b)/(2.*c*a),-1.,1.),y=clamp((c*c+b*b-a*a)/(2.*c*b),-1.,1.);float area=a*a*acos(x)+b*b*acos(y)-.5*sqrt(max(0.,(-c+a+b)*(c+a-b)*(c-a+b)*(c+a+b)));return clamp(1.-area/(3.14159265*a*a),0.,1.);}
 void main(){vec3 sun=uSun-vWorld;float vis=visibility(sun,uParent-vWorld);float diffuse=max(dot((gl_FrontFacing?normalize(vNormal):-normalize(vNormal)),normalize(sun)),0.);vec4 texel=texture2D(uMap,vUv);vec3 albedo=texel.rgb*uColor;gl_FragColor=vec4(albedo*(.003+diffuse*vis*1.35),texel.a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;
 const material=logMaterial({vertexShader,fragmentShader,uniforms});return material;
}
export function bindSun(mesh,sun,parent=null,parentRadius=0){const u=mesh.material.uniforms;const prior=mesh.onBeforeRender;mesh.onBeforeRender=(...args)=>{prior?.(...args);sun.getWorldPosition(u.uSun.value);if(parent){parent.getWorldPosition(u.uParent.value);u.uParentRadius.value=parentRadius;}};}
