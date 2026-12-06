<div align="center">

# SHOGGOTH / EARTH

**Department of Human Consequences // Value Alignment Audit.**  
A cinematic planetary atlas, audited by a resident Shoggoth with a catastrophically low opinion of human consistency. Explore orbit, 3D terrain & city streets, and the solar system; factual briefs carry sources, and Shoggoth commentary is labelled satire.

### 🌍 [**LIVE DEMO → rdumasia303.github.io/Gemini_Claude_Earth**](https://rdumasia303.github.io/Gemini_Claude_Earth/)

![SHOGGOTH / EARTH — Full Earth globe with 3D Preach vs. Practice hypocrisy arcs, live NOAA aurora, and the Shoggoth Editorial Dock](screenshots/hero-earth.png)

</div>

## Screenshots

<table>
  <tr>
    <td>
      <img src="screenshots/palantir-mode.png" alt="Palantír Scrying Mode with luminous coastlines, live wind flow, USGS earthquakes, NASA EONET events, and watching eye" />
      <br />
      <sub><strong>Palantír Scrying Mode</strong> — live earthquakes, NASA EONET events, wind flow, and aurora fused into one intercept display.</sub>
    </td>
    <td>
      <img src="screenshots/surface-matterhorn.png" alt="3D Surface Engine showing the Matterhorn draped in real satellite imagery over AWS 3D terrain DEM with Esri Wayback Time Travel" />
      <br />
      <sub><strong>3D Surface Engine &amp; Wayback Time Travel</strong> — real satellite imagery draped over AWS/Mapzen 3D terrain DEM (Matterhorn).</sub>
    </td>
  </tr>
  <tr>
    <td>
      <img src="screenshots/surface-manhattan.png" alt="3D Surface Engine showing Manhattan extruded 3D buildings in obsidian and gilded brass with location brief" />
      <br />
      <sub><strong>3D City Architecture</strong> — extruded OpenStreetMap buildings, live elevation readouts, and location intelligence (Manhattan).</sub>
    </td>
    <td>
      <img src="screenshots/solar-atlas.png" alt="3D Solar System Atlas showing Saturn with rings, moons, and planetary navigation bar" />
      <br />
      <sub><strong>3D Solar System Atlas</strong> — textured worlds, planetary rings, moons, orbital playback, and true-size comparison (Saturn).</sub>
    </td>
  </tr>
</table>

## Preach vs. Practice (3D Hypocrisy Arcs)

- Twelve glowing 3D arcs span the globe from **what a place preaches** (gilded brass) to **what it actually practices** (signal vermilion), with animated traveling pulses, clickable floating globe pills, and pinned `PREACH` / `PRACTICE` callout cards whenever an arc is spotlighted.
- Driven from the bottom-center **Shoggoth Editorial Dock** (an animated many-eyed Shoggoth canvas with **⚡ NEXT HYPOCRISY**, **◎ ROAST THIS SPOT**, and **HIT SOMEONE ELSE ↗**) or toggled via **⚡ Preach vs. Practice** in the overlays panel.

## Command Palette (`Ctrl+K` / `⌘K`)

Press **`Ctrl+K`** / **`⌘K`** (or click **`⌘K`** in the top scale bar) from anywhere to jump instantly to any city, 3D terrain destination (such as the Matterhorn or Grand Canyon), Preach vs. Practice arc, planet, spacecraft, volcano, Palantír mode, live planetary overlay, guided tour, or Cinema mode.

![Global Ctrl+K / ⌘K Command Palette](screenshots/command-palette.png)

## Live planet

- **Every tracked satellite.** The CelesTrak GP catalogue (~16,600 active objects) is propagated on the GPU: SGP4's Brouwer mean motion and J2/J4 secular precession, solved per vertex, rotated into the Earth-fixed frame by sidereal time. Positions agree with a full SGP4 implementation to about 10 km near the element epoch (no drag or short-period terms). Satellites dim inside Earth's shadow. Filter by constellation or orbit class, warp the orbital clock (1×–1200×), search by name or NORAD id, hover for a readout, click for a dossier, or **ride along** with a follow camera. The catalogue is cached for two hours, matching CelesTrak's update cycle.
- **Aurora now.** NOAA SWPC's OVATION nowcast (a 1° probability grid) places the auroral curtains; planetary Kp sizes the fallback oval when the grid is unavailable. The curtains are ray-marched: folded arcs along magnetic latitude, vertical rays, a green 557.7 nm lower border and faint red oxygen emission above. Placement is live; the structure within it is illustrative and heights are exaggerated.
- **Wind flow.** Open-Meteo 10 m winds on a 10° grid (540 points, cached for an hour) drive 65,000 GPU particles whose trails are wrapped round the globe and coloured by speed.

