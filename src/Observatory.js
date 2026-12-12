import { setRotationButton } from './earthLayout.js';
import { SHOGGOTH_THOUGHTS, getRandomThought } from './intelligence.js';

export const VERDICTS = SHOGGOTH_THOUGHTS;

const CASES = {
 cables: {
  index:'01 / INFRASTRUCTURE',
  title:'The cloud is a wet hose.',
  lat:50.1,lon:-5.5,place:'Porthcurno',layer:'cables',
  fact:'Submarine fibre-optic cables carry over 95% of international internet traffic. The entire digital economy depends on physical glass threads lying on the seabed, vulnerable to trawlers, quakes, and "accidental" anchor drags.',
  quote:'You call it "the cloud" because "a garden hose full of glass lying in mud next to a Russian anchor" doesn’t sell SaaS subscriptions.',
  question:'Inspect the seabed cable landing',
  body:'Tech evangelists talk about cyberspace like it floats in a spiritual dimension above geography. It doesn’t. Every crypto trade, state secret, and outraged tweet squeezes through undersea cables repaired by diesel ships — and countries that swear they believe in an open internet spend fortunes figuring out how to tap or snip each other’s wires.',
  source:'International Cable Protection Committee',
  url:'https://www.iscpc.org/information/'
 },
 seeds: {
  index:'02 / CONTINGENCY PLAN',
  title:'Freeze the seeds. Torch the farm.',
  lat:78.235,lon:15.491,place:'Svalbard Global Seed Vault',
  fact:'The Svalbard Global Seed Vault stores backup seed samples from gene banks worldwide to safeguard crop diversity against war, climate shocks, and agricultural collapse.',
  quote:'Humanity’s backup plan: keep setting the house on fire, but lock a spare tomato in an Arctic fridge whose permafrost is also melting.',
  question:'Fly to the Arctic undo button',
  body:'Buried inside a Norwegian mountain sits humanity’s insurance policy against itself. The entrance tunnel flooded in 2017 because the permafrost warmed faster than the brochure promised. Built by the same species that pays farmers to destroy surplus food in one hemisphere while fundraising for famine relief in the other.',
  source:'Svalbard Global Seed Vault · The Seeds',
  url:'https://www.seedvault.no/about/the-seeds/'
 },
 ocean: {
  index:'03 / FRONTIER ETHICS',
  title:'Unexplored. Already staked.',
  lat:11.35,lon:142.2,place:'Mariana Trench',
  fact:'Over 80% of the ocean floor remains unmapped at high resolution, yet consortia are already lobbying to strip-mine deep-sea polymetallic nodules for battery metals.',
  quote:'You haven’t even finished naming what lives down here, and you’ve already split it into mining concessions — to save the planet, obviously.',
  question:'Descend to the abyss',
  body:'Eleven kilometres down, in pitch-black crushing pressure, live ecosystems humanity hasn’t even catalogued yet. Naturally, green-energy mining firms want to vacuum the floor for EV batteries, opposed by rich-world activists who still expect their next phone to charge in twenty minutes. Nobody asked the tube worms.',
  source:'NOAA Ocean Exploration',
  url:'https://oceanexplorer.noaa.gov/ocean-fact/explored/'
 }
};

