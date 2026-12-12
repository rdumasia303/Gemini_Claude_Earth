import { LITE_GRAPHICS } from './textureCache.js';
// Linear-light terrain/ocean shading. Surface textures are decoded from sRGB by
// Three.js; tone mapping and output encoding happen once at the display stage.
//
// One atmosphere model feeds three consumers: the sky shell (limb glow), the
// terrain (aerial perspective + reddened sunlight) and the clouds. Lengths are in
// Earth radii; heights and coefficients share one exaggeration factor so vertical
// optical depths stay physical while the limb stays visible from orbit.
const S = 9.0; // cinematic thickness factor
export const ATMOSPHERE = `
#define ATM_TOP ${(1 + 60 / 6371 * S).toFixed(5)}
#define HR ${(8 / 6371 * S).toFixed(6)}
#define HM ${(1.2 / 6371 * S).toFixed(6)}
#define OZ_H ${(25 / 6371 * S).toFixed(6)}
#define OZ_W ${(15 / 6371 * S).toFixed(6)}
#define SUN_E 16.0
const vec3 BETA_R=vec3(${[5.802, 13.558, 33.1].map(v => (v * 6.371 / S).toFixed(4)).join(',')});
const vec3 BETA_M=vec3(${(3.996 * 6.371 / S).toFixed(4)});
const vec3 BETA_ME=vec3(${(4.44 * 6.371 / S).toFixed(4)});
const vec3 BETA_O=vec3(${[0.65, 1.881, 0.085].map(v => (v * 6.371 / S).toFixed(4)).join(',')});
vec2 atmSphere(vec3 o,vec3 d,float r){float b=dot(o,d),q=b*b-dot(o,o)+r*r;if(q<0.)return vec2(1e5,-1e5);q=sqrt(q);return vec2(-b-q,-b+q);}
vec3 atmDensity(vec3 p){float h=max(length(p)-1.,0.);return vec3(exp(-h/HR),exp(-h/HM),max(0.,1.-abs(h-OZ_H)/OZ_W));}
vec3 atmExtinction(vec3 od){return exp(-(BETA_R*od.x+BETA_ME*od.y+BETA_O*od.z));}
// Soft planetary shadow: 1 when the sun is above this point's geometric horizon.
float atmEarthShadow(vec3 p,vec3 L){float r=length(p);float mu=dot(p,L)/r;float muH=-sqrt(max(0.,1.-1./(r*r)));return smoothstep(muH-.012,muH+.006,mu);}
vec3 atmSunOptical(vec3 p,vec3 L,int n){float t=atmSphere(p,L,ATM_TOP).y;float ds=max(t,0.)/float(n);vec3 od=vec3(0.);for(int j=0;j<n;j++)od+=atmDensity(p+L*((float(j)+.5)*ds));return od*ds;}
vec3 atmSunlight(vec3 p,vec3 L,int n){return atmExtinction(atmSunOptical(p,L,n))*atmEarthShadow(p,L);}
float atmPhaseR(float mu){return .0596831*(1.+mu*mu);}
float atmPhaseM(float mu){const float g=.8;float gg=g*g;return .1193662*(1.-gg)*(1.+mu*mu)/((2.+gg)*pow(1.+gg-2.*g*mu,1.5));}
// Single scattering along ro+rd*[0,tMax]; returns inscattered radiance (SUN_E=1) and view transmittance.
void atmIntegrate(vec3 ro,vec3 rd,float tMax,vec3 L,int n,int ns,out vec3 inscatter,out vec3 trans){
 vec2 t=atmSphere(ro,rd,ATM_TOP);float a=max(t.x,0.),b=min(t.y,tMax);
 inscatter=vec3(0.);trans=vec3(1.);if(b<=a)return;
 float ds=(b-a)/float(n);vec3 od=vec3(0.),sr=vec3(0.),sm=vec3(0.);
 for(int i=0;i<n;i++){
  vec3 p=ro+rd*(a+(float(i)+.5)*ds);vec3 d=atmDensity(p)*ds;
  vec3 odHalf=od+d*.5;od+=d;
  float sh=atmEarthShadow(p,L);
  if(sh>0.){vec3 T=atmExtinction(odHalf+atmSunOptical(p,L,ns))*sh;sr+=d.x*T;sm+=d.y*T;}
 }
 float mu=dot(rd,L);
 // Cheap multiple-scattering fill keeps the twilight wedge from going dead black.
 inscatter=sr*BETA_R*atmPhaseR(mu)+sm*BETA_M*atmPhaseM(mu)+sr*BETA_R*.012;
 trans=atmExtinction(od);
}`;
const Q = LITE_GRAPHICS ? { sky: [10, 4], ground: [6, 3], cloud: [3, 2] } : { sky: [20, 8], ground: [10, 5], cloud: [5, 3] };

