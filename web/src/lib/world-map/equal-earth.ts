const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;
const RAD = Math.PI / 180;

export const SCALE = 100;

export function project(lon: number, lat: number): [number, number] {
  const theta = Math.asin(M * Math.sin(lat * RAD));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const x = (lon * RAD * Math.cos(theta)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x * SCALE, -y * SCALE];
}

export interface Country { c: [number, number]; r: number[][] }
export type World = Record<string, Country>;

const fixed = (v: number) => Math.round(v * 10) / 10;

export function countryPath(country: Country): string {
  return country.r
    .map((ring) => {
      let d = '';
      for (let i = 0; i < ring.length; i += 2) {
        const [x, y] = project(ring[i], ring[i + 1]);
        d += `${i === 0 ? 'M' : 'L'}${fixed(x)} ${fixed(y)}`;
      }
      return `${d}Z`;
    })
    .join('');
}

export const VIEW = (() => {
  const [right] = project(180, 0);
  const [, top] = project(0, 84);
  const [, bottom] = project(0, -58);
  return { x: -right, y: top, width: 2 * right, height: bottom - top };
})();

export function classes(max: number, steps = 5): number[] {
  if (max <= steps) return Array.from({ length: Math.max(1, max) }, (_, i) => i + 1);
  const out: number[] = [];
  for (let k = 1; k <= steps; k++) {
    const edge = k === steps ? max : Math.max(1, Math.round(max ** (k / steps)));
    if (!out.length || edge > out[out.length - 1]) out.push(edge);
  }
  return out;
}

export function classOf(count: number, edges: number[]): number {
  const i = edges.findIndex((edge) => count <= edge);
  return i === -1 ? edges.length - 1 : i;
}
