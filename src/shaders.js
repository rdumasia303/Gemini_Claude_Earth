export const EarthVert = `
uniform sampler2D uHeightMap;
uniform float uDisplaceScale;
uniform float uDisplaceBias;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vElevation;

void main() {
    vUv = uv;

    float h = texture2D(uHeightMap, uv).r;
    vElevation = h;

    float disp = (h - uDisplaceBias) * uDisplaceScale;
    vec3 displaced = position + normal * disp;

    // perturbed normal from heightmap gradients
    float tw = 1.0 / 2048.0;
    float th = 1.0 / 1024.0;
    float hL = texture2D(uHeightMap, uv + vec2(-tw, 0.0)).r;
    float hR = texture2D(uHeightMap, uv + vec2( tw, 0.0)).r;
    float hU = texture2D(uHeightMap, uv + vec2(0.0,-th)).r;
    float hD = texture2D(uHeightMap, uv + vec2(0.0, th)).r;

    vec3 N = normalize(normal);
    vec3 t1 = cross(vec3(0.0, 1.0, 0.0), N);
    vec3 t2 = cross(vec3(1.0, 0.0, 0.0), N);
    vec3 T = normalize(length(t1) > 0.001 ? t1 : t2);
    vec3 B = normalize(cross(N, T));

    float bS = uDisplaceScale * 40.0;
    vec3 pN = normalize(N + T * (hL - hR) * bS + B * (hU - hD) * bS);

    vNormal = normalize((modelMatrix * vec4(pN, 0.0)).xyz);
    vWorldPos = (modelMatrix * vec4(displaced, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

export const EarthFrag = `
uniform float uViewMode;
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uCloud;
uniform vec3 uSunDir;
uniform float uCloudOff;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vElevation;

void main() {
    vec3 N = normalize(vNormal);
    float NdL = dot(N, uSunDir);
    float day = smoothstep(-0.12, 0.3, NdL);

    vec3 dayCol = texture2D(uDay, vUv).rgb;
    // Photorealistic night lights (warm amber/white)
    vec3 nightCol = texture2D(uNight, vUv).rgb * vec3(1.1, 0.9, 0.7) * 3.0; 

    // terrain shadow enhancement
    float terrainShade = 0.75 + 0.25 * max(NdL, 0.0);
    dayCol *= terrainShade; 

    // snow at high elevation
    float snow = smoothstep(0.72, 0.88, vElevation);
    dayCol = mix(dayCol, vec3(0.92, 0.94, 0.96), snow * 0.5);

    // clouds — RepeatWrapping handles the UV seamlessly, no fract() needed
    vec2 cUv = vec2(vUv.x + uCloudOff, vUv.y);
    float cloud = texture2D(uCloud, cUv).r;
    
    // FIX #2: Balanced cloud layer
    // Day side: subtle cloud overlay so we can still see the beautiful earth texture
    // Cloud cover casts a soft shadow; cloud light itself is on a separate shell.
    float shadow = texture2D(uCloud, cUv + vec2(0.0018, -0.0008)).r;
    vec3 dayFinal = dayCol * (1.0 - smoothstep(0.2, 0.8, shadow) * 0.22);
    
    // Natural terminator sunset glow (orange/red scatter)
    float termGlow = smoothstep(-0.15, 0.08, NdL) * smoothstep(0.35, 0.0, NdL);
    vec3 cloudGlow = mix(vec3(0.01, 0.015, 0.02), vec3(0.35, 0.15, 0.05), termGlow * 1.5);
    
    // Night side: clouds lit by ambient skylight (blue-grey) + city light scatter
    // This makes clouds visible on the dark side as silvery-grey silhouettes
    vec3 nightCloudLight = vec3(0.08, 0.09, 0.12); // ambient starlight on clouds
    vec3 nightFinal = nightCol * (1.0 - cloud * 0.5) + (cloudGlow + nightCloudLight) * cloud;

    vec3 color = mix(nightFinal, dayFinal, day);

    // ocean specular (sun glint)
    float isOcean = 1.0 - smoothstep(0.002, 0.018, vElevation);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 300.0);
    spec *= isOcean * (1.0 - cloud) * day;
    color += vec3(1.0, 0.95, 0.85) * spec * 1.2; 

    // fresnel rim - beautiful atmospheric scattering (blue)
    float fresnel = pow(1.0 - max(dot(V, N), 0.0), 4.0);
    color += vec3(0.2, 0.5, 1.0) * fresnel * 0.06 * day;

    if (uViewMode > 0.5 && uViewMode < 1.5) {
        color = nightFinal + dayCol * 0.035;
        color += vec3(0.1, 0.35, 0.5) * fresnel * 0.3;
    }
    if (uViewMode > 1.5) {
        float land = smoothstep(0.002, 0.018, vElevation);
        vec3 terrain = mix(vec3(0.10, 0.30, 0.19), vec3(0.77, 0.96, 0.52), smoothstep(0.015, 0.40, vElevation));
        float contour = 1.0 - smoothstep(0.035, 0.085, abs(fract(vElevation * 100.0) - 0.5));
        color = mix(vec3(0.015, 0.04, 0.05), terrain, land) * (0.45 + 0.55 * max(NdL, 0.0));
        color += vec3(0.48, 0.78, 0.45) * contour * 0.2 * land;
        vec2 grid = abs(fract(vUv * vec2(36.0, 18.0)) - 0.5);
        float lines = max(smoothstep(0.488, 0.498, grid.x), smoothstep(0.488, 0.498, grid.y));
        color += vec3(0.13, 0.4, 0.32) * lines * 0.3;
        color += vec3(0.4, 0.8, 0.5) * fresnel * 0.15;
    }
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

export const AtmoVert = `
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
    vNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const AtmoFrag = `
