import { columnHoops103, hoopRule } from '../../codes/inpres103/column';
import type { ColumnContext, ColumnDemand } from '../column-row';
import type { Fmt } from '../format';
import { tightenRing } from '../round/aci-seismic';
import type { RoundSeismic } from '../round/spec';
import type { ColumnAdopted } from '../types';
import { columnInpres103, hoopsHold, short103, strength103 } from './column';

interface Input { d: ColumnDemand; c: ColumnContext; fmt: Fmt }

export const roundSeismic103 = ({ d, c, fmt }: Input, a: ColumnAdopted): RoundSeismic => ({ ...columnInpres103(d, c, a, fmt), title: 'rcSheets.g.seismic103' });

/** The widest spacing the ring's hoops or spiral hold at under capacity design. */
export function confineRing103({ d, c, fmt }: Input, start: ColumnAdopted): ColumnAdopted {
  const s = c.seismic!.inpres!, cap = c.capacity;
  if (!cap) return start;
  const rule = hoopRule(s, { plastic: cap.hinge.top || cap.hinge.bottom, critical: true, whole: cap.whole.top || cap.whole.bottom }), so = columnHoops103(rule, d.b, start.corner, true).value;
  const known = new Map<number, ReturnType<typeof strength103>>();
  return tightenRing(c, start, so, (a) => {
    if (!known.has(a.tieDia)) known.set(a.tieDia, strength103(d, c, a));
    return hoopsHold(columnInpres103(d, c, a, fmt, known.get(a.tieDia)));
  });
}

export const roundEnough103 = ({ d, c, fmt }: Input, a: ColumnAdopted): boolean => !short103(d, c, a, fmt);