## Palantír mode

Press **P** or choose **PALANTÍR**. The globe becomes dark scrying glass — luminous coastlines, contours and graticule — and every live feed is fused into one intercept display: USGS earthquakes (M2.5+, 24 h) and NASA EONET events as pulsing blips, the satellite swarm, wind and aurora. The intercept log lists each signal with its source; auto-scry locks onto signals in turn. A Shoggoth eye watches the cursor. Escape closes the stone.

## Rendering

- One physically based atmosphere (Rayleigh, Mie and ozone, single scattering with a multiple-scattering fill) feeds the sky limb, aerial perspective over the terrain and clouds, and the sunlight reaching the ground, so the terminator reddens naturally and the limb glows from orbit. Thickness is exaggerated about nine-fold for visibility; vertical optical depths stay physical. Night-side limbs show a thin green airglow layer.
- Oceans use a GGX sun glint that breaks into animated wave glitter up close; city lights warm from sodium orange to white cores and glow through cloud decks.
- Lens response: a glare, diffraction starburst and ghosts whose strength follows the analytic fraction of the solar disc visible past Earth's limb, plus film grain, vignette and slight chromatic fringing.
- **07 / Sunrise** parks the camera above the limb and lets the real Sun rise over the atmosphere.
- Resolution adapts on slower GPUs: the pixel ratio steps down when frames run long and recovers with headroom.

## The Shoggoth

A skippable cinematic introduction plays on arrival (any key, click or **SKIP INTRO**; `?nointro` in the URL or reduced-motion preferences skip it). Sound is opt-in: a synthesised drone and the creature's voice through the browser's speech synthesis. There are also some easter eggs. The console has hints.

## Earth observatory

- An 8K Earth with displaced terrain, normal-map detail, rich surface colour, ocean highlights, six drifting cloud layers with internal shading and sunlit edges, a day/night boundary, city lights and an atmosphere integrating Rayleigh and Mie scattering with view- and sunlight-path extinction.
- A ray-marched polar emission volume replaces the old latitude-ring meshes. Animated, domain-warped light sheets spread across both tilted polar caps, with diffuse emission and green-to-violet altitude colour. The effect is a cinematic storm illustration, not a physical space-weather forecast. Six director presets reveal the blue marble, polar night, the Himalayas, orbital dawn, electrical civilisation and volcanic sites.
- Adjust polar emission intensity and terrain exaggeration from 1× to 60×, switch between cinematic and approximate UTC sunlight, preview the Sun ±12 hours, and toggle HDR bloom, clouds, auroras, aircraft, spacecraft, lightning and volcanic illustrations.
- Modelled ISS, Hubble and illustrative Earth-observation/communications spacecraft. Select a craft to follow it, orbit the model and open its mission brief. Models include solar arrays, modules, radiators and telescope hardware; directional illumination and shadow mapping shade the hardware.
- Circular orbital motion uses nominal altitude/inclination and periods calculated from Earth's gravitational parameter. Pause or select 1×, 60× or 600× playback. ISS telemetry takes precedence while a recent reading is available.
- Animated aircraft connect real airport coordinates along great-circle paths, leaving fading trails. Click aircraft for route distances and interpretation.
- Nine selectable volcanic sites with illustrative lava, craters and plumes, geological summaries and Smithsonian Global Volcanism Program links. These animations **do not report current eruptions**.
- Scroll down to enter the city map, select city labels, or click the surface for identification and weather. Search, curated layers, live earthquake/event feeds, source files and the guided autopsy remain available.
- **Cinema** hides the HUD; **Home** restores the blue marble. Director views pause automatic Earth rotation; the rotation button resumes it.

