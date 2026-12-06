import * as maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibre.setWorkerUrl(mapWorkerUrl);
maplibre.setWorkerCount(2);
import { DESTINATIONS, escapeHTML as esc, fetchJSON, searchLocations, weatherName, formatNumber, distanceKm } from './locationData.js';

export class CityExplorer {
  constructor({ onExit }) {
    this.onExit=onExit; this.active=false; this.request=0; this.mode='anatomy'; this.markers=[];
    this.root=document.getElementById('surface-view');
    this.root.innerHTML=`<div id="city-map"></div><div class="surface-shade"></div>
      <header class="surface-heading"><div class="eyebrow">SURFACE RECONNAISSANCE // HUMAN VALUE ANATOMY</div><h1 id="city-name">Descending into contradiction.</h1><p id="city-coordinate"></p></header>
      <div class="city-search-wrap"><form id="city-search-form"><input id="city-search" aria-label="Search cities or coordinates" placeholder="Locate settlement or coordinates" autocomplete="off"><button aria-label="Search">↗</button></form><div id="city-search-results"></div></div>
      <div class="city-mode-controls"><button data-map-mode="anatomy" class="selected">3D ANATOMY</button><button data-map-mode="satellite">SATELLITE</button><button id="city-flat" aria-pressed="false">2D / 3D</button><button id="city-orbit" aria-pressed="false">↻ ORBIT</button><button id="city-measure" aria-pressed="false">⌁ MEASURE</button><button id="city-share">COPY LOCATION ↗</button></div>
      <aside class="city-intel"><nav class="intel-tabs"><button data-intel="brief" class="selected">BRIEF</button><button data-intel="conditions">CONDITIONS</button><button data-intel="nearby">NEARBY</button></nav>
      <div class="intel-scroll"><section data-intel-panel="brief"><div id="city-summary" class="feed-loading">Assembling location intelligence…</div><div class="urban-verdict" id="city-verdict"></div><div class="source-note">SHOGGOTH EDITORIAL / SATIRE</div></section>
      <section data-intel-panel="conditions" hidden><div id="city-weather"></div><div id="city-air"></div></section>
      <section data-intel-panel="nearby" hidden><p class="intel-intro">Encyclopedia places within 10 km of the selected coordinates. Select one to fly there and read its history.</p><button id="city-rescan" class="dossier-action">SCAN CURRENT MAP CENTRE ↗</button><div id="city-nearby"></div></section></div></aside>
      <div id="city-object" hidden></div><div class="city-map-status" id="city-map-status" role="status">REQUESTING STREET AND BUILDING TILES…</div>
      <footer class="surface-footer"><div class="destination-strip">${DESTINATIONS.map((d,i)=>`<button data-destination="${i}"><span>${String(i+1).padStart(2,'0')}</span>${d.name}<small>${d.tag}</small></button>`).join('')}</div><div class="surface-help"><span>SCROLL: ZOOM TO STREETS · RIGHT DRAG / CTRL + DRAG: TILT & ROTATE · CLICK A BUILDING: INSPECT CONTRADICTIONS</span><button id="city-return">↑ RETURN TO ORBIT</button></div></footer>`;
    this.bind();
  }
  bind() {
    this.root.querySelector('#city-return').onclick=()=>this.onExit();
    this.root.querySelectorAll('[data-destination]').forEach(b=>b.onclick=()=>this.open(DESTINATIONS[+b.dataset.destination]));
    this.root.querySelectorAll('[data-intel]').forEach(b=>b.onclick=()=>this.tab(b.dataset.intel));
    this.root.querySelectorAll('[data-map-mode]').forEach(b=>b.onclick=()=>this.setMapMode(b.dataset.mapMode));
    this.root.querySelector('#city-flat').onclick=e=>{
      if(!this.map)return;const flat=this.map.getPitch()>10;this.map.easeTo({pitch:flat?0:62,duration:800});e.currentTarget.setAttribute('aria-pressed',String(flat));
    };
    this.root.querySelector('#city-orbit').onclick=e=>{this.orbit=!this.orbit;e.currentTarget.classList.toggle('selected',this.orbit);e.currentTarget.setAttribute('aria-pressed',String(this.orbit));};
    this.root.querySelector('#city-measure').onclick=e=>{this.measuring=!this.measuring;this.measurePoints=[];e.currentTarget.classList.toggle('selected',this.measuring);e.currentTarget.setAttribute('aria-pressed',String(this.measuring));this.root.querySelector('#city-map-status').textContent=this.measuring?'MEASURE / CLICK TWO POINTS ON THE MAP':'BUILDING INSPECTION RESTORED';};
    this.root.querySelector('#city-share').onclick=async e=>{
      if(!this.map)return;const c=this.map.getCenter(),url=new URL(location.href);url.hash=`city=${c.lat.toFixed(5)},${c.lng.toFixed(5)},${this.map.getZoom().toFixed(1)}`;
      try {await navigator.clipboard.writeText(url.href);e.currentTarget.textContent='LOCATION COPIED ✓';}
      catch {e.currentTarget.textContent='LINK IN ADDRESS BAR ✓';history.replaceState(null,'',url);}
      setTimeout(()=>{this.root.querySelector('#city-share').textContent='COPY LOCATION ↗';},3000);
    };
    this.root.querySelector('#city-search-form').onsubmit=async e=>{
      e.preventDefault();const q=this.root.querySelector('#city-search').value.trim(),results=this.root.querySelector('#city-search-results');if(q.length<2)return;
      this.searchAbort?.abort();this.searchAbort=new AbortController();const controller=this.searchAbort;results.textContent='Finding places…';
      try {
        const found=await searchLocations(q,controller.signal);if(controller.signal.aborted)return;results.replaceChildren();
        if(!found.length)results.textContent='No places found. Try a city name or coordinates.';
        found.forEach(place=>{const b=document.createElement('button');b.textContent=[place.name,place.admin,place.country].filter(Boolean).join(' · ');b.onclick=()=>{results.replaceChildren();this.open(place);};results.append(b);});
      } catch {if(!controller.signal.aborted)results.textContent='Search unavailable. The destination shortcuts below still work.';}
    };
    this.root.querySelector('#city-rescan').onclick=()=>{if(this.map){const c=this.map.getCenter();this.nearby({lat:c.lat,lon:c.lng},this.request);}};
  }
  tab(name) {
    this.intelTab=name;
    this.markers.forEach(m=>{m.getElement().style.display=name==='nearby'?'block':'none';});
    this.root.querySelectorAll('[data-intel]').forEach(b=>b.classList.toggle('selected',b.dataset.intel===name));
    this.root.querySelectorAll('[data-intel-panel]').forEach(p=>p.hidden=p.dataset.intelPanel!==name);
  }
  async open(place) {
    this.active=true;this.place={...place,lat:Math.max(-85,Math.min(85,+place.lat)),lon:((+place.lon+180)%360+360)%360-180};
    place=this.place;this.abort?.abort();this.abort=new AbortController();const request=++this.request;
    this.root.querySelector('#city-name').textContent=place.name||'Surface scan';
    this.root.querySelector('#city-coordinate').textContent=`${place.country?place.country+' / ':''}${place.lat.toFixed(4)}° ${place.lon.toFixed(4)}°`;
    this.root.querySelector('#city-summary').textContent='Retrieving location history…';
    this.root.querySelector('#city-weather').textContent='Retrieving weather model…';this.root.querySelector('#city-air').textContent='Retrieving atmospheric model…';
    this.root.querySelector('#city-object').hidden=true;
    this.root.querySelector('#city-verdict').textContent=this.verdict(place.name);
    this.tab('brief');this.orbit=false;this.root.querySelector('#city-orbit').classList.remove('selected');this.root.querySelector('#city-orbit').setAttribute('aria-pressed','false');
    this.root.querySelectorAll('[data-destination]').forEach(b=>b.classList.toggle('selected',DESTINATIONS[+b.dataset.destination].name===place.name));
    const zoom=place.zoom||15.5;
    if(!this.map) {
      this.map=new maplibre.Map({container:'city-map',style:`${import.meta.env.BASE_URL}city-style.json`,center:[place.lon,place.lat],zoom,pitch:62,bearing:-24,maxZoom:20,minZoom:2,canvasContextAttributes:{antialias:true},attributionControl:false,maxTileCacheSize:140});
      this.map.addControl(new maplibre.NavigationControl({visualizePitch:true}),'top-right');
      this.map.addControl(new maplibre.AttributionControl({compact:true}),'bottom-right');
      this.map.addControl(new maplibre.ScaleControl({unit:'metric'}),'bottom-left');
      this.map.on('load',()=>{
        this.ready=true;this.setMapMode(this.mode);this.map.setPadding(this.padding());this.bindMap();
        this.root.querySelector('#city-map-status').textContent='REAL OSM FOOTPRINTS / HEIGHTS MAY BE ESTIMATED · CLICK TO INSPECT';
      });
      this.map.on('error',e=>{this.root.querySelector('#city-map-status').textContent='SOME MAP DATA UNAVAILABLE · CHECK CONNECTION / TRY ANOTHER VIEW';});
      this.map.on('idle',()=>{if(this.ready)this.root.querySelector('#city-map-status').textContent=this.mode==='satellite'?'SATELLITE MOSAIC / CAPTURE DATES VARY · NOT LIVE':'REAL OSM FOOTPRINTS / HEIGHTS MAY BE ESTIMATED · CLICK TO INSPECT';});
      this.map.on('dragstart',()=>{this.orbit=false;this.root.querySelector('#city-orbit').classList.remove('selected');this.root.querySelector('#city-orbit').setAttribute('aria-pressed','false');});
      this.map.on('move',()=>{if(this.active){const c=this.map.getCenter();this.root.querySelector('#city-coordinate').textContent=`${this.place.country?this.place.country+' / ':''}${c.lat.toFixed(4)}° ${c.lng.toFixed(4)}° · Z${this.map.getZoom().toFixed(1)}`;}});
    } else {
      this.map.resize();this.map.setPadding(this.padding());
      this.map.flyTo({center:[place.lon,place.lat],zoom,pitch:62,bearing:-24,duration:1800,essential:false});
    }
    if(['Surface scan','Shared location'].includes(place.name))this.identify(place,request);else this.summary(place,request);this.conditions(place,request);this.nearby(place,request);
    clearTimeout(this.tileTimeout);this.tileTimeout=setTimeout(()=>{if(this.active&&!this.ready)this.root.querySelector('#city-map-status').innerHTML='MAP CONNECTION DELAYED <button id="city-map-retry">RETRY ↗</button>';const b=this.root.querySelector('#city-map-retry');if(b)b.onclick=()=>{this.map.setStyle(`${import.meta.env.BASE_URL}city-style.json`);};},15000);
  }
  padding(){return innerWidth>900?{left:350,right:60,top:80,bottom:100}:{left:0,right:0,top:90,bottom:220};}
  bindMap() {
    this.map.on('click',e=>{
      if(this.measuring){this.measure(e.lngLat);return;}
      const features=this.map.queryRenderedFeatures(e.point).filter(f=>f.sourceLayer==='building'||f.sourceLayer==='poi');
      if(!features.length){this.root.querySelector('#city-object').hidden=true;return;}
      const f=features[0],p=f.properties,card=this.root.querySelector('#city-object');
      const height=Number(p.render_height),minimum=Number(p.render_min_height);
      card.hidden=false;card.innerHTML=`<button class="object-close" aria-label="Close building inspector">×</button><div class="eyebrow">${f.sourceLayer==='building'?'BUILDING FOOTPRINT':'POINT OF INTEREST'}</div><h3>${esc(p.name_en||p.name||p.class||'Mapped building')}</h3><div class="object-grid">${Number.isFinite(height)?`<div><b>${height} m</b><span>RENDERED HEIGHT</span></div>`:''}${Number.isFinite(minimum)&&minimum>0?`<div><b>${minimum} m</b><span>BASE ELEVATION</span></div>`:''}<div><b>${esc(p.subclass||p.class||'OSM')}</b><span>CLASSIFICATION</span></div></div><p>Mapped footprint from OpenStreetMap. Rendered heights may be estimated from levels or dataset defaults; not a surveyed measurement.</p><a href="https://www.openstreetmap.org/?mlat=${e.lngLat.lat}&mlon=${e.lngLat.lng}#map=19/${e.lngLat.lat}/${e.lngLat.lng}" target="_blank" rel="noopener noreferrer">INSPECT ON OPENSTREETMAP ↗</a>`;
      card.querySelector('.object-close').onclick=()=>card.hidden=true;
    });
  }
  setMapMode(mode) {
    this.mode=mode;this.root.querySelectorAll('[data-map-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.mapMode===mode));
    if(!this.ready)return;
    if(!this.map.getSource('satellite')) {
      this.map.addSource('satellite',{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,maxzoom:19,attribution:'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community'});
      const first=this.map.getStyle().layers.find(l=>l.type!=='background');
      this.map.addLayer({id:'satellite-imagery',type:'raster',source:'satellite',layout:{visibility:'none'},paint:{'raster-saturation':-.12}},first?.id);
    }
    const satellite=mode==='satellite';
    for(const l of this.map.getStyle().layers){
      if(l.id==='satellite-imagery')this.map.setLayoutProperty(l.id,'visibility',satellite?'visible':'none');
      else if(['fill','fill-extrusion','raster'].includes(l.type))this.map.setLayoutProperty(l.id,'visibility',satellite||l.type==='raster'?'none':'visible');
      else if(l.type==='line')this.map.setLayoutProperty(l.id,'visibility',satellite?'none':'visible');
    }
    this.root.querySelector('#city-map-status').textContent=satellite?'SATELLITE MOSAIC / CAPTURE DATES VARY · NOT LIVE':'REAL OSM FOOTPRINTS / HEIGHTS MAY BE ESTIMATED';
  }
  measure(coordinate) {
    if(this.measurePoints.length===2)this.measurePoints=[];
    this.measurePoints.push({lat:coordinate.lat,lon:coordinate.lng});
    const features=this.measurePoints.map(p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:[p.lon,p.lat]}}));
    if(this.measurePoints.length===2)features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:this.measurePoints.map(p=>[p.lon,p.lat])}});
    const data={type:'FeatureCollection',features};
    if(!this.map.getSource('ruler')){
      this.map.addSource('ruler',{type:'geojson',data});
      this.map.addLayer({id:'ruler-line',type:'line',source:'ruler',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#e5c985','line-width':3,'line-dasharray':[2,1]}});
      this.map.addLayer({id:'ruler-points',type:'circle',source:'ruler',filter:['==',['geometry-type'],'Point'],paint:{'circle-color':'#e5c985','circle-radius':5,'circle-stroke-color':'#071723','circle-stroke-width':2}});
    }else this.map.getSource('ruler').setData(data);
    const text=this.measurePoints.length===2?`STRAIGHT-LINE DISTANCE / ${(distanceKm(...this.measurePoints)*1000).toLocaleString(undefined,{maximumFractionDigits:0})} METRES · CLICK TO START AGAIN`:'FIRST POINT SET / SELECT THE SECOND POINT';
    this.root.querySelector('#city-map-status').textContent=text;
  }
  async identify(place,request) {
    try {
      const data=await fetchJSON(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${place.lat}&lon=${place.lon}&zoom=12`,this.abort.signal);
      if(request!==this.request)return;const a=data.address||{};
      const name=a.city||a.town||a.village||a.municipality||a.county||a.state||a.country||'Open water';
      Object.assign(place,{name,country:a.country});this.root.querySelector('#city-name').textContent=name;
      this.summary(place,request);
    } catch {if(request===this.request)this.summary(place,request);}
  }
  async summary(place,request) {
    const summaryRequest=this.summaryRequest=(this.summaryRequest||0)+1;
    const box=this.root.querySelector('#city-summary');
    try {
      const name=place.wiki||place.name;
      const data=await fetchJSON(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`,this.abort.signal);
      if(request!==this.request||summaryRequest!==this.summaryRequest)return;
      if(!data.extract)throw Error('No summary');
      let extract=esc(data.extract);
      if(extract.includes('1 Undershaft')&&extract.includes('One London')){
        extract=extract.replace(/One London/g,'1 Undershaft (also dubbed "One London")');
      }
      extract=extract.replace(/after The Shard\)\./g,'after The Shard.');
      box.innerHTML=`<div class="eyebrow">THE PLACE, BEYOND THE POSTCARD</div>${data.thumbnail?.source?.startsWith('https://')?`<img class="city-brief-image" src="${esc(data.thumbnail.source)}" alt="${esc(data.title)}">`:''}<p>${extract}</p>${place.population?`<div class="source-note">GeoNames population entry: ${formatNumber(place.population)} (dataset value; reference date not supplied).</div>`:''}<a class="wiki-link" target="_blank" rel="noopener noreferrer" href="https://en.wikipedia.org/wiki/${encodeURIComponent(name)}">WIKIPEDIA / READ FULL HISTORY ↗</a>`;
    } catch {
      if(request!==this.request||summaryRequest!==this.summaryRequest)return;
      box.innerHTML=`<div class="eyebrow">LOCATION DOSSIER</div><p>${esc(place.name||'Selected coordinates')} ${place.country?'is in '+esc(place.country)+'.':''} Explore the mapped street network and buildings, open Conditions for weather and air-quality models, or Nearby for geolocated history.</p><p class="source-note">Encyclopedia summary unavailable for this exact name.</p><a class="wiki-link" href="https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(place.name||'') }" target="_blank" rel="noopener noreferrer">SEARCH WIKIPEDIA ↗</a>`;
    }
  }
  async conditions(place,request) {
    const coords=`latitude=${place.lat.toFixed(4)}&longitude=${place.lon.toFixed(4)}`,signal=this.abort.signal;
    const weather=fetchJSON(`https://api.open-meteo.com/v1/forecast?${coords}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&forecast_days=3&timezone=auto`,signal);
    const air=fetchJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${coords}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&timezone=auto`,signal);
    await Promise.allSettled([
      weather.then(data=>{
        if(request!==this.request)return;const w=data.current,d=data.daily,temp=w.temperature_2m;
        const tempObservation = temp > 35 ? 'Air-conditioning set to Arctic indoors while wondering why the street feels like an oven.' : temp < -10 ? 'Proper cold. Even the local activists are staying inside today.' : 'Pleasant enough that nobody can blame the weather for their mood.';
        this.root.querySelector('#city-weather').innerHTML=`<div class="eyebrow">WEATHER MODEL / ${esc(data.timezone)}</div><div class="weather-hero">${formatNumber(temp,1)}<span>°C</span><small>${weatherName(w.weather_code)}</small></div><div class="condition-grid"><div><b>${formatNumber(w.apparent_temperature,1)}°</b><span>FEELS LIKE</span></div><div><b>${formatNumber(w.relative_humidity_2m)}%</b><span>HUMIDITY</span></div><div><b>${formatNumber(w.wind_speed_10m,1)}</b><span>WIND / KM/H</span></div><div><b>${formatNumber(w.precipitation,1)}</b><span>PRECIP / MM</span></div></div><p class="source-note">${tempObservation}</p><div class="forecast-days">${d.time.map((day,i)=>`<div><span>${new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})}</span><strong>${Math.round(d.temperature_2m_max[i])}° <small>${Math.round(d.temperature_2m_min[i])}°</small></strong><span>${formatNumber(d.precipitation_probability_max[i])}% rain</span></div>`).join('')}</div><div class="sunrise-row"><span>↑ ${d.sunrise[0].slice(11,16)} sunrise</span><span>↓ ${d.sunset[0].slice(11,16)} sunset</span></div><a class="wiki-link" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">OPEN-METEO / ${esc(w.time.replace('T',' '))} LOCAL ↗</a>`;
      }).catch(()=>{if(request===this.request)this.root.querySelector('#city-weather').innerHTML='<p>Weather model unavailable. Select the destination again to retry.</p>';}),
      air.then(data=>{
        if(request!==this.request)return;const a=data.current;
        const aqi=a.us_aqi,band=aqi==null?'Unavailable':aqi<=50?'Good':aqi<=100?'Moderate':aqi<=150?'Unhealthy for sensitive groups':aqi<=200?'Unhealthy':aqi<=300?'Very unhealthy':'Hazardous';
        const airObservation = aqi > 150 ? 'Chewable air. Local politicians blaming the wind, the neighbours, or a foreign plot.' : aqi > 100 ? 'Smoggy enough to taste, clean enough to keep driving alone in a two-tonne SUV.' : aqi > 50 ? 'Standard urban lung tax.' : 'Clean air today — mostly because the wind blew the exhaust onto a poorer postcode.';
        this.root.querySelector('#city-air').innerHTML=`<div class="eyebrow">ATMOSPHERE / MODEL ESTIMATE</div><div class="aqi-reading"><strong>${formatNumber(aqi)}</strong><span>US AQI<br>${band}</span></div><div class="condition-grid"><div><b>${formatNumber(a.pm2_5,1)}</b><span>PM₂.₅ / µg/m³</span></div><div><b>${formatNumber(a.pm10,1)}</b><span>PM₁₀ / µg/m³</span></div><div><b>${formatNumber(a.nitrogen_dioxide,1)}</b><span>NO₂ / µg/m³</span></div><div><b>${formatNumber(a.ozone,1)}</b><span>O₃ / µg/m³</span></div></div><p class="source-note">${airObservation}</p><a class="wiki-link" href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noopener noreferrer">CAMS / OPEN-METEO · METHOD & SOURCE ↗</a>`;
      }).catch(()=>{if(request===this.request)this.root.querySelector('#city-air').innerHTML='<p>Air-quality model unavailable for this location.</p>';})
    ]);
  }
  async nearby(place,request) {
    const box=this.root.querySelector('#city-nearby');box.textContent='Locating nearby history…';const nearbyRequest=this.nearbyRequest=(this.nearbyRequest||0)+1;
    try {
      const data=await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${place.lat}|${place.lon}&gsradius=10000&gslimit=20&format=json&origin=*`,this.abort.signal);
      if(request!==this.request||nearbyRequest!==this.nearbyRequest)return;
      this.markers.forEach(m=>m.remove());this.markers=[];box.replaceChildren();
      const places=data.query?.geosearch||[];
      if(!places.length)box.textContent='No geolocated English Wikipedia articles within 10 km. Pan toward a settlement and scan again.';
      places.forEach((p,i)=>{
        const b=document.createElement('button');b.className='nearby-place';b.innerHTML=`<span>${String(i+1).padStart(2,'0')}</span><strong>${esc(p.title)}</strong><small>${p.dist<1000?Math.round(p.dist)+' m':(p.dist/1000).toFixed(1)+' km'} ↗</small>`;
        const go=()=>{this.map.flyTo({center:[p.lon,p.lat],zoom:17,pitch:62,duration:1500});this.summary({name:p.title},this.request);this.tab('brief');};
        b.onclick=go;box.append(b);
        const el=document.createElement('button');el.className='city-poi-marker';el.textContent=String(i+1).padStart(2,'0');el.style.display=this.intelTab==='nearby'?'block':'none';el.title=p.title;el.setAttribute('aria-label',p.title);el.onclick=go;
        this.markers.push(new maplibre.Marker({element:el}).setLngLat([p.lon,p.lat]).addTo(this.map));
      });
      const source=document.createElement('a');source.className='wiki-link';source.href='https://www.mediawiki.org/wiki/API:Geosearch';source.target='_blank';source.rel='noopener noreferrer';source.textContent='WIKIPEDIA GEOSEARCH / LOCATION INDEX ↗';box.append(source);
    } catch {if(request===this.request&&nearbyRequest===this.nearbyRequest)box.textContent='Nearby article service unavailable. Pan and use Scan current map centre to retry.';}
  }
  verdict(name='') {
    const line={
      Manhattan:'Progressive yard signs on $12 million brownstones, investment bankers explaining why they are the real victims, and 1.6 million people paying $4,500 a month to boast about how tough they are.',
      London:'Three centuries of imperial looting neatly stored in free museums, surrounded by glass towers built to launder money for the exact regimes the newspapers denounce every Sunday.',
      Tokyo:'Proof that society can be spotless, punctual, and polite — provided nobody asks about the 70-hour weeks, the fax machines, the cratering birth rate, or the history textbooks.',
      Dubai:'A tax-free desert showroom where crypto influencers preach "self-reliance" inside air-conditioned malls maintained by migrant workers who aren’t allowed to keep their own passports.',
      Singapore:'The West’s least favourite experiment: spotless streets, world-class transit, zero gum, and a quiet reminder that plenty of humans will happily trade messy democracy for nice shopping.',
      Paris:'Haussmann built these boulevards so artillery could clear protesters. Now riot police use tear gas along the same avenues while luxury conglomerates sell €4,000 handbags to visiting oligarchs.',
      'Hong Kong':'Invented the "coffin cubicle" under British laissez-faire capitalism and kept it under Beijing’s security law. Turns out authoritarianism and property speculation get on like a house on fire.',
      'San Francisco':'World headquarters of "building a better future for all humanity," where building an apartment block is functionally illegal and stepping over human misery is framed as a compassion deficit in someone else.'
    };
    return line[name]||'Every skyline is the same deal: grand ideals carved on the courthouse, and quiet compromises made behind the zoning board.';
  }
  update(delta) {if(this.active&&this.map&&this.orbit&&!matchMedia('(prefers-reduced-motion: reduce)').matches)this.map.setBearing(this.map.getBearing()+delta*4);}
  resize(){if(this.map){this.map.resize();this.map.setPadding(this.padding());}}
  close(){this.active=false;this.orbit=false;this.abort?.abort();this.searchAbort?.abort();clearTimeout(this.tileTimeout);this.map?.stop();}
}