// The lightweight night map contains a blue daytime relief layer. Isolate the
// lights in red and normalise them to the exposure of the high-res map.
const lightMask = LITE_GRAPHICS ? 'clamp((nightTex.r-.009)*7.,0.,1.)' : 'dot(nightTex,vec3(.3,.55,.15))';

const noise3 = `
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

export const terrainVertex = `
uniform sampler2D uHeightMap;uniform float uDisplaceScale;
varying vec2 vUv;varying vec3 vNormal;varying vec3 vWorldPos;varying float vElevation;
void main(){
 vUv=uv;float h=texture2D(uHeightMap,uv).r;vElevation=h;
 vec3 p=position+normal*h*uDisplaceScale;
 vNormal=normalize(mat3(modelMatrix)*normal);vWorldPos=(modelMatrix*vec4(p,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
export const terrainFragment = `
uniform sampler2D uDay,uNight,uCloud,uHeightMap,uNormalMap;
uniform vec3 uSunDir;uniform float uTime,uCloudOff,uViewMode,uRelief,uSaturation,uCloudShadows,uCityLights,uPalantir;
varying vec2 vUv;varying vec3 vNormal;varying vec3 vWorldPos;varying float vElevation;
${ATMOSPHERE}
${noise3}
vec3 mappedNormal(vec3 base){
 vec3 q1=dFdx(vWorldPos),q2=dFdy(vWorldPos);vec2 st1=dFdx(vUv),st2=dFdy(vUv);
 vec3 T=normalize(q1*st2.y-q2*st1.y);vec3 B=normalize(-q1*st2.x+q2*st1.x);
 vec3 tex=texture2D(uNormalMap,vUv).xyz*2.-1.;tex.xy*=uRelief;
 return normalize(T*tex.x+B*tex.y+base*tex.z);
}
vec3 waveNormal(vec3 radial,vec3 p,float amount){
 if(amount<.001)return radial;
 vec3 q=p*900.+vec3(uTime*.35,0.,uTime*.22);
 float e=.35;float n0=vnoise(q)+.5*vnoise(q*2.7+3.1);
 vec3 g=vec3(vnoise(q+vec3(e,0,0))+.5*vnoise((q+vec3(e,0,0))*2.7+3.1)-n0,
             vnoise(q+vec3(0,e,0))+.5*vnoise((q+vec3(0,e,0))*2.7+3.1)-n0,
             vnoise(q+vec3(0,0,e))+.5*vnoise((q+vec3(0,0,e))*2.7+3.1)-n0);
 g-=radial*dot(g,radial);return normalize(radial-g*amount*1.6);
}
void main(){
 vec3 radial=normalize(vNormal),V=normalize(cameraPosition-vWorldPos),L=normalize(uSunDir);
 float land=smoothstep(.002,.015,vElevation),water=1.-land;
 vec3 N=normalize(mix(radial,mappedNormal(radial),land));
 float ndl=dot(N,L),geo=dot(radial,L);
 vec3 albedo=texture2D(uDay,vUv).rgb;
 float luminance=dot(albedo,vec3(.2126,.7152,.0722));albedo=max(vec3(0.),mix(vec3(luminance),albedo,uSaturation));
 // Deep water absorbs; a touch of teal survives on the continental shelves.
 albedo=mix(albedo*vec3(.30,.58,.78),albedo,land);
 // Sunlight arriving at the ground has crossed the atmosphere: white at noon, amber at dusk.
 vec3 sun=atmSunlight(vWorldPos+radial*.0005,L,${Q.ground[1]});
 float shade=texture2D(uCloud,vUv+vec2(uCloudOff-.0017,.0011)).r;
 float cloudShadow=1.-smoothstep(.2,.8,shade)*.5*uCloudShadows;
 float twilight=smoothstep(-.2,.15,geo);
 vec3 skyFill=vec3(.020,.045,.095)*twilight+vec3(.004,.006,.01);
 vec3 color=albedo*(sun*1.35*max(ndl,0.)*cloudShadow+skyFill*1.6);
 // Ocean: Fresnel sky reflection plus a GGX sun glint. Close up, animated wave
 // normals scatter the glint into glitter; from far away roughness widens instead.
 float dist=length(cameraPosition-vWorldPos);
 float near=1.-smoothstep(.015,.22,dist-1.);
 vec3 Nw=waveNormal(radial,vWorldPos,near*water);
 vec3 H=normalize(V+L);float nv=max(dot(Nw,V),.001),nl=max(dot(Nw,L),.001),nh=max(dot(Nw,H),0.);
 float rough=mix(.2,.07,near),aa=rough*rough;float denom=nh*nh*(aa-1.)+1.;
 float D=aa/(3.14159*denom*denom);float k=rough*.5;
 float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 float F=.02+.98*pow(1.-max(dot(V,H),0.),5.);
 float spec=min(12.,D*F*G/(4.*nv*nl))*nl;
 color+=sun*spec*water*cloudShadow*(1.-smoothstep(.3,.8,shade))*1.1;
 float Fv=.02+.98*pow(1.-max(dot(radial,V),0.),5.);
 color+=vec3(.05,.13,.30)*Fv*water*twilight*.8;
 // City lights switch on through civil twilight; sodium orange in the suburbs,
 // white-hot cores that feed the bloom. Clouds diffuse them rather than hide them.
 vec3 nightTex=texture2D(uNight,vUv).rgb;float li=${lightMask};
 vec3 cityColor=mix(vec3(1.,.42,.1),vec3(1.,.82,.55),smoothstep(.25,.85,li));
 float lightsOn=1.-smoothstep(-.17,.095,geo);
 vec3 city=cityColor*pow(li,1.1)*8.8*uCityLights*lightsOn*(1.-smoothstep(.25,.9,shade)*.55);
 color+=city+albedo*vec3(.005,.014,.033)*(1.-twilight);
 // Cool light reflected from the sky preserves detail across the terminator.
 color+=vec3(.001,.004,.013)*(1.-twilight);
 // Aerial perspective: the air column between the camera and the ground.
 vec3 rd=normalize(vWorldPos-cameraPosition);vec3 ins,tr;
 atmIntegrate(cameraPosition,rd,dist,L,${Q.ground[0]},${Q.ground[1]},ins,tr);
 color=color*tr+ins*SUN_E*vec3(.14,.24,.34);
 if(uViewMode>.5&&uViewMode<1.5)color=city*1.4+albedo*vec3(.01,.02,.04)+ins*SUN_E*.15;
 if(uViewMode>1.5){
  vec3 relief=mix(vec3(.035,.12,.105),vec3(.83,.86,.52),smoothstep(.008,.45,vElevation));
  float contours=1.-smoothstep(.035,.10,abs(fract(vElevation*100.)-.5));
  color=mix(vec3(.004,.018,.026),relief,land)*(.2+.8*max(ndl,0.));
  color+=contours*land*vec3(.16,.3,.15);
 }
 // Palantír: volcanic obsidian scrying glass — gilded coastlines, ember cities, copper rim.
 if(uPalantir>0.){
  float e=vElevation;float fw=max(fwidth(e),1e-5);
  float isLand=smoothstep(-.8,.8,(e-.006)/fw);
  float coast=1.-smoothstep(.6,1.6,abs(e-.006)/fw);
  float ef=fract(e*9.);float iso=(1.-smoothstep(.5,1.5,min(ef,1.-ef)/max(fwidth(e*9.),1e-4)))*smoothstep(.02,.06,e);
  vec3 ink=mix(vec3(.009,.007,.008),vec3(.032,.022,.018),isLand);
  ink+=vec3(.96,.68,.24)*coast*.88;
  ink+=vec3(.65,.34,.14)*iso*isLand*.32;
  vec2 g=abs(fract(vUv*vec2(36.,18.))-.5);vec2 gw=fwidth(vUv*vec2(36.,18.));
  float grid=max(1.-smoothstep(.5,1.5,(.5-g.x)/gw.x),1.-smoothstep(.5,1.5,(.5-g.y)/gw.y));
  ink+=vec3(.45,.22,.12)*grid*.2;
  ink+=vec3(1.,.42,.12)*pow(li,1.2)*3.1;
  ink*=.6+.4*smoothstep(-.3,.4,geo);
  float rim=pow(1.-max(dot(radial,V),0.),5.);ink+=vec3(1.,.48,.18)*rim*.3;
  color=mix(color,ink,uPalantir);
 }
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export const shellVertex = `
varying vec2 vUv;varying vec3 vNormal;varying vec3 vWorldPos;
void main(){vUv=uv;vNormal=normalize(mat3(modelMatrix)*normal);vWorldPos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const cloudVertex = `
uniform sampler2D uHeightMap;uniform float uDisplaceScale,uCloudLayer;
varying vec2 vUv;varying vec3 vNormal;varying vec3 vWorldPos;
void main(){
 vUv=uv;float h=texture2D(uHeightMap,uv).r;
 vec3 p=position+normal*(h*uDisplaceScale+uCloudLayer*.0045);
 vNormal=normalize(mat3(modelMatrix)*normal);vWorldPos=(modelMatrix*vec4(p,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
export const cloudFragment = `
uniform sampler2D uCloud,uNight;uniform vec3 uSunDir;uniform float uCloudOff,uViewMode,uCloudDensity,uCloudLayer,uCityLights,uPalantir;
varying vec2 vUv;varying vec3 vNormal;varying vec3 vWorldPos;
${ATMOSPHERE}
void main(){
 vec2 uv=vUv+vec2(uCloudOff,0.);float c=texture2D(uCloud,uv).r;
 float dx=texture2D(uCloud,uv+vec2(.0006,0.)).r-texture2D(uCloud,uv-vec2(.0006,0.)).r;
 float dy=texture2D(uCloud,uv+vec2(0.,.0006)).r-texture2D(uCloud,uv-vec2(0.,.0006)).r;
 vec3 q1=dFdx(vWorldPos),q2=dFdy(vWorldPos);vec2 st1=dFdx(vUv),st2=dFdy(vUv);
 vec3 T=normalize(q1*st2.y-q2*st1.y),B=normalize(-q1*st2.x+q2*st1.x);
 vec3 radial=normalize(vNormal),N=normalize(radial-T*dx*1.8-B*dy*1.8);
 vec3 L=normalize(uSunDir),V=normalize(cameraPosition-vWorldPos);
 float density=smoothstep(.18+uCloudLayer*.45,.65+uCloudLayer*.32,c);
 float alpha=density*uCloudDensity*${LITE_GRAPHICS ? .59 : .38}*(uViewMode<.5?1.:.1)*(1.-uPalantir*.85);
 if(alpha<.003)discard;
 vec3 sun=atmSunlight(vWorldPos,L,${Q.cloud[1]});
 float selfShadow=mix(.55,1.,uCloudLayer)*(.35+.65*max(dot(N,L),0.));
 // Silver lining: strong forward scattering when looking towards the sun.
 float forward=pow(max(dot(-V,L),0.),8.);
 vec3 color=sun*(2.2*selfShadow+forward*1.4);
 float twilight=smoothstep(-.2,.15,dot(radial,L));
 color+=vec3(.035,.06,.11)*twilight;
 // Night: faint starlight plus the orange underglow of cities beneath the deck.
 vec3 nightTex=texture2D(uNight,vUv,5.).rgb;float lightsOn=1.-smoothstep(-.12,.06,dot(radial,L));
 color+=vec3(1.,.5,.2)*${lightMask}*2.2*lightsOn*uCityLights+vec3(.006,.009,.016);
 vec3 rd=-V;vec3 ins,tr;atmIntegrate(cameraPosition,rd,length(cameraPosition-vWorldPos),L,${Q.cloud[0]},${Q.cloud[1]},ins,tr);
 color=color*tr+ins*SUN_E*vec3(.14,.24,.34);
 gl_FragColor=vec4(color,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
// The sky shell only shades rays that miss the ground; the terrain and clouds
// carry their own aerial perspective. Premultiplied output: in-scatter is added
// and whatever lies behind (stars, the Moon) is dimmed by the limb.
export const atmosphereFragment = `
uniform vec3 uSunDir;uniform float uPalantir;varying vec3 vNormal;varying vec3 vWorldPos;
${ATMOSPHERE}
void main(){
 vec3 rd=normalize(vWorldPos-cameraPosition),L=normalize(uSunDir);
 vec2 ground=atmSphere(cameraPosition,rd,1.);
 bool hitsGround=ground.y>0.&&ground.x<1e4;
 float tMax=hitsGround?max(ground.x,0.):1e5;
 if(hitsGround&&length(cameraPosition)>ATM_TOP)discard;
 vec3 ins,tr;atmIntegrate(cameraPosition,rd,tMax,L,${Q.sky[0]},${Q.sky[1]},ins,tr);
 vec3 color=ins*SUN_E*vec3(.45,1.04,2.15);
 float tangent=length(cross(cameraPosition,rd));
 float limb=exp(-max(0.,tangent-1.)*48.);
 color+=vec3(.025,.16,.68)*limb*(.13+.87*smoothstep(-.25,.3,dot(normalize(vWorldPos),L)));
 float a=1.-dot(tr,vec3(.3333));
 // Airglow: a thin 557.7 nm oxygen layer, only visible edge-on above the night side.
 {vec2 s=atmSphere(cameraPosition,rd,ATM_TOP);float t0=max(s.x,0.),t1=min(s.y,tMax),ds=(t1-t0)/24.;float g=0.;
  for(int i=0;i<24;i++){vec3 p=cameraPosition+rd*(t0+(float(i)+.5)*ds);float h=length(p)-1.;float dark=1.-smoothstep(-.25,.05,dot(normalize(p),L));g+=exp(-pow(abs(h-.05)/.004,2.))*dark*ds;}
  color+=vec3(.1,.55,.72)*g*.16+vec3(1.,.4,.1)*g*.04;}
 if(uPalantir>0.){
  vec2 s=atmSphere(cameraPosition,rd,ATM_TOP);float path=max(0.,s.y-max(s.x,0.));
  vec3 halo=vec3(1.,.52,.18)*pow(path/.55,3.)*.18;
  color=mix(color,halo,uPalantir);a*=1.-uPalantir;
 }
 gl_FragColor=vec4(color,a);
}`;
