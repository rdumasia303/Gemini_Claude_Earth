import { CITIES, HYPOCRISY_ARCS } from './data.js';
import { DESTINATIONS, escapeHTML as esc } from './locationData.js';
import { BODIES } from './planetData.js';
import { ORBITAL_CRAFT } from './Orbits.js';
import { VOLCANOES } from './LivingEarth.js';

// Global Ctrl+K / Cmd+K Command Palette — instant jump to any city, 3D mountain,
// Preach vs. Practice arc, planet, spacecraft, volcano, or live planetary system.
export class CommandPalette {
  constructor(actions) {
    this.actions = actions;
    this.openState = false;
    this.activeIdx = 0;
    this.items = this.buildIndex();
    this.filtered = [];

    const el = this.el = document.createElement('div');
    el.id = 'cmd-palette';
    el.hidden = true;
    el.innerHTML = `<div class="cmd-backdrop"></div>
      <div class="cmd-dialog" role="dialog" aria-modal="true" aria-label="Command palette">
        <div class="cmd-input-row">
          <span class="cmd-icon">⌘</span>
          <input id="cmd-input" type="text" aria-label="Search the atlas" placeholder="Jump to any city, Matterhorn, hypocrisy arc, planet, or command…" autocomplete="off" spellcheck="false">
          <kbd>ESC</kbd>
        </div>
        <div class="cmd-list" id="cmd-list"></div>
        <div class="cmd-foot"><span>↑↓ NAVIGATE</span><span>↵ EXECUTE</span><span>CTRL+K / ⌘K ANYWHERE</span></div>
      </div>`;
    document.body.append(el);

    this.input = el.querySelector('#cmd-input');
    this.list = el.querySelector('#cmd-list');
    el.querySelector('.cmd-backdrop').onclick = () => this.close();
    this.input.oninput = () => this.render(this.input.value);
    this.input.onkeydown = e => this.onInputKey(e);

    document.addEventListener('keydown', e => {
      if (document.body.classList.contains('intro')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.toggle();
      } else if (e.key === 'Escape' && this.openState) {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      } else if (this.openState && e.key === 'Tab') {
        e.preventDefault();
        this.input.focus();
        this.setActive(this.activeIdx + (e.shiftKey ? -1 : 1));
      }
    }, true);
    document.getElementById('open-cmd')?.addEventListener('click', () => this.open());
  }

