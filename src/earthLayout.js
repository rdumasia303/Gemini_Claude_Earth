import './earth-layout.css';
import { orbitFrame } from './viewNavigation.js';
import { icon } from './icons.js';
import { HYPOCRISY_ARCS } from './data.js';
import { escapeHTML as esc } from './locationData.js';

const panels = {
  layers: ['Layers', '#layer-panel', '.arc-index'],
  live: ['Live planet', '.live-deck', '.hud-iss', '#open-evidence'],
  cases: ['Case files', '.case-files', '.hud-pulse'],
  worlds: ['The neighbourhood', '.hud-ticker', '.earth-neighbours', '.celestial-controls'],
  lab: ['Director’s lab', '.sun-clock', '.earth-lab', '.hud-controls', '.hud-stats'],
};

function makeDial() {
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('id', 'orbit-dial');
  ring.setAttribute('viewBox', '-400 -400 800 800');
  ring.setAttribute('aria-hidden', 'true');
  const ticks = Array.from({length: 180}, (_, i) => {
    const major = i % 15 === 0;
    return `<path transform="rotate(${i*2})" d="M0 -369v-${major?12:i%5===0?7:3}" opacity="${major?.72:.4}"/>`;
  }).join('');
  ring.innerHTML = `<g stroke="currentColor" fill="none">
    <circle r="361" opacity=".26"/>${ticks}
    <circle r="397" opacity=".2" stroke-dasharray="1 9"/>
    <g stroke="var(--acid)" stroke-width="2"><path d="M-380 0h16M364 0h16M0 -380v16M0 364v16"/></g>
  </g>`;
  document.querySelector('#hud').append(ring);
  return ring;
}

export function setRotationButton(paused) {
  const button = document.querySelector('#rotation-toggle');
  button.innerHTML = icon(paused ? 'play' : 'pause') + (paused ? 'Resume orbit' : 'Pause orbit');
  button.setAttribute('aria-pressed', String(paused));
}

