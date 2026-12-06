import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV } from '../src/SatelliteSwarm.js';

const HEAD = 'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT';
const ROWS = [
  'ISS (ZARYA),1998-067A,2026-09-26T09:35:00.000000,15.50,.0006,51.63,120.0,80.0,280.0,0,U,25544,999,1,.0001,.0001,0',
  'STARLINK-1234,2020-012A,2026-09-26T09:35:00.000000,15.06,.0001,53.05,10.0,90.0,270.0,0,U,45000,999,1,.0001,.0001,0',
  'INTELSAT 901,2001-024A,2026-09-26T09:35:00.000000,1.0027,.0002,0.02,80.0,200.0,160.0,0,U,26824,999,1,0,0,0',
  '"NAVSTAR 81 (USA 319), BLOCK III",2021-054A,2026-09-26T09:35:00.000000,2.0056,.001,55.0,10.0,20.0,30.0,0,U,48859,999,1,0,0,0',
];

test('parses mean elements into orbital geometry', () => {
  const [iss] = parseCSV([HEAD, ROWS[0]].join('\n'));
  const altitude = (iss.a - 1) * 6371;
  assert.ok(altitude > 380 && altitude < 460, `ISS semi-major axis altitude ${altitude}`);
  assert.ok(Math.abs(iss.period - 92.9) < 0.2);
  // J2 regresses the node of a prograde orbit westwards.
  assert.ok(iss.raanDot < 0);
});

test('classifies constellations and orbit regimes, including quoted names', () => {
  const sats = parseCSV([HEAD, ...ROWS].join('\n'));
  assert.deepEqual(sats.map(s => s.cls), ['station', 'starlink', 'geo', 'gnss']);
  assert.equal(sats[3].name, 'NAVSTAR 81 (USA 319), BLOCK III');
});
