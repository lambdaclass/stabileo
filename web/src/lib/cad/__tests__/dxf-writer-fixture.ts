/**
 * A small DXF writer for tests, written apart from the app's reader: layers with their visibility,
 * blocks with base points, attributes and external-reference flags, inserts with every placement
 * parameter, and the OBJECTS section's clip filters.
 */
export type Shape =
  | { t: 'line'; layer: string; a: [number, number]; b: [number, number] }
  | { t: 'arc'; layer: string; c: [number, number]; r: number; a0: number; a1: number }
  | { t: 'circle'; layer: string; c: [number, number]; r: number }
  | { t: 'poly'; layer: string; pts: Array<[number, number]>; closed: boolean; bulges?: number[] }
  | { t: 'text'; layer: string; at: [number, number]; text: string }
  | {
      t: 'insert'; layer: string; block: string; at: [number, number]; sx?: number; sy?: number; rot?: number;
      cols?: number; rows?: number; dc?: number; dr?: number; attribs?: Array<[string, string]>;
    };

export interface BlockDef { name: string; base?: [number, number]; shapes: Shape[]; xref?: string }
export interface LayerDef { name: string; frozen?: boolean; off?: boolean }

const n = (v: number) => String(v);

export function shapeDxf(s: Shape): string[] {
  switch (s.t) {
    case 'line': return ['0', 'LINE', '8', s.layer, '10', n(s.a[0]), '20', n(s.a[1]), '30', '0', '11', n(s.b[0]), '21', n(s.b[1]), '31', '0'];
    case 'arc': return ['0', 'ARC', '8', s.layer, '10', n(s.c[0]), '20', n(s.c[1]), '30', '0', '40', n(s.r), '50', n(s.a0), '51', n(s.a1)];
    case 'circle': return ['0', 'CIRCLE', '8', s.layer, '10', n(s.c[0]), '20', n(s.c[1]), '30', '0', '40', n(s.r)];
    case 'poly': {
      const out = ['0', 'LWPOLYLINE', '8', s.layer, '90', n(s.pts.length), '70', s.closed ? '1' : '0'];
      s.pts.forEach(([x, y], i) => { out.push('10', n(x), '20', n(y)); if (s.bulges?.[i]) out.push('42', n(s.bulges[i]!)); });
      return out;
    }
    case 'text': return ['0', 'TEXT', '8', s.layer, '10', n(s.at[0]), '20', n(s.at[1]), '30', '0', '40', '0.2', '1', s.text];
    case 'insert': {
      const out = ['0', 'INSERT', '8', s.layer];
      if (s.attribs?.length) out.push('66', '1');
      out.push('2', s.block, '10', n(s.at[0]), '20', n(s.at[1]), '30', '0');
      if (s.sx !== undefined) out.push('41', n(s.sx));
      if (s.sy !== undefined) out.push('42', n(s.sy));
      if (s.rot !== undefined) out.push('50', n(s.rot));
      if (s.cols !== undefined) out.push('70', n(s.cols));
      if (s.rows !== undefined) out.push('71', n(s.rows));
      if (s.dc !== undefined) out.push('44', n(s.dc));
      if (s.dr !== undefined) out.push('45', n(s.dr));
      for (const [tag, value] of s.attribs ?? []) out.push('0', 'ATTRIB', '8', s.layer, '10', n(s.at[0]), '20', n(s.at[1]), '30', '0', '40', '0.2', '1', value, '2', tag, '70', '0');
      if (s.attribs?.length) out.push('0', 'SEQEND', '8', s.layer);
      return out;
    }
  }
}

export function writeDxf(o: { insunits?: number; layers?: LayerDef[]; blocks?: BlockDef[]; entities: Shape[]; clipFilters?: number }): string {
  const rows: string[] = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015'];
  if (o.insunits !== undefined) rows.push('9', '$INSUNITS', '70', n(o.insunits));
  rows.push('0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', n(o.layers?.length ?? 0));
  for (const l of o.layers ?? []) rows.push('0', 'LAYER', '2', l.name, '70', l.frozen ? '1' : '0', '62', l.off ? '-7' : '7', '6', 'CONTINUOUS');
  rows.push('0', 'ENDTAB', '0', 'ENDSEC');
  if (o.blocks?.length) {
    rows.push('0', 'SECTION', '2', 'BLOCKS');
    for (const b of o.blocks) {
      rows.push('0', 'BLOCK', '8', '0', '2', b.name, '70', b.xref !== undefined ? '4' : '0', '10', n(b.base?.[0] ?? 0), '20', n(b.base?.[1] ?? 0), '30', '0', '3', b.name);
      if (b.xref !== undefined) rows.push('1', b.xref);
      for (const s of b.shapes) rows.push(...shapeDxf(s));
      rows.push('0', 'ENDBLK');
    }
    rows.push('0', 'ENDSEC');
  }
  rows.push('0', 'SECTION', '2', 'ENTITIES');
  for (const s of o.entities) rows.push(...shapeDxf(s));
  rows.push('0', 'ENDSEC');
  if (o.clipFilters) {
    rows.push('0', 'SECTION', '2', 'OBJECTS');
    for (let i = 0; i < o.clipFilters; i++) rows.push('0', 'SPATIAL_FILTER', '5', `F${i}`, '100', 'AcDbFilter');
    rows.push('0', 'ENDSEC');
  }
  rows.push('0', 'EOF');
  return rows.join('\n');
}
