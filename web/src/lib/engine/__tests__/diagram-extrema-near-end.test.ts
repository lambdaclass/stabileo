import { describe, expect, it } from 'vitest';
import { criticalDiagramStations3D, computeDiagram3D } from '../diagrams-3d';
import type { ElementForces3D } from '../types-3d';

// An arm of the cantilever rack under 1.2 D + 1.6 L: a uniform load on a cantilever, whose moment
// has its vertex at the free end. The root finder puts that vertex at t = 0.999999999999999.
const arm = {"elementId":59,"length":1.2010412149464313,"nStart":-0.6494638625040304,"nEnd":2.949029909160572e-15,"vyStart":-2.879912020664621e-19,"vyEnd":-2.879912020664621e-19,"vzStart":15.58713270009684,"vzEnd":-1.5681900222830336e-14,"mxStart":-1.6093625997831708e-21,"mxEnd":-1.6093625997831708e-21,"myStart":-9.36039439782777,"myEnd":-1.3183898417423734e-16,"mzStart":-4.1131919918668826e-19,"mzEnd":-1.3552527156068878e-21,"releaseMyStart":false,"releaseMyEnd":false,"releaseMzStart":false,"releaseMzEnd":false,"releaseTStart":false,"releaseTEnd":false,"qYI":0,"qYJ":0,"distributedLoadsY":[{"qI":0,"qJ":0,"a":0,"b":1.2010412149464313},{"qI":0,"qJ":0,"a":0,"b":1.2010412149464313}],"pointLoadsY":[],"qZI":-12.978016496121716,"qZJ":-12.978016496121716,"distributedLoadsZ":[{"qI":-0.1891131605396113,"qJ":-0.1891131605396113,"a":0,"b":1.2010412149464313},{"qI":-12.788903335582106,"qJ":-12.788903335582106,"a":0,"b":1.2010412149464313}],"distributedLoadsX":[{"qI":-0.007879715022483776,"qJ":-0.007879715022483776,"a":0,"b":1.2010412149464313},{"qI":-0.5328709723159192,"qJ":-0.5328709723159192,"a":0,"b":1.2010412149464313}],"pointLoadsZ":[]} as unknown as ElementForces3D;

describe('a diagram extremum within round-off of a member end', () => {
  it('is the end station, not an interior peak that cannot be transferred', () => {
    const stations = criticalDiagramStations3D(arm);
    expect(stations.map((s) => s.t)).toEqual([0, 1]);
    expect(() => computeDiagram3D(arm, 'momentY')).not.toThrow();
  });
});
