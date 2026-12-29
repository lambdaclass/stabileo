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
import { readSap2000 } from '../../csi/read';
import { writeS2k } from '../../csi/write';
import { readEtabs } from '../../etabs/read';
import { writeE2k } from '../../etabs/write';
import { checkExchange } from '../../exchange-check';
import { asRevit, asTekla, buildPortal, portalSpec, sameReactions, solveReactions } from './arbitraries';

/**
 * One random frame, seven ways in: the oracle exchange model, the Revit add-in's snapshot (members
 * drawn either way, any section rotation, pinned ends), the Tekla bridge's with its analysis
 * model, and STAAD, SAF, IFC, SAP2000 and ETABS written out and read back. Every way must give the oracle's
 * reactions in every combination.
 */
describe('every way into Stabileo gives the same structure', () => {
  it('Revit, Tekla, STAAD, SAF, IFC, SAP2000 and ETABS solve to the oracle reactions', () => {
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
        sap2000: [readSap2000(writeS2k(built.oracle).text, 'portal.s2k').model, oracle],
        etabs: [readEtabs(writeE2k(built.oracle).text, 'portal.e2k').model, oracle],
      } as const;
      for (const [way, [model, expected]] of Object.entries(ways)) {
        expect(checkExchange(model), way).toEqual([]);
        const diff = sameReactions(solveReactions(model), expected);
        if (diff) throw new Error(`${way}: ${diff}`);
      }
    }), { numRuns: Number(process.env.DIFF_RUNS ?? 200), seed: Number(process.env.DIFF_SEED ?? 20261221) });
  }, 600_000);
});
