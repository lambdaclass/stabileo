/**
 * Peru's E.090:2006 (LRFD), computed by the member checker's own `e090-2006` branch. Its working
 * comes under CIRSOC 301's keys: the lines whose expression E.090 writes otherwise take their own
 * text, and the note that opens each row says whose numbering the others carry.
 */
import type { CheckRow } from '../../design-contract';
import { msg, type EngineMessage } from '../../codes/message';

export const E090_CODE = 'e-090';
export const E090_EDITION = '2006';

const OWN: Readonly<Record<string, string>> = {
  'c301.g.cv1': 'steelSheet.e090.shearYielding', 'c301.g.cvInelastic': 'steelSheet.e090.shearInelastic', 'c301.g.cvElastic': 'steelSheet.e090.shearElastic',
  'c301.f.flangeClass': 'steelSheet.e090.flangeClass', 'c301.f.webClass': 'steelSheet.e090.webClass',
  'c301.f.f5': 'steelSheet.e090.girder', 'c301.f.f5Fcr': 'steelSheet.e090.girderFcr',
};
const ownLine = (m: EngineMessage): EngineMessage => (OWN[m.key] ? { ...m, key: OWN[m.key]! } : m);

const INTERACTION: Readonly<Record<string, string>> = { 'H1-1a': '8.1-1a', 'H1-1b': '8.1-1b' };

/** The rows of a member checked under E.090, with its clauses; the engine names each but the flanges' shear and the interaction. */
export function e090Rows(rows: readonly CheckRow[]): CheckRow[] {
  return rows.map((r) => {
    const clause = r.clause === 'G.6' ? '8.2' : INTERACTION[r.clause ?? ''] ?? r.clause ?? '';
    return { ...r, code: E090_CODE, edition: E090_EDITION, clause, derivationMessages: [msg('steelSheet.e090.basis', { clause }), ...(r.derivationMessages ?? []).map(ownLine)] };
  });
}
