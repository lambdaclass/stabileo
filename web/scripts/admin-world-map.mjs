#!/usr/bin/env node
// Input: nvkelso/natural-earth-vector geojson/ne_110m_admin_0_countries.geojson (public domain).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MERGED = { 'N. Cyprus': 'CY', Somaliland: 'SO', 'Falkland Is.': 'AR' };
const SKIP = new Set(['AQ']);
const round = (v) => Math.round(v * 10) / 10;

function ring(coords) {
  const out = [];
  for (const [lon, lat] of coords) {
    const x = round(lon);
    const y = round(lat);
    if (out.length >= 2 && out[out.length - 2] === x && out[out.length - 1] === y) continue;
    out.push(x, y);
  }
  return out.length >= 6 ? out : null;
}

function area(flat) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    const cross = flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
    a += cross;
    cx += (flat[i] + flat[j]) * cross;
    cy += (flat[i + 1] + flat[j + 1]) * cross;
  }
  return { area: Math.abs(a / 2), centroid: a ? [round(cx / (3 * a)), round(cy / (3 * a))] : [flat[0], flat[1]] };
}

const source = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const world = {};
for (const feature of source.features) {
  const props = feature.properties;
  const code = MERGED[props.NAME] ?? props.ISO_A2_EH;
  if (!/^[A-Z]{2}$/.test(code) || SKIP.has(code)) continue;
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const entry = (world[code] ??= { c: null, r: [], biggest: 0 });
  for (const polygon of polygons) {
    const outer = ring(polygon[0]);
    if (!outer) continue;
    entry.r.push(outer);
    const { area: a, centroid } = area(outer);
    if (a > entry.biggest) { entry.biggest = a; entry.c = centroid; }
  }
}

const out = Object.fromEntries(Object.keys(world).sort().map((k) => [k, { c: world[k].c, r: world[k].r }]));
const target = fileURLToPath(new URL('../src/lib/world-map/world-110m.json', import.meta.url));
writeFileSync(target, JSON.stringify(out) + '\n');
console.log(`${Object.keys(out).length} countries → ${target}`);
