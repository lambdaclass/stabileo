import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 31000, fy: 25 }, S355 = { name: 'S355', e: 210000, fy: 355 };

function told(code: string, material: object, id = 'ec2-crack-width'): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    materials: [[1, { id: 1, nu: 0.2, rho: 25, ...material }]],
    sections: [[1, { id: 1, name: '30x60', a: 0.18, b: 0.3, h: 0.6, shape: 'rect' }]],
    loads: [], designData: { rcSheets: { code } },
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === id);
}

describe('who is told that Eurocode 2 crack widths are calculated', () => {
  it.each(['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete'])('concrete projects under %s', (code) => expect(told(code, C25)).toBe(true));
  it.each(['aci318-19', 'nbr6118-2023', 'cirsoc201-2025'])('not those under %s', (code) => expect(told(code, C25)).toBe(false));
  it('nor a steel one', () => expect(told('en1992-1-1', S355)).toBe(false));
});

describe('who is told that the distance between the bars of a beam is checked under IS 456', () => {
  it('its concrete projects, and no other', () => {
    expect(told('is456-2000', C25, 'is456-bar-distance')).toBe(true);
    expect(told('is456-2000', S355, 'is456-bar-distance')).toBe(false);
    for (const code of ['en1992-1-1', 'aci318-19', 'nbr6118-2023']) expect(told(code, C25, 'is456-bar-distance')).toBe(false);
  });
});

describe('who is told that crack widths are calculated under NBR 6118', () => {
  it('its concrete projects, and no other', () => {
    expect(told('nbr6118-2023', C25, 'nbr6118-crack-width')).toBe(true);
    expect(told('nbr6118-2023', S355, 'nbr6118-crack-width')).toBe(false);
    for (const code of ['en1992-1-1', 'aci318-19', 'is456-2000']) expect(told(code, C25, 'nbr6118-crack-width')).toBe(false);
  });
});

describe('who is told that the deflections of Eurocode 2 include shrinkage', () => {
  it('its concrete projects, and no other', () => {
    for (const code of ['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete']) expect(told(code, C25, 'ec2-shrinkage-deflection')).toBe(true);
    for (const code of ['aci318-19', 'nbr6118-2023', 'is456-2000']) expect(told(code, C25, 'ec2-shrinkage-deflection')).toBe(false);
    expect(told('en1992-1-1', S355, 'ec2-shrinkage-deflection')).toBe(false);
  });
});