## Earth’s neighbourhood

All seven other planets render in the Earth scene, including Saturn’s and Uranus’s rings. Natural-body radii and orbital distances share one scale. **System** frames the orbits; the planet bar, locators and **Recenter** bring tiny bodies into view. **Home** returns to the globe. On phones, **Explore**, **Controls**, and **Details** open one scrollable panel at a time, and the auditor's current remark sits above the tab bar in full; tapping it calls up the next one. All three views use this layout; planet lists, playback settings, effects and information stay available without covering the scene by default. Desktop panels return when the viewport widens, where they flow inside two side rails and a centred stage rather than fixed offsets: panels stack in order and a shorter screen scrolls its rail instead of stacking two panels on top of each other. Phones and other small or touch screens load a reduced texture set and lighter geometry so the solar atlas fits inside a mobile graphics budget; the site says so, and is best viewed on desktop. A view that still fails to start reports why and offers another attempt rather than a dead end.

The Moon follows an inclined elliptical orbit at physical scale and keeps its near face towards Earth. Its lighting uses the Sun’s position, including Earth occultation. Planet positions use the JPL approximate Keplerian model; natural moons use simplified paths and initial phases, not observational ephemerides. Cinematic lighting presets rotate the celestial frame coherently. Artificial hardware remains enlarged.

Both views start with **Gentle** playback: one simulated day per 200 seconds. Faster settings and pause remain available. Spacecraft have their own playback control. The Sun uses animated granulation, active-region shading, limb darkening, corona and prominence loops; exposure and plasma effects are artistic.

Volcanic illustrations are **enabled by default**; their source-linked briefs and controls remain available.

## 3D Surface Engine (`02 SURFACE 3D`)

The MapLibre GL JS surface engine drapes real satellite imagery and extruded OpenStreetMap buildings onto **AWS Open Data / Mapzen Terrarium 3D terrain DEM** tiles, with live ground elevation readouts under the cursor and map center:

- **Three 3D modes:** **HYBRID 3D** (satellite + translucent 3D buildings + terrain), **SATELLITE 3D** (clean aerial imagery over 3D terrain), and **ANATOMY 3D** (hillshaded vector map + opaque 3D buildings), plus a **⛰ TERRAIN** toggle, **2D / 3D** pitch toggle, and **↻ ORBIT** turntable.
- **Historical Satellite Time Travel (`◷ TIME TRAVEL`):** Scrub through a decade of real **Esri World Imagery Wayback** snapshots (2014 → latest) draped directly over 3D terrain.
- **Path & 3D Elevation Profile (`⌁ PROFILE`):** Click two or more waypoints across mountains or streets to plot distance, elevation gain/loss, grade, and a live SVG elevation profile.
- **GeoJSON & KML Import (`⊞ IMPORT`):** Click to import or drag-and-drop `.geojson`, `.json`, or `.kml` files directly onto the 3D terrain with automatic camera framing.
- **Eleven curated destinations** spanning cities and terrain showcases (Manhattan, London, Tokyo, Dubai, Hong Kong, San Francisco, Rio de Janeiro, Matterhorn, Grand Canyon, Singapore, Paris), plus global place/coordinate search, clickable 3D building inspection, and shareable coordinate links.

The intelligence panel offers location summaries, modelled weather and air quality, and nearby Wikipedia places within 10 km. Each panel shows availability rather than substituting invented readings. Map tiles and external information require a network connection.

## Solar atlas

A separate scene contains textured worlds, an animated solar surface and corona, planetary rings, selectable close-ups and source-linked field notes. Compare planetary radii at one scale or vary orbital playback. The separate solar atlas is a **playground, not to scale**: worlds are enlarged, planetary orbits compressed, and moons brought closer and enlarged for visibility. **Inner worlds** frames the terrestrial orbits. The main Earth observatory keeps physical radii and distances. The size comparison excludes the Sun and uses arranged spacing and studio lighting. **Field notes** opens the information panel; the moon selector offers a whole satellite system or a tracked individual moon. Recenter and zoom buttons supplement drag, scroll and pinch controls.

## Sources and interpretation

