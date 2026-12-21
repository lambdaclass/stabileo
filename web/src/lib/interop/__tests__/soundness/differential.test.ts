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
      const flat = { ...built.oracle, loads: built.oracle.loads.filter((l) => l.kind !== 'area') };
      const flatOracle = flat.loads.length === built.oracle.loads.length ? oracle : solveReactions(flat);
      const ways = {
        revit: [readRevit(asRevit(built)).model, oracle],
        tekla: [readTekla(asTekla(built)).model, oracle],
        staad: [readStaad(writeStaad(built.oracle).text).model, oracle],
        saf: [readSaf(writeSaf(flat).sheets, 'portal.xlsx').model, flatOracle],
        ifc: [readIfcAnalysis(writeIfcAnalysis(flat).text, 'portal.ifc').model, flatOracle],
      } as const;
      for (const [way, [model, expected]] of Object.entries(ways)) {
        expect(checkExchange(model), way).toEqual([]);
        const diff = sameReactions(solveReactions(model), expected);
        if (diff) throw new Error(`${way}: ${diff}`);
      }
    }), { numRuns: 200, seed: 20261221 });
  }, 600_000);
});