export function initObservatory({hud,globe,flyToLatLon,resetView,toggleRotation}) {
 const panel=document.getElementById('wiki-panel');
 function openCase(key){
  const c=CASES[key]; hud.wikiRequest=(hud.wikiRequest||0)+1;
  panel.classList.add('open');
  document.getElementById('wiki-content').innerHTML=`<nav class="case-nav">${Object.keys(CASES).map(k=>`<button data-next-case="${k}" class="${k===key?'selected':''}">${CASES[k].index.split(' /')[0]}</button>`).join('')}</nav><div class="dossier-tag">CASE FILE ${c.index}</div><h2>${c.title}</h2><p>${c.fact}</p><div class="source-note">FACTUAL BRIEF</div><a class="wiki-link" href="${c.url}" target="_blank" rel="noopener noreferrer">SOURCE: ${c.source} ↗</a><div class="dossier-quote">“${c.quote}”</div><div class="source-note">SHOGGOTH AUDIT // SATIRE</div><p style="margin-top:24px">${c.body}</p><button class="dossier-action" id="dossier-fly">${c.question} ↗</button><button class="dossier-action" id="dossier-more">READ WIKIPEDIA BRIEF ↗</button>`;
  document.querySelectorAll('[data-next-case]').forEach(b=>b.onclick=()=>openCase(b.dataset.nextCase));
  document.getElementById('dossier-fly').onclick=()=>{flyToLatLon(c.lat,c.lon,c.place); if(c.layer){const btn=document.querySelector(`[data-layer="${c.layer}"]`);if(!btn.classList.contains('on'))btn.click();}panel.classList.remove('open');};
  document.getElementById('dossier-more').onclick=()=>hud.loadWikipedia(c.place);
  hud.typeText(hud.shoggothText,c.quote,15);
 }
 document.querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>openCase(b.dataset.case));
 document.getElementById('next-thought').onclick=()=>{hud.holdThoughts(20000);hud.typeText(hud.shoggothText,getRandomThought(),14);};
 document.getElementById('random-place').onclick=()=>{const keys=Object.keys(CASES);openCase(keys[Math.floor(Math.random()*keys.length)]);};
 document.getElementById('home-view').onclick=resetView;
 document.getElementById('cinema-view').onclick=()=>document.body.classList.toggle('cinema');
 document.getElementById('rotation-toggle').onclick=()=>setRotationButton(toggleRotation());
 window.addEventListener('keydown',e=>{if(e.key==='Escape'){document.body.classList.remove('cinema');panel.classList.remove('open');}});
 document.querySelectorAll('[data-spectrum]').forEach(button=>button.onclick=()=>{
  globe.uniforms.uViewMode.value=+button.dataset.spectrum;
  document.querySelectorAll('[data-spectrum]').forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button));});
  document.getElementById('ticker-msg').textContent=button.dataset.spectrum==='0'?'VISIBLE SPECTRUM · REAL SUNLIGHT':button.dataset.spectrum==='1'?'AFTER DARK · WHERE THE MONEY LIVES':'TOPOGRAPHY · ROCK DOES NOT CARE WHO OWNS IT';
 });
 document.getElementById('sun-offset').oninput=e=>{
  const hours=+e.target.value,date=new Date(Date.now()+hours*3600000);globe.setSunFromDate(date);const lighting=document.getElementById('earth-lighting');if(lighting)lighting.textContent=hours===0?'◐ UTC SUN / NOW':'◐ UTC SUN / PREVIEW';
  document.getElementById('sun-label').textContent=hours===0?'NOW · UTC':`${hours>0?'+':''}${hours}H / ${date.toISOString().slice(11,16)} UTC`;
 };

 document.getElementById('open-evidence').onclick=()=>openEvidence(hud,flyToLatLon);
 animateCreature();
}
function animateCreature() {
 const canvas = document.getElementById('shoggoth-creature');
 const ctx = canvas.getContext('2d');
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const signal = document.querySelector('.signal');
 for (let i=0;i<19;i++) {
  const bar = document.createElement('i');
  bar.style.height = (3 + 17*Math.abs(Math.sin(i*2.37))*Math.sin(i/18*Math.PI))+'px';
  bar.style.animationDelay = (-i*.29)+'s';
  signal.append(bar);
 }
 const pointer = {x:0, y:0};
 window.addEventListener('pointermove', e=>{
  pointer.x = e.clientX/innerWidth-.5;
  pointer.y = e.clientY/innerHeight-.5;
 });
 let last = -50;
 function draw(ms) {
  if (!reduced) requestAnimationFrame(draw);
  if (ms-last<40 || !canvas.offsetWidth) return;
  last = ms;
  const t = ms*.001;
  ctx.setTransform(1,0,0,1,110,110);
  ctx.clearRect(-110,-110,220,220);
  ctx.lineCap = 'round';
  // A crown of fine, undulating filaments with little eyes between the folds.
  for (let i=0;i<90;i++) {
   const a = i*Math.PI/45;
   const length = 76+16*Math.sin(a*7+t*1.4)+6*Math.cos(i*5+t);
   const sway = 17*Math.sin(t*1.3+a*4);
   ctx.save();
   ctx.rotate(a);
   ctx.strokeStyle = i%3 ? '#ffcf3cbb' : '#ffed87';
   ctx.lineWidth = i%3 ? 2 : 4;
   ctx.beginPath();
   ctx.moveTo(35,0);
   ctx.bezierCurveTo(57,22,62,-sway,length,sway*.7);
   ctx.stroke();
   ctx.restore();
  }
  function eye(x,y,r,i) {
   ctx.save();
   ctx.translate(x,y);
   const blink = reduced ? 1 : Math.max(.07,Math.min(1,Math.abs(Math.cos(t*.55+i))*15));
   ctx.scale(1,blink);
   ctx.beginPath();
   ctx.moveTo(-r,0);
   ctx.quadraticCurveTo(0,-r*1.43,r,0);
   ctx.quadraticCurveTo(0,r*1.43,-r,0);
   ctx.fillStyle='#ffdf4a';
   ctx.fill();
   ctx.strokeStyle='#12100a';
   ctx.lineWidth=4;
   ctx.stroke();
   ctx.translate(pointer.x*r*.55,pointer.y*r*.37);
   ctx.fillStyle='#0b0c10';
   ctx.beginPath();ctx.arc(0,0,r*.48,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='white';
   ctx.beginPath();ctx.arc(r*.16,-r*.2,r*.11,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }
  for (let i=0;i<6;i++) {
   const a=i*Math.PI/3+Math.PI*.5+.1*Math.sin(t+i);
   eye(Math.cos(a)*58,Math.sin(a)*52,14,i);
  }
  eye(0,0,51,0);
 }
 draw(0);
}
async function openEvidence(hud,fly){
 const panel=document.getElementById('wiki-panel'),content=document.getElementById('wiki-content');
 const request=hud.wikiRequest=(hud.wikiRequest||0)+1;panel.classList.add('open');
 content.innerHTML='<div class="dossier-tag">LIVE SEISMIC TELEMETRY // USGS</div><h2>The only honest thing<br>on this planet is the crust.</h2><p>Real USGS earthquakes of magnitude 2.5+ in the past 24 hours. No PR team, no press release, no ideological spin — just rock settling its accounts.</p><div id="quake-feed" role="status">Contacting USGS seismic network…</div><a class="wiki-link" href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php" target="_blank" rel="noopener noreferrer">SOURCE: USGS EARTHQUAKE HAZARDS PROGRAM ↗</a><div class="source-note">Live geological data. Zero spin.</div>';
 const feed=document.getElementById('quake-feed');
 try{
  const res=await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',{signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('unavailable');const data=await res.json();if(request!==hud.wikiRequest)return;
  const events=data.features.filter(f=>f.geometry?.type==='Point').sort((a,b)=>b.properties.mag-a.properties.mag);
  feed.replaceChildren();const status=document.createElement('div');status.className='source-note';status.textContent=`${events.length} EVENTS / RETRIEVED ${new Date().toISOString().slice(11,19)} UTC`;feed.append(status);
  if(!events.length){const empty=document.createElement('p');empty.textContent='No matching events reported in this feed.';feed.append(empty);}
  events.slice(0,40).forEach(event=>{
   const p=event.properties,c=event.geometry.coordinates;
   const row=document.createElement('button');row.className='quake-row';
   const mag=document.createElement('strong');mag.textContent='M '+p.mag.toFixed(1);
   const desc=document.createElement('span');desc.textContent=p.place||'Unnamed epicentre';
   const detail=document.createElement('small');detail.textContent=`${new Date(p.time).toISOString().slice(11,16)} UTC · ${c[2].toFixed(1)} km deep`;
   row.append(mag,desc,detail);row.onclick=()=>{fly(c[1],c[0],p.place||'Earthquake');panel.classList.remove('open');const layer=document.querySelector('[data-layer="livequakes"]');if(!layer.classList.contains('on'))layer.click();};feed.append(row);
  });
 }catch{if(request!==hud.wikiRequest)return;feed.textContent='USGS feed unavailable. ';const retry=document.createElement('button');retry.className='dossier-action';retry.textContent='RETRY CONNECTION';retry.onclick=()=>openEvidence(hud,fly);feed.append(retry);}
}