  buildIndex() {
    const a = this.actions;
    const out = [
      { cat: 'COMMAND', label: 'Toggle Palantír Scrying Mode', meta: 'P', run: () => a.palantir() },
      { cat: 'COMMAND', label: 'Toggle 16,000 Live Satellites (CelesTrak)', meta: 'LIVE', run: () => a.toggleLive('sats') },
      { cat: 'COMMAND', label: 'Toggle Global Surface Wind Streamlines', meta: 'LIVE', run: () => a.toggleLive('wind') },
      { cat: 'COMMAND', label: 'Toggle Live NOAA Aurora Oval', meta: 'LIVE', run: () => a.toggleLive('aurora') },
      { cat: 'COMMAND', label: 'Start / Stop Guided Autopsy Tour', meta: 'G', run: () => a.tour() },
      { cat: 'COMMAND', label: 'Open 3D Solar System Atlas', meta: 'S', run: () => a.openSolar() },
      { cat: 'COMMAND', label: 'Reset Orbit to Blue Marble', meta: 'HOME', run: () => a.home() },
      { cat: 'COMMAND', label: 'Toggle Cinema Mode', meta: 'CLEAN VIEW', run: () => a.cinema() },
      { cat: 'COMMAND', label: 'Play intro', meta: 'SHOGGOTH', run: () => a.activate('#play-intro') },
    ];
    for (const b of document.querySelectorAll('[data-earth-shot]')) {
      out.push({ cat:'CAMERA', label:b.querySelector('strong').textContent, meta:'PRESET '+b.querySelector('small').textContent, run:() => a.activate(b) });
    }
    for (const b of document.querySelectorAll('.case-card')) {
      const label = Array.from(b.querySelector('strong').childNodes, n => n.textContent || ' ').join('');
      out.push({ cat:'CASE FILE', label, meta:b.querySelector('.case-index').textContent, run:() => a.activate(b) });
    }
    for (const b of document.querySelectorAll('[data-panel]')) {
      out.push({ cat:'PANEL', label:b.textContent.trim(), meta:'EARTH', run:() => a.activate(b) });
    }
    for (const arc of HYPOCRISY_ARCS) {
      out.push({ cat: 'HYPOCRISY', label: arc.short, meta: arc.title, run: () => a.selectArc(arc.id) });
    }
    for (const d of DESTINATIONS) {
      out.push({ cat: '3D SURFACE', label: `${d.name} (${d.country})`, meta: 'TERRAIN + SATELLITE', run: () => a.openSurface(d) });
    }
    for (const b of BODIES) {
      out.push({ cat: 'SOLAR BODY', label: b.name, meta: b.kind.split(' /')[0], run: () => a.focusBody(b.id) });
    }
    for (const c of ORBITAL_CRAFT) {
      out.push({ cat: 'SPACECRAFT', label: c.name, meta: `${c.altitude} km`, run: () => a.focusCraft(c.id) });
    }
    VOLCANOES.forEach((v, i) => {
      out.push({ cat: 'VOLCANO', label: `${v.name} · ${v.region}`, meta: '3D ERUPTION', run: () => a.focusVolcano(i) });
    });
    for (const c of CITIES) {
      out.push({ cat: 'GLOBE CITY', label: c.n, meta: `${c.lat.toFixed(1)}°, ${c.lon.toFixed(1)}°`, run: () => a.openSurface({ name: c.n, lat: c.lat, lon: c.lon }) });
    }
    return out;
  }

  toggle() { this.openState ? this.close() : this.open(); }

  open() {
    this.previousFocus = document.activeElement;
    this.openState = true;
    this.el.hidden = false;
    this.input.value = '';
    this.render('');
    this.input.focus();
  }

  close() {
    this.openState = false;
    this.el.hidden = true;
    this.previousFocus?.focus({preventScroll:true});
  }

  render(query) {
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu,'');
    const q = normalize(query.trim());
    this.filtered = q
      ? this.items.filter(it => normalize(`${it.label} ${it.cat} ${it.meta}`).includes(q))
        .sort((a,b) => Number(normalize(b.label).startsWith(q))-Number(normalize(a.label).startsWith(q))).slice(0, 24)
      : this.items.slice(0, 18);
    this.activeIdx = 0;
    this.list.scrollTop = 0;
    if (!this.filtered.length) {
      this.list.innerHTML = '<div class="cmd-empty">No matching command or location. Try "Matterhorn", "Palantír", "Oslo", or "Mars".</div>';
      return;
    }
    this.list.innerHTML = this.filtered.map((it, i) =>
      `<button class="cmd-item ${i === 0 ? 'active' : ''}" data-i="${i}"><span class="cmd-cat">${esc(it.cat)}</span><strong>${esc(it.label)}</strong><small>${esc(it.meta)}</small></button>`
    ).join('');
    this.list.querySelectorAll('.cmd-item').forEach(b => {
      b.onclick = () => this.execute(+b.dataset.i);
      b.onmouseenter = () => this.setActive(+b.dataset.i);
    });
  }

  setActive(i) {
    if (!this.filtered.length) return;
    this.activeIdx = (i + this.filtered.length) % this.filtered.length;
    this.list.querySelectorAll('.cmd-item').forEach((el, idx) => el.classList.toggle('active', idx === this.activeIdx));
    this.list.querySelector('.cmd-item.active')?.scrollIntoView({ block: 'nearest' });
  }

  onInputKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); this.setActive(this.activeIdx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.setActive(this.activeIdx - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); this.execute(this.activeIdx); }
  }

  execute(i) {
    const item = this.filtered[i];
    if (!item) return;
    this.close();
    item.run();
  }
}
