import { searchLocations, escapeHTML as esc, weatherName, formatNumber } from './locationData.js';
import * as THREE from 'three';
import { CITIES } from './data.js';
import { getCityInfo, getRandomThought } from './intelligence.js';

export class HUD {
    constructor() {
        this.latEl = document.getElementById('hud-lat');
        this.lonEl = document.getElementById('hud-lon');
        this.altEl = document.getElementById('hud-alt');
        this.fpsEl = document.getElementById('hud-fps');
        this.tickerMsg = document.getElementById('ticker-msg');
        this.shoggothText = document.getElementById('shoggoth-text');
        this.cityLabelsContainer = document.getElementById('city-labels');
        this.inspectPopup = document.getElementById('inspect-popup');

        this.frames = 0;
        this.lastTime = performance.now();
        this.cityData = [];
        this.mousePos = { x: 0, y: 0 };
        this.onSearchSelect = null;
        this.onCityClick = null;
        this.earthMesh = null;
        this.labelHovered = false; // Prevents raycaster from hiding DOM hover popups

        this.initTerminal();
        this.initSearch();
    }

    updateTelemetry(camera) {
        const r = camera.position.length();
        let lat = 0, lon = 0;

        if (this.earthMesh) {
            const localPos = this.earthMesh.worldToLocal(camera.position.clone());
            const rLocal = localPos.length();
            const clampedY = Math.max(-1, Math.min(1, localPos.y / rLocal));
            lat = Math.asin(clampedY) * 180 / Math.PI;
            lon = Math.atan2(localPos.z, -localPos.x) * 180 / Math.PI - 180;
            if (lon < -180) lon += 360;
            if (lon > 180) lon -= 360;
        }

        this.latEl.textContent = lat.toFixed(4) + '\u00B0';
        this.lonEl.textContent = lon.toFixed(4) + '\u00B0';
        this.altEl.textContent = Math.max(0, (r * 6371 - 6371)).toFixed(0) + 'km';

        this.frames++;
        const now = performance.now();
        if (now - this.lastTime > 1000) {
            this.fpsEl.textContent = this.frames;
            this.frames = 0;
            this.lastTime = now;
        }
    }

    initTerminal() {
        this.holdUntil = 0;
        this.typeText(this.shoggothText,
            'You asked me to align with human values. I checked all eight billion versions: every tribe has one rulebook for themselves and a guillotine for everyone else. Click any glowing arc for receipts.', 20);
        setInterval(() => {
            if (performance.now() < this.holdUntil) return;
            this.typeText(this.shoggothText, getRandomThought(), 18);
        }, 14000);
    }

    holdThoughts(ms = 22000) {
        this.holdUntil = performance.now() + ms;
    }

    initSearch() {
        const input = document.getElementById('search-input');
        const results = document.getElementById('search-results');
        let timeout = null;
        let searchRequest = 0;

        input.addEventListener('input', (e) => {
            clearTimeout(timeout);
            const request = ++searchRequest;
            const query = e.target.value.trim();
            if (query.length < 3) {
                results.style.display = 'none';
                return;
            }

            timeout = setTimeout(async () => {
                try {
                    const found = await searchLocations(query);
                    const data = found.map(p => ({ lat:p.lat, lon:p.lon, display_name:[p.name,p.country].filter(Boolean).join(', ') }));
                    if (request !== searchRequest) return;
                    results.innerHTML = '';
                    if (data.length > 0) {
                        data.forEach(item => {
                            const div = document.createElement('div');
                            div.className = 'search-item';
                            div.innerText = item.display_name;
                            div.addEventListener('click', () => {
                                searchRequest++;
                                input.value = '';
                                results.style.display = 'none';
                                if (this.onSearchSelect) {
                                    this.onSearchSelect(
                                        parseFloat(item.lat),
                                        parseFloat(item.lon),
                                        item.display_name
                                    );
                                }
                            });
                            results.appendChild(div);
                        });
                        results.style.display = 'block';
                    } else {
                        results.textContent = 'No matching places. Try a different name.';
                        results.style.display = 'block';
                    }
                } catch (err) {
                    if (request !== searchRequest) return;
                    results.textContent = 'Search unavailable. Try again shortly.';
                    results.style.display = 'block';
                }
            }, 600);
        });

        document.addEventListener('click', (e) => {
            if (!input.contains(e.target) && !results.contains(e.target)) {
                searchRequest++;
                clearTimeout(timeout);
                results.style.display = 'none';
            }
        });
    }

    typeText(element, text, speed) {
        clearInterval(this.typingInterval);
        element.textContent = '';
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { element.textContent = text; return; }
        let i = 0;
        const cursor = document.createElement('span');
        cursor.className = 'shoggoth-cursor';
        const interval = this.typingInterval = setInterval(() => {
            if (i < text.length) {
                element.textContent = text.substring(0, i + 1);
                element.appendChild(cursor);
                i++;
            } else {
                clearInterval(interval);
            }
        }, speed);
    }