export function initEarthLayout({ camera, controls, director, selectArc, intro, palantir }) {
  const body = document.body;
  const find = selector => document.querySelector(selector);
  const panel = find('#instruments');
  const scroll = find('.instrument-scroll');
  const deck = find('.camera-deck');
  const presets = find('.earth-scenes');
  presets.id = 'presets';
  deck.append(presets);
  const dial = makeDial();
  const caption = find('#earth-shot-caption');
  find('.editorial').prepend(caption);

  document.querySelectorAll('[data-icon]').forEach(b => {
    b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon));
    if (b.matches('.instruments button,.lead-actions button,.view-tools button') && !b.title) b.title=b.textContent;
  });
  const catalog = document.createElement('details');
  catalog.className = 'arc-index';
  catalog.innerHTML = `<summary>Preach ≠ Practice <small>${HYPOCRISY_ARCS.length} arcs</small></summary>` +
    HYPOCRISY_ARCS.map(a=>`<button data-arc="${a.id}">${esc(a.short)}${icon('arrow')}</button>`).join('');
  panel.append(catalog);
  catalog.addEventListener('click', e=>{
    const choice = e.target.closest('[data-arc]');
    if (choice) { selectArc(choice.dataset.arc); closePanel(); }
  });
  const buttons = document.querySelectorAll('[data-panel]');
  const panes = new Map();
  for (const [id, [, ...selectors]] of Object.entries(panels)) {
    const pane = document.createElement('section');
    pane.append(...selectors.map(find));
    scroll.append(pane);
    panes.set(id, pane);
  }
  let current = null;
  function closePanel(restore = false) {
    const previous = current;
    current = null;
    panel.hidden = true;
    buttons.forEach(b=>b.setAttribute('aria-expanded', 'false'));
    if (restore) previous?.focus();
  }
  buttons.forEach(b => {
    b.setAttribute('aria-controls', panel.id);
    b.setAttribute('aria-expanded', 'false');
    b.onclick = () => {
      const wasOpen = b === current;
      closePanel();
      if (wasOpen) return;
      current = b;
      const id = b.dataset.panel;
      find('#wiki-panel').classList.remove('open');
      panel.dataset.active = id;
      find('#panel-title').textContent = panels[id][0];
      for (const [key, pane] of panes) pane.hidden = key !== id;
      panel.hidden = false;
      b.setAttribute('aria-expanded', 'true');
      scroll.scrollTop = 0;
      if (b.matches(':focus-visible')) find('.instrument-panel header button').focus();
    };
  });
  find('.instrument-panel header button').onclick = () => closePanel(true);
  document.addEventListener('pointerdown', e => {
    if (current && !e.target.closest('#instruments,[data-panel]')) closePanel();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && current && find('#cmd-palette').hidden) {
      e.stopPropagation();
      closePanel(true);
    }
  });
  panel.addEventListener('click', e => {
    if (e.target.closest('[data-case],[data-neighbour],#random-place,[data-live="palantir"],#open-evidence')) closePanel();
  });
  panel.addEventListener('change', e => {
    if (e.target.matches('#craft-select,#volcano-select')) closePanel();
  });
  find('#scry').onclick = () => palantir.toggle();
  find('#exit-cinema').onclick = () => body.classList.remove('cinema');
  find('#play-intro').onclick = () => {
    find('#wiki-panel').classList.remove('open');
    intro.play(true);
  };
  find('#toggle-presets').onclick = e => {
    presets.hidden = !presets.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!presets.hidden));
  };
  document.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => {
    director.transition = null;
    const d = camera.position.clone().sub(controls.target);
    const distance = d.length() * (b.dataset.zoom === 'in' ? .82 : 1/.82);
    camera.position.copy(controls.target).add(d.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, distance))));
    controls.update();
  });
  const sound = find('#sound');
  intro.onSound = on => {
    sound.setAttribute('aria-pressed', String(on));
    sound.innerHTML = icon(on ? 'volume' : 'mute');
  };
  sound.onclick = () => intro.toggleSound();
  // The HUD stays in the same document as each instrument, including on touch.
  // Shift the camera's optical centre, so Three's projection and picking still agree.
  const header = find('.observatory-header');
  const editorial = find('.editorial');
  const wiki = find('#wiki-panel');
  const terminal = find('#shoggoth-terminal');
  let frame;
  function measure() {
    const w = innerWidth, h = innerHeight;
    if (body.dataset.view !== 'earth' || body.matches('.intro,.palantir,.cinema')) {
      frame = {w, h, x:w/2, y:h/2, size:h*.72};
      return;
    }
    const top = header.offsetHeight;
    const bottom = deck.getBoundingClientRect().top;
    const gap = bottom - top;
    frame = orbitFrame(w,h,top,bottom,terminal.offsetHeight);
    const {x,y} = frame;
    body.style.setProperty('--stage-x', x+'px');
    body.style.setProperty('--stage-y', y+'px');
    body.style.setProperty('--stage-bottom', (h-bottom)+'px');
    body.style.setProperty('--globe-size', frame.size+'px');
    body.style.setProperty('--stage-height', gap+'px');
  }
  new MutationObserver(()=>{
    if (wiki.classList.contains('open')) {
      closePanel();
      wiki.scrollTop = 0;
    }
  }).observe(wiki, {attributes:true,attributeFilter:['class']});
  const resize = new ResizeObserver(measure);
  resize.observe(deck);
  resize.observe(header);
  resize.observe(terminal);
  window.addEventListener('resize', measure);
  new MutationObserver(() => {
    if (body.dataset.view !== 'earth' || body.matches('.cinema,.intro,.palantir')) closePanel();
    measure();
  }).observe(body,{attributes:true,attributeFilter:['data-view','class']});
  measure();
  const baseDistance = director.marbleDistance;
  let previous = '';
  return function frameView() {
    const { w, h, x, y, size } = frame;
    const bare = body.matches('.cinema,.intro,.palantir');
    const wide = body.classList.contains('neighbour-focus');
    const dist = camera.position.length();
    const full = director.shot === 'marble' && !wide && !director.follow;
    const close = !full || dist < 2.7 || body.classList.contains('arc-focus');
    const key = [w,h,x,y,size,bare,wide,close,full].join('/');
    if (key !== previous) {
      previous = key;
      editorial.classList.toggle('detail',close);
      const centred = bare || wide;
      camera.zoom = !centred && full ? size / h * Math.tan(camera.fov*Math.PI/360) * Math.sqrt(baseDistance**2-1) : 1;
      if (centred) camera.clearViewOffset();
      else camera.setViewOffset(w,h,w/2-x,h/2-y,w,h);
      camera.updateProjectionMatrix();
    }
    const diameter = size * Math.sqrt((baseDistance**2-1)/Math.max(.001,dist**2-1));
    const show = full && !bare && !close && diameter < size*1.12 && diameter > size*.68;
    if (show) dial.style.width = Math.round(diameter*800/680)+'px';
    dial.style.display = show ? '' : 'none';
    return frame.labelBounds;
  };
}
