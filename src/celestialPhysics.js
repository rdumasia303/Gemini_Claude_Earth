// JPL approximate elements, table 1 (1800–2050):
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
export const EARTH_KM=6371, AU_KM=149597870.7, AU=AU_KM/EARTH_KM;
export const ELEMENTS={
 mercury:[[.38709927,.20563593,7.00497902,252.2503235,77.45779628,48.33076593],[.00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081]],
 venus:[[.72333566,.00677672,3.39467605,181.9790995,131.60246718,76.67984255],[.0000039,-.00004107,-.0007889,58517.81538729,.00268329,-.27769418]],
 earth:[[1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0],[.00000562,-.00004392,-.01294668,35999.37244981,.32327364,0]],
 mars:[[1.52371034,.0933941,1.84969142,-4.55343205,-23.94362959,49.55953891],[.00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343]],
 jupiter:[[5.202887,.04838624,1.30439695,34.39644051,14.72847983,100.47390909],[-.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106]],
 saturn:[[9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448],[-.0012506,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794]],
 uranus:[[19.18916464,.04725744,.77263783,313.23810451,170.9542763,74.01692503],[-.00196176,-.00004397,-.00242939,428.48202785,.40805281,.04240589]],
 neptune:[[30.06992276,.00859048,1.77004347,-55.12002969,44.96476227,131.78422574],[.00026291,.00005105,.00035372,218.45945325,-.32241464,-.00508664]],
};
const RAD=Math.PI/180;
export function solveKepler(mean,e){let E=mean;for(let i=0;i<12;i++){const d=(E-e*Math.sin(E)-mean)/(1-e*Math.cos(E));E-=d;if(Math.abs(d)<1e-12)break;}return E;}
export function ellipsePosition(a,e,inc,node,peri,mean){
 const E=solveKepler(mean,e),x=a*(Math.cos(E)-e),y=a*Math.sqrt(1-e*e)*Math.sin(E),w=peri-node;
 const cw=Math.cos(w),sw=Math.sin(w),co=Math.cos(node),so=Math.sin(node),ci=Math.cos(inc),si=Math.sin(inc);
 return [(cw*co-sw*so*ci)*x+(-sw*co-cw*so*ci)*y,(cw*so+sw*co*ci)*x+(-sw*so+cw*co*ci)*y,sw*si*x+cw*si*y];
}
export function heliocentric(id,days,anomaly){
 if(id==='sun')return [0,0,0];const [base,rates]=ELEMENTS[id],T=days/36525,v=base.map((x,i)=>x+rates[i]*T);
 const M=anomaly??(((v[3]-v[4])%360)*RAD);
 const p=ellipsePosition(v[0]*AU,v[1],v[2]*RAD,v[5]*RAD,v[4]*RAD,M);
 // Ecliptic -> equatorial; Three.js Y is north, -Z is equatorial longitude +90°.
 const c=Math.cos(23.43928*RAD),s=Math.sin(23.43928*RAD);return [p[0],p[1]*s+p[2]*c,-p[1]*c+p[2]*s];
}
export function epochDays(ms=Date.now()){return (ms-Date.UTC(2000,0,1,12))/86400000;}
export const ROTATION_DAYS={mercury:58.646,venus:-243.025,earth:.99727,mars:1.02596,jupiter:.41354,saturn:.444,uranus:-.71833,neptune:.6713};
// Uniform-disc angular occultation. Returns unocculted fraction of the solar disc.
export function visibleSunFraction(sun,occluder,radius,sunRadius=695700/EARTH_KM){
 const ds=Math.hypot(...sun),d=Math.hypot(...occluder);if(d>=ds||d<=radius)return d<=radius?0:1;
 const a=Math.asin(Math.min(1,sunRadius/ds)),b=Math.asin(radius/d),c=Math.acos(Math.max(-1,Math.min(1,sun.reduce((s,x,i)=>s+x*occluder[i],0)/(ds*d))));
 if(c>=a+b)return 1;if(c<=Math.abs(a-b))return b>=a?0:1-b*b/(a*a);
 const x=(c*c+a*a-b*b)/(2*c*a),y=(c*c+b*b-a*a)/(2*c*b);
 const overlap=a*a*Math.acos(Math.max(-1,Math.min(1,x)))+b*b*Math.acos(Math.max(-1,Math.min(1,y)))-.5*Math.sqrt(Math.max(0,(-c+a+b)*(c+a-b)*(c-a+b)*(c+a+b)));
 return 1-overlap/(Math.PI*a*a);
}
