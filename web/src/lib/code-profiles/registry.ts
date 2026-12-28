import { indexProfiles, ProfileError, resolveProfile } from './load';
import type { CodeProfile, LoadsProfile, RcProfile } from './types';
import cirsoc101 from './profiles/loads/cirsoc-101-2025.json';
import en1990 from './profiles/loads/en-1990-1991.json';
import en1990uk from './profiles/loads/en-1990-1991-uk.json';
import asce7 from './profiles/loads/asce7-22.json';
import ts498 from './profiles/loads/ts498-1997.json';
import nec15 from './profiles/loads/nec-15.json';
import nbr6120 from './profiles/loads/nbr-6120.json';
import ntc2023 from './profiles/loads/ntc-2023.json';
import is8752 from './profiles/loads/is-875-2.json';
import nsr10 from './profiles/loads/nsr-10.json';
import e020 from './profiles/loads/e-020.json';
import bnbc2020 from './profiles/loads/bnbc-2020.json';
import bcp2021 from './profiles/loads/bcp-2021.json';
import nch1537 from './profiles/loads/nch-1537.json';
import nb1225002 from './profiles/loads/nb-1225002.json';
import tcvn2737 from './profiles/loads/tcvn-2737.json';
import sni1727 from './profiles/loads/sni-1727.json';
import en1992 from './profiles/rc/en-1992-1-1.json';
import en1992uk from './profiles/rc/bs-en-1992-1-1.json';
import ceAnejo19 from './profiles/rc/ce-anejo-19.json';
import ntc2018 from './profiles/rc/ntc-2018.json';

export const SHIPPED_PROFILES: readonly unknown[] = [
  cirsoc101,
  en1990,
  en1990uk,
  asce7,
  ts498,
  nec15,
  nbr6120,
  ntc2023,
  is8752,
  nsr10,
  e020,
  bnbc2020,
  bcp2021,
  nch1537,
  nb1225002,
  tcvn2737,
  sni1727,
  en1992,
  en1992uk,
  ceAnejo19,
  ntc2018,
];

let documents: ReturnType<typeof indexProfiles>;
const resolved = new Map<string, CodeProfile>();

export function profile(id: string): CodeProfile {
  let p = resolved.get(id);
  if (!p) {
    documents ??= indexProfiles(SHIPPED_PROFILES);
    p = resolveProfile(id, documents);
    resolved.set(id, p);
  }
  return p;
}

function ofRole<P extends CodeProfile>(id: string, role: P['meta']['role']): P {
  const p = profile(id);
  if (p.meta.role !== role) throw new ProfileError(id, [{ path: 'meta.role', message: `is ${p.meta.role}, not ${role}` }]);
  return p as P;
}

export const loadsProfile = (id: string): LoadsProfile => ofRole<LoadsProfile>(id, 'loads');
export const rcProfile = (id: string): RcProfile => ofRole<RcProfile>(id, 'rc');