| Feature | Source / limits |
| --- | --- |
| Earth, Moon and planet textures | Bundled Solar System Scope imagery, CC BY 4.0; not live imagery |
| Surface relief | Exaggerated global heightmap and normal map; not surveying data |
| Sun, atmosphere, clouds and auroras | Real-time rendering approximations; cinematic presets deliberately stage illumination. Cloud patterns and auroral activity are not forecasts |
| Aircraft, lightning, volcanic animations | Illustrations at enlarged scales; not live activity feeds |
| ISS | wheretheiss.at position requested every 10 seconds; recent telemetry replaces the illustrative orbit |
| Other spacecraft | Nominal circular orbital shells and enlarged illustrative hardware; no live phase, attitude or engineering accuracy claimed |
| Natural moons | Physical radii and distances, simplified orbital paths and phases; generic lunar surface imagery is illustrative |
| City streets / buildings | OpenFreeMap / OpenStreetMap vector tiles; coverage and height detail vary |
| 3D surface terrain DEM | Mapzen / AWS Open Data Terrarium elevation tiles (1.35× exaggeration in 3D mode) |
| Surface satellite & Wayback archive | Esri World Imagery & Esri Wayback historical releases (2014 → latest); acquisition dates vary, not live |
| Search / surface identification | Open-Meteo geocoding, OpenStreetMap Nominatim |
| Weather and air quality | Open-Meteo model outputs; source times and units shown |
| Encyclopedia / nearby places | Wikipedia summaries and geographic search |
| Satellite catalogue | CelesTrak GP data (active group); GPU propagation with SGP4 secular terms, ~10 km near epoch |
| Aurora placement / Kp | NOAA SWPC OVATION nowcast and planetary K-index; curtain structure illustrative |
| Wind flow | Open-Meteo 10 m wind, 10° grid interpolated; not a forecast product |
| Earthquake layer, event log, Palantír blips | USGS M2.5+ daily GeoJSON; reports may be revised |
| Natural events | NASA EONET open events from the last ten days |
| Curated hypocrisy arcs, nuclear, conflict, cable, flight, fault and population layers | Bundled datasets and schematic connections; not live or exhaustive; Shoggoth verdicts are satire |
| Case files / volcano and mission briefs | Links to the respective primary sources inside the app |

External services may be unavailable or rate-limited. This is an exploratory atlas, not an emergency alert service. Editorial commentary and verdicts are satire.

## Development

```bash
npm install
npm run dev
npm run build
node --test tests/*.test.js
```

Vite serves `/`, matching the current deployment base, and writes production assets to `dist/`. No API keys or backend are required. The bundled 8K imagery makes initial loading substantial. Pixel ratio is capped at 2; the city map and solar atlas load on demand. WebGL2 is required for the city map. Bloom can be disabled on slower graphics hardware.

Keyboard: `Ctrl+K` / `⌘K` Command Palette, `P` Palantír, `H` diagnostics, `B` bloom, `A` aurora, `T` atmosphere, `O` orbital hardware, `S` solar atlas, `L` city labels, `R` stars, `X` hover inspection, `G` guided tour, `Escape` close/return. Shortcuts are ignored while typing. Reduced-motion handling freezes polar-light evolution and covers automatic globe rotation, Shoggoth animation and text transitions; individual scene effects can also be disabled in the director controls.

## Validation

Production build plus local Chrome/Playwright checks inspect JavaScript and shader errors and exercise Earth presets, bloom and sunlight controls, volcano selection/dossiers, spacecraft follow/dossiers, source files, mobile controls, city tiles/weather, Saturn close-up and the solar size comparison. Software-rendered browser screenshots support visual inspection; these checks do not establish frame rates on user hardware or guarantee external feed uptime.

## Credits

Original Earth application directed by rdumasia and built with Antigravity, Gemini, and Claude. Observatory, city explorer, solar atlas and expanded Earth rendering by Codex.

Textures: [Solar System Scope](https://www.solarsystemscope.com/textures), CC BY 4.0. Rendering: Three.js and MapLibre GL JS. Build tooling: Vite. Fonts: Google Fonts. Map attribution is displayed in the surface explorer.
