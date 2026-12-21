import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readRevit } from '../../revit/read';
import { readTekla } from '../../tekla/read';
import { readStaad } from '../../staad/read';
import { writeStaad } from '../../staad/write';
import { readSaf } from '../../saf/read';
import { writeSaf } from '../../saf/write';
import { readIfcAnalysis } from '../../ifc/read';
import { writeIfcAnalysis } from '../../ifc/write';
import { checkExchange } from '../../exchange-check';
import { asRevit, asTekla, buildPortal, portalSpec, sameReactions, solveReactions } from './arbitraries';

/**
 * One random frame, five ways in: the oracle exchange model, the Revit add-in's snapshot (members
 * drawn either way, any section rotation, pinned ends), the Tekla bridge's with its analysis
 * model, and STAAD, SAF and IFC written out and read back. Every way must give the oracle's
 * reactions in every combination.
 */
describe('every way into Stabileo gives the same structure', () => {
  it('Revit, Tekla, STAAD, SAF and IFC solve to the oracle reactions', () => {
    fc.assert(fc.property(portalSpec, (spec) => {
      const built = buildPortal(spec);
      expect(checkExchange(built.oracle)).toEqual([]);
      const oracle = solveReactions(built.oracle);
      const ways = {
        revit: readRevit(asRevit(built)).model,
        tekla: readTekla(asTekla(built)).model,
        staad: readStaad(writeStaad(built.oracle).text).model,
        saf: readSaf(writeSaf(built.oracle).sheets, 'portal.xlsx').model,
        ifc: readIfcAnalysis(writeIfcAnalysis(built.oracle).text, 'portal.ifc').model,
      };
      for (const [way, model] of Object.entries(ways)) {
        expect(checkExchange(model), way).toEqual([]);
        const diff = sameReactions(solveReactions(model), oracle);
        if (diff) throw new Error(`${way}: ${diff}`);
      }
    }), { numRuns: 200, seed: 20261221 });
  }, 600_000);
});
