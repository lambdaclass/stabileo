/** The selection as the AI reads it: the types and the prompt's text (`selection-context.ts` fills them). */
export const MAX_SELECTED = 12;

export interface SelectedMember {
  id: number;
  section: string;
  length: number;
  nodes: [number, number];
  type: string;
  behaviour?: string;
  /** Envelope of the solved results, kN and kN·m. */
  forces?: { nMax: number; nMin: number; my: number; mz: number; v: number };
  /** The governing CIRSOC 301 check and its ratio, screened. */
  steel?: { ratio: number; governs: string };
}

export interface SelectionContext { members: SelectedMember[]; nodes: number[]; more: number }

/** The selection as the prompt reads it. */
export function selectionSection(s: SelectionContext): string {
  const lines = s.members.map((m) => {
    const parts = [`member ${m.id}: ${m.section}, ${m.type}${m.behaviour ? ` (${m.behaviour})` : ''}, L = ${m.length} m, nodes ${m.nodes[0]}–${m.nodes[1]}`];
    if (m.forces) parts.push(`envelope N ${m.forces.nMin} to ${m.forces.nMax} kN, My ${m.forces.my} kN·m, Mz ${m.forces.mz} kN·m, V ${m.forces.v} kN`);
    if (m.steel) parts.push(`CIRSOC 301: ratio ${m.steel.ratio}, governed by ${m.steel.governs}`);
    return `- ${parts.join('; ')}`;
  });
  return `

The person has SELECTED on the canvas (when they say "this", "these", "here", "acá", "esta viga", they mean these):
${lines.join('\n')}${s.more ? `\n- and ${s.more} more members` : ''}${s.nodes.length ? `\n- nodes ${s.nodes.join(', ')}` : ''}
To change them, use edit_model on these ids. To explain them, answer from these numbers: say which check governs, why, and what would fix it.`;
}
