/**
 * Section Profile Tests — Verify THREE.Shape generation for different section types
 */

import { describe, it, expect } from 'vitest';
import {
  createIShape,
  createRHSShape,
  createRectShape,
  createCHSShape,
  createUShape,
  createLShape,
  createTShape,
  createCShape,
  createSectionShape,
} from '../section-profiles';
import type { Section } from '../../store/model.svelte';

describe('Section Profile Shapes', () => {
  describe('createIShape', () => {
    it('creates I-shape with correct vertex count', () => {
      const shape = createIShape(0.2, 0.1, 0.0056, 0.0085);
      const pts = shape.getPoints();
      // I-shape has 12 outer vertices
      expect(pts.length).toBe(13); // 12 vertices + closing = 13 getPoints
    });
  });

  describe('createRHSShape', () => {
    it('creates RHS with outer + inner hole', () => {
      const shape = createRHSShape(0.2, 0.1, 0.005);
      expect(shape.holes.length).toBe(1);
    });
  });

  describe('createRectShape', () => {
    it('creates rectangle with 4 vertices', () => {
      const shape = createRectShape(0.3, 0.2);
      const pts = shape.getPoints();
      expect(pts.length).toBe(5); // 4 + closing
    });
  });

  describe('createCHSShape', () => {
    it('creates CHS with hole for hollow', () => {
      const shape = createCHSShape(0.05, 0.005);
      expect(shape.holes.length).toBe(1);
    });

    it('creates CHS without hole for solid', () => {
      const shape = createCHSShape(0.05, 0);
      expect(shape.holes.length).toBe(0);
    });
  });

  describe('createUShape', () => {
    it('creates U-shape', () => {
      const shape = createUShape(0.2, 0.1, 0.006, 0.009);
      const pts = shape.getPoints();
      expect(pts.length).toBeGreaterThan(4);
    });
  });

  describe('createLShape', () => {
    it('creates L-shape', () => {
      const shape = createLShape(0.2, 0.2, 0.01);
      const pts = shape.getPoints();
      expect(pts.length).toBeGreaterThan(4);
    });
  });

  describe('createTShape', () => {
    it('creates T-shape', () => {
      const shape = createTShape(0.2, 0.1, 0.006, 0.009);
      const pts = shape.getPoints();
      expect(pts.length).toBeGreaterThan(4);
    });
  });

  describe('createCShape (lipped/cold-formed channel)', () => {
    it('creates a lipped-C outline from real dimensions', () => {
      const shape = createCShape(0.2, 0.075, 0.002, 0.002, 0.02, 0.002);
      const pts = shape.getPoints();
      expect(pts.length).toBeGreaterThan(8); // 12 outline vertices + closing
      // Geometry spans the real height and flange width.
      const ys = pts.map((p) => p.y), xs = pts.map((p) => p.x);
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.2, 6); // h
      expect(Math.max(...xs)).toBeCloseTo(0.075, 6);                 // b
    });
  });

  describe('createSectionShape', () => {
    it('returns I-shape for IPE section', () => {
      const sec: Section = { id: 1, name: 'IPE200', a: 0.00285, iz: 1.943e-5, shape: 'I', h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
    });

    it('returns rect for rectangular section', () => {
      const sec: Section = { id: 1, name: 'Rect', a: 0.06, iz: 4.5e-4, shape: 'rect', h: 0.3, b: 0.2 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
    });

    it('returns null for section without shape or h/b', () => {
      const sec: Section = { id: 1, name: 'Generic', a: 0.01, iz: 1e-4 };
      const shape = createSectionShape(sec);
      expect(shape).toBeNull();
    });

    it('returns RHS for hollow rectangular section', () => {
      const sec: Section = { id: 1, name: 'RHS200x100x5', a: 0.0028, iz: 1.5e-5, shape: 'RHS', h: 0.2, b: 0.1, t: 0.005 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
      expect(shape!.holes.length).toBe(1);
    });

    it('returns CHS for circular hollow section', () => {
      const sec: Section = { id: 1, name: 'CHS100x5', a: 0.0015, iz: 1e-6, shape: 'CHS', h: 0.1, t: 0.005 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
      expect(shape!.holes.length).toBe(1);
    });

    it('estimates I-shape from h and b without explicit shape', () => {
      const sec: Section = { id: 1, name: 'Unknown', a: 0.003, iz: 2e-5, h: 0.2, b: 0.1 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
    });

    it('returns a lipped-C shape for a C section (no cylinder fallback)', () => {
      const sec: Section = { id: 1, name: 'C200', a: 0.0006, iz: 1e-6, shape: 'C', h: 0.2, b: 0.075, tw: 0.002, tf: 0.002, t: 0.02, tl: 0.002 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
      expect(shape!.getPoints().length).toBeGreaterThan(8);
    });

    it('returns an L outline for an invL section instead of falling back to I', () => {
      const sec: Section = { id: 1, name: 'invL', a: 0.0005, iz: 1e-6, shape: 'invL', h: 0.1, b: 0.065, t: 0.007 };
      const shape = createSectionShape(sec);
      expect(shape).not.toBeNull();
    });
  });
});

describe('C channel degenerate-lip guard', () => {
  it('falls back to an unlipped channel when the lip length does not exceed tf', async () => {
    const { createCShape } = await import('../section-profiles');
    // t given as a wall thickness (2mm) with tf=3mm — the lipped outline would
    // self-intersect; the guard must produce a simple valid 8-point channel.
    const shape = createCShape(0.2, 0.08, 0.002, 0.003, 0.002, 0.002);
    const pts = shape.getPoints();
    expect(pts.length).toBeGreaterThan(4);
    // No NaN and the outline stays within the section bounding box
    for (const p of pts) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });
});

describe('a section given only its diameter', () => {
  it('is drawn as a round bar of that diameter, not the generic cylinder', () => {
    const tie: Section = { id: 8, name: 'Tirante Ø16', a: 0.000201, iz: 3.2e-9, h: 0.016 };
    const shape = createSectionShape(tie)!;
    expect(shape).not.toBeNull();
    const pts = shape.getPoints(32);
    const r = Math.max(...pts.map((p) => Math.hypot(p.x, p.y)));
    expect(r).toBeCloseTo(0.008, 5);
    expect(shape.holes).toHaveLength(0);
  });
});

describe('the radii a section is drawn with', () => {
  const area = (shape: import('three').Shape) => {
    const ring = (pts: { x: number; y: number }[]) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
    return ring(shape.getPoints()) - shape.holes.reduce((s, h) => s + ring(h.getPoints()), 0);
  };
  const ipe300 = { id: 1, name: 'IPE 300', shape: 'I', h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107, a: 53.8e-4, iz: 8356e-8 } as Section;

  it('draws a rolled profile with its root fillets, to its tabulated area', () => {
    expect(area(createSectionShape(ipe300)!) * 1e4).toBeCloseTo(53.8, 0);
    expect(area(createIShape(0.3, 0.15, 0.0071, 0.0107)) * 1e4, 'sharp, the fillets are missing').toBeLessThan(52.5);
  });

  it('draws a section declared welded, or declared from another program, with sharp corners', () => {
    for (const stated of [{ fabrication: 'welded' }, { declared: true }]) {
      expect(area(createSectionShape({ ...ipe300, ...stated } as Section)!)).toBeCloseTo(area(createIShape(0.3, 0.15, 0.0071, 0.0107)), 12);
    }
  });

  it('draws a cold-formed tube with its corners bent, outside 2t and inside t', () => {
    const tube = { id: 2, name: 'SHS 100x100x4', shape: 'RHS', h: 0.1, b: 0.1, t: 0.004, a: 14.95e-4, iz: 226.2e-8 } as Section;
    expect(area(createSectionShape(tube)!) * 1e4).toBeCloseTo(14.95, 1);
    expect(area(createRHSShape(0.1, 0.1, 0.004)) * 1e4, 'square corners hold more than the tube').toBeGreaterThan(15.3);
  });
});
