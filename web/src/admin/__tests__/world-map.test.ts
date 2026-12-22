import { describe, it, expect } from 'vitest';
import { VIEW, classOf, classes, countryPath, project, type World } from '../../lib/world-map/equal-earth';

const world = worldJson as unknown as World;
import worldJson from '../../lib/world-map/world-110m.json';
import { NAV_GROUPS } from '../nav';
import { PAGE_PATHS, pageFromPath, type AdminPage } from '../admin-route.svelte';

describe('the Equal Earth projection', () => {
  it('puts the origin at the centre, the north up and the antimeridian at the edges', () => {
    expect(project(0, 0)).toEqual([0, -0]);
    expect(project(0, 45)[1]).toBeLessThan(0);
    expect(project(180, 0)[0]).toBeCloseTo(270.64, 1);
    expect(project(-180, 0)[0]).toBeCloseTo(-270.64, 1);
    expect(project(0, 90)[1]).toBeCloseTo(-131.73, 1);
  });

  it('frames the land from 84° N to 58° S', () => {
    expect(VIEW.x).toBeCloseTo(-270.64, 1);
    expect(VIEW.width).toBeCloseTo(541.29, 1);
    expect(VIEW.y).toBe(project(0, 84)[1]);
    expect(VIEW.y + VIEW.height).toBeCloseTo(project(0, -58)[1], 6);
  });

  it('draws each ring of a country as one closed subpath', () => {
    const d = countryPath({ c: [0, 0], r: [[0, 0, 10, 0, 10, 10], [20, 20, 30, 20, 30, 30]] });
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.match(/Z/g)).toHaveLength(2);
    expect(d.startsWith('M0 0L')).toBe(true);
  });
});

describe('the world geometry', () => {
  const codes = Object.keys(world);

  it('names every country by its ISO 3166 alpha-2 code, as the location database does', () => {
    expect(codes.length).toBeGreaterThan(170);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
    for (const code of ['AR', 'BR', 'US', 'ES', 'FR', 'NO', 'CN', 'TW', 'XK']) expect(codes).toContain(code);
    expect(codes).not.toContain('AQ');
  });

  it('draws the Malvinas as part of Argentina', () => {
    expect(codes).not.toContain('FK');
    const malvinas = world.AR.r.find((ring) => ring[0] < -57 && ring[0] > -62 && ring[1] < -50 && ring[1] > -53);
    expect(malvinas).toBeDefined();
  });

  it('places each country’s centre inside the map', () => {
    for (const code of codes) {
      const [lon, lat] = world[code].c;
      expect(Math.abs(lon), code).toBeLessThanOrEqual(180);
      expect(lat, code).toBeGreaterThan(-58);
      expect(lat, code).toBeLessThan(84);
    }
  });
});

describe('the shading classes', () => {
  it('give one class per count while the largest is small', () => {
    expect(classes(1)).toEqual([1]);
    expect(classes(3)).toEqual([1, 2, 3]);
  });

  it('grow geometrically up to the largest count, which closes the last class', () => {
    const edges = classes(1000);
    expect(edges).toEqual([4, 16, 63, 251, 1000]);
    expect(classOf(1, edges)).toBe(0);
    expect(classOf(17, edges)).toBe(2);
    expect(classOf(1000, edges)).toBe(4);
  });
});

describe('the admin navigation', () => {
  it('lists every page once, in five groups, with home first and the system last', () => {
    const pages = NAV_GROUPS.flatMap((g) => g.pages);
    expect(new Set(pages).size).toBe(pages.length);
    expect([...pages].sort()).toEqual((Object.keys(PAGE_PATHS) as AdminPage[]).sort());
    expect(NAV_GROUPS.map((g) => g.key)).toEqual(['home', 'people', 'product', 'growth', 'system']);
    expect(NAV_GROUPS[0].pages).toEqual(['overview']);
    expect(NAV_GROUPS[1].pages).toEqual(['users', 'privacy', 'institutions', 'map']);
  });

  it('opens the map at /map', () => {
    expect(pageFromPath('/map')).toBe('map');
    expect(pageFromPath('/map/')).toBe('map');
  });
});