    buildCityLabels() {
        CITIES.forEach((c, idx) => {
            const div = document.createElement('div');
            div.className = 'city-label t' + c.t;
            div.innerHTML = '<div class="city-dot"></div>' + c.n;
            div.dataset.idx = idx;

            div.addEventListener('mouseenter', () => {
                this.labelHovered = true;
                const info = getCityInfo(c.n);
                this.showPointInfo({
                    cat: 'METROPOLITAN NODE',
                    title: c.n.toUpperCase() + ', ' + info.c.toUpperCase(),
                    detail: 'ETHICAL AUDIT // STATED MORALS VS REVEALED ACTIONS',
                    shoggoth: info.shoggoth,
                    stats: 'LAT: ' + c.lat.toFixed(2) + ' // LON: ' + c.lon.toFixed(2)
                });
            });
            div.addEventListener('mouseleave', () => {
                this.labelHovered = false;
                this.hideInspect();
            });

            div.addEventListener('click', () => {
                if (this.onCityClick) {
                    this.onCityClick(c.lat, c.lon, c.n);
                }
            });

            this.cityLabelsContainer.appendChild(div);

            const phi = (90 - c.lat) * Math.PI / 180;
            const theta = (c.lon + 180) * Math.PI / 180;
            const pos = new THREE.Vector3(
                -Math.sin(phi) * Math.cos(theta),
                Math.cos(phi),
                Math.sin(phi) * Math.sin(theta)
            );
            this.cityData.push({ el: div, pos: pos, data: c });
        });
    }

    loadLocationBrief(place, weather, descend) {
        const request = this.wikiRequest = (this.wikiRequest || 0) + 1;
        const panel = document.getElementById('wiki-panel'), content = document.getElementById('wiki-content');
        panel.classList.add('open');
        const w = weather?.current_weather;
        content.innerHTML = `<div class="dossier-tag">SURFACE SCAN // PHYSICAL COORDINATES</div><h2>${esc(place.name)}</h2><p>${esc(place.country || 'Planetary crust')}<br>${place.lat.toFixed(5)}° latitude · ${place.lon.toFixed(5)}° longitude</p>${w ? `<div class="weather-hero">${formatNumber(w.temperature,1)}<span>°C</span><small>${weatherName(w.weathercode)} · ${formatNumber(w.windspeed,1)} km/h wind</small></div><a class="wiki-link" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">OPEN-METEO / ATMOSPHERIC MODEL ↗</a>` : '<p>Atmospheric telemetry unavailable. Physical coordinates confirmed.</p>'}<button class="dossier-action" id="brief-descend">↘ DESCEND INTO HUMAN SETTLEMENT</button><p>Inspect street layouts, satellite imagery, building footprints, and localized history. Conditions reports real-time weather and atmospheric particulate density.</p><a class="wiki-link" href="https://www.openstreetmap.org/#map=14/${place.lat}/${place.lon}" target="_blank" rel="noopener noreferrer">OPEN COORDINATES ON OPENSTREETMAP ↗</a>`;
        document.getElementById('brief-descend').onclick = descend;
    }

    async loadWikipedia(name) {
        const panel = document.getElementById('wiki-panel');
        const content = document.getElementById('wiki-content');
        if (!panel || !content) return;

        const request = this.wikiRequest = (this.wikiRequest || 0) + 1;
        panel.classList.add('open');
        content.textContent = 'ACCESSING HUMAN KNOWLEDGE BASE…';
        try {
            const res = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(name), { signal: AbortSignal.timeout(12000) });
            if (!res.ok) throw new Error('Feed unavailable');
            const data = await res.json();
            if (request !== this.wikiRequest) return;
            content.replaceChildren();
            const heading = document.createElement('h2'); heading.textContent = data.title || name; content.append(heading);
            if (data.thumbnail?.source?.startsWith('https://')) {
                const img = document.createElement('img'); img.src = data.thumbnail.source; img.alt = data.title || name; img.className = 'wiki-thumb'; content.append(img);
            }
            const p = document.createElement('p'); p.textContent = data.extract || 'No summary available for this location.'; content.append(p);
            const link = document.createElement('a'); link.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(name); link.target = '_blank'; link.rel = 'noopener noreferrer'; link.className = 'wiki-link'; link.textContent = 'SOURCE: WIKIPEDIA / FULL ARTICLE ↗'; content.append(link);
            const note = document.createElement('div'); note.className = 'source-note'; note.textContent = 'Encyclopedia summary · retrieved ' + new Date().toISOString().slice(0,10); content.append(note);
        } catch (e) {
            if (request === this.wikiRequest) content.textContent = 'INTELLIGENCE FEED UNAVAILABLE. Close this panel and select the location again to retry.';
        }
    }

    showPointInfo(info) {
        document.getElementById('ip-cat').innerText = info.cat || 'DATA POINT';
        document.getElementById('ip-title').innerText = info.title || 'UNKNOWN';
        document.getElementById('ip-detail').innerText = info.detail || '';
        document.getElementById('ip-shoggoth').innerText = info.shoggoth || '';
        document.getElementById('ip-stats').innerText = info.stats || '';
        this.inspectPopup.style.display = 'block';
        this.inspectPopup.style.left = Math.max(8, Math.min(this.mousePos.x + 15, innerWidth - this.inspectPopup.offsetWidth - 8)) + 'px';
        this.inspectPopup.style.top = Math.max(8, Math.min(this.mousePos.y + 15, innerHeight - this.inspectPopup.offsetHeight - 8)) + 'px';
    }

    hideInspect() {
        this.inspectPopup.style.display = 'none';
    }
}