uniform vec3 uSunDir;
varying vec3 vNormal;
varying vec3 vWorldPos;
vec2 sphereHit(vec3 origin,vec3 ray,float radius){
    float b=dot(origin,ray),d=b*b-dot(origin,origin)+radius*radius;
    if(d<0.)return vec2(1e5,-1e5);
    return vec2(-b-sqrt(d),-b+sqrt(d));
}
void main(){
    vec3 ray=normalize(vWorldPos-cameraPosition);
    vec2 outer=sphereHit(cameraPosition,ray,1.038);
    float start=max(outer.x,0.),finish=outer.y;
    vec2 ground=sphereHit(cameraPosition,ray,1.);
    if(ground.x>0.&&ground.x<finish)finish=ground.x;
    float stepSize=max(0.,finish-start)/10.;
    float optical=0.;vec3 scatter=vec3(0.);
    vec3 beta=vec3(5.8,13.5,33.1);
    float mu=dot(ray,uSunDir),phase=.05968*(1.+mu*mu);
    for(int i=0;i<10;i++){
        vec3 p=cameraPosition+ray*(start+(float(i)+.5)*stepSize);
        float height=max(length(p)-1.,0.);
        float density=exp(-height/.009);
        float sunHeight=dot(normalize(p),uSunDir);
        float illuminated=smoothstep(-.13,.02,sunHeight);
        float sunDepth=density*.009/max(.055,sunHeight+.12);
        optical+=density*stepSize;
        vec3 transmission=exp(-beta*(optical+sunDepth)*1.2);
        scatter+=density*stepSize*transmission*illuminated;
    }
    vec3 color=scatter*beta*phase*7.;
    float glow=pow(max(mu,0.),32.);
    color+=scatter*vec3(2.,1.2,.5)*glow*.5;
    gl_FragColor=vec4(color,1.);
}
`;

export const AuroraVert = `
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
    vPos = position;
    vNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const AuroraFrag = `
uniform float uTime;
uniform vec3 uSunDir;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

float noise3(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p);
    f = f*f*(3.0-2.0*f);
    float n = i.x + i.y*157.0 + i.z*113.0;
    return mix(mix(mix(hash3(vec3(n,0,0)), hash3(vec3(n+1.0,0,0)), f.x),
                   mix(hash3(vec3(n+157.0,0,0)), hash3(vec3(n+158.0,0,0)), f.x), f.y),
               mix(mix(hash3(vec3(n+113.0,0,0)), hash3(vec3(n+114.0,0,0)), f.x),
                   mix(hash3(vec3(n+270.0,0,0)), hash3(vec3(n+271.0,0,0)), f.x), f.y), f.z);
}

float fbm3(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 6; i++) { v += a * noise3(p); p *= 2.1; a *= 0.45; }
    return v;
}

void main() {
    vec3 nPos = normalize(vPos);
    float lat = asin(nPos.y);
    float lon = atan(nPos.z, nPos.x);

    // magnetic dipole tilt ~11 degrees
    float magLat = lat + 0.19 * cos(lon - 1.2);
    float poleMask = smoothstep(0.82, 1.2, abs(magLat));

    float nightFactor = 1.0 - smoothstep(-0.1, 0.15, dot(vNormal, uSunDir));

    // 3D volumetric curtain
    vec3 samplePos = vec3(lon * 4.0, magLat * 10.0, uTime * 0.15);
    float curtain = fbm3(samplePos);
    float curtain2 = fbm3(samplePos * 1.5 + vec3(0.0, uTime * 0.08, 0.0));
    curtain = pow(curtain * curtain2, 1.5) * 4.0;

    // wave propagation
    float wave = sin(lon * 8.0 + uTime * 0.5) * 0.5 + 0.5;
    curtain *= 0.6 + 0.4 * wave;

    // Beautiful natural aurora (green/purple)
    float altFactor = abs(magLat) / 1.57;
    vec3 greenLow = vec3(0.05, 1.0, 0.25);
    vec3 purpleMid = vec3(0.5, 0.08, 0.8);
    vec3 redHigh = vec3(0.8, 0.1, 0.15);
    vec3 auroraColor = mix(greenLow, mix(purpleMid, redHigh, altFactor), curtain2 * 0.6);

    float intensity = curtain * poleMask * nightFactor;

    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFade = pow(1.0 - abs(dot(V, vNormal)), 1.8);
    intensity *= edgeFade * 1.8;

    gl_FragColor = vec4(auroraColor, clamp(intensity * 0.55, 0.0, 0.8));
}
`;

// Independent cloud shell: actual parallax and lit volume above the terrain.
export const CloudFrag = `
uniform sampler2D uCloud;
uniform vec3 uSunDir;
uniform float uCloudOff;
uniform float uViewMode;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
  vec2 uv = vUv + vec2(uCloudOff,0.);
  float cloud = texture2D(uCloud,uv).r;
  float detail = texture2D(uCloud,uv+vec2(.0008,-.0005)).r;
  float density = smoothstep(.16,.76,cloud);
  float light = max(dot(normalize(vNormal),uSunDir),0.);
  float daylight = smoothstep(-.15,.24,dot(normalize(vNormal),uSunDir));
  float relief = clamp(.88+(cloud-detail)*2.,.55,1.1);
  vec3 lit = vec3(.94,.97,1.)*(.34+.66*light)*relief;
  vec3 dusk = vec3(.8,.26,.07)*pow(1.-abs(dot(normalize(vNormal),uSunDir)),12.);
  vec3 color = mix(vec3(.055,.085,.13),lit,daylight)+dusk*.32;
  float alpha = density*.82;
  if(uViewMode>.5)alpha=0.;
  gl_FragColor=vec4(color,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
