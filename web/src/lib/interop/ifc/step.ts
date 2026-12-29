/**
 * A STEP physical file (ISO 10303-21) read into its entities, enough for IFC's structural analysis
 * view: references, strings (with \X2\ escapes), enumerations, numbers, lists, `$`, `*`, and typed
 * values such as IFCBOOLEAN(.T.).
 */

export type StepValue = string | number | boolean | null | StepRef | StepEnum | StepTyped | StepValue[];
export interface StepRef { ref: number }
export interface StepEnum { enum: string }
export interface StepTyped { type: string; value: StepValue }
export interface StepEntity { id: number; type: string; args: StepValue[] }

export const isRef = (v: StepValue): v is StepRef => typeof v === 'object' && v !== null && !Array.isArray(v) && 'ref' in v;
export const isEnum = (v: StepValue): v is StepEnum => typeof v === 'object' && v !== null && !Array.isArray(v) && 'enum' in v;
export const isTyped = (v: StepValue): v is StepTyped => typeof v === 'object' && v !== null && !Array.isArray(v) && 'type' in v;

function decodeString(s: string): string {
  return s.replace(/''/g, "'").replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_m, hex: string) => {
    let out = '';
    for (let k = 0; k + 4 <= hex.length; k += 4) out += String.fromCharCode(parseInt(hex.slice(k, k + 4), 16));
    return out;
  }).replace(/\\\\/g, '\\');
}

class Cursor {
  k = 0;
  constructor(readonly s: string) {}
  ws() { while (this.k < this.s.length && /\s/.test(this.s[this.k]!)) this.k++; }
  value(): StepValue {
    this.ws();
    const c = this.s[this.k];
    if (c === '$' || c === '*') { this.k++; return null; }
    if (c === '#') {
      const m = /^#(\d+)/.exec(this.s.slice(this.k));
      this.k += m![0].length;
      return { ref: Number(m![1]) };
    }
    if (c === "'") {
      let e = this.k + 1;
      while (e < this.s.length) {
        if (this.s[e] === "'" && this.s[e + 1] === "'") { e += 2; continue; }
        if (this.s[e] === "'") break;
        e++;
      }
      const raw = this.s.slice(this.k + 1, e);
      this.k = e + 1;
      return decodeString(raw);
    }
    if (c === '.') {
      const e = this.s.indexOf('.', this.k + 1);
      const word = this.s.slice(this.k + 1, e);
      this.k = e + 1;
      if (word === 'T') return true;
      if (word === 'F') return false;
      return { enum: word };
    }
    if (c === '(') return this.list();
    const m = /^[A-Z_][A-Z0-9_]*/i.exec(this.s.slice(this.k));
    if (m) {
      this.k += m[0].length;
      this.ws();
      const inner = this.list();
      return { type: m[0].toUpperCase(), value: inner.length === 1 ? inner[0]! : inner };
    }
    const n = /^[-+]?(\d+\.?\d*|\.\d+)(E[-+]?\d+)?/i.exec(this.s.slice(this.k));
    if (n) { this.k += n[0].length; return Number(n[0]); }
    throw new Error(`STEP: unexpected '${c}' at ${this.k}`);
  }
  list(): StepValue[] {
    this.ws();
    if (this.s[this.k] !== '(') throw new Error(`STEP: expected '(' at ${this.k}`);
    this.k++;
    const out: StepValue[] = [];
    this.ws();
    if (this.s[this.k] === ')') { this.k++; return out; }
    for (;;) {
      out.push(this.value());
      this.ws();
      const c = this.s[this.k++];
      if (c === ')') return out;
      if (c !== ',') throw new Error(`STEP: expected ',' or ')' at ${this.k - 1}`);
    }
  }
}

/** The DATA section's entities by id. Comments are dropped; an entity may span lines. */
export function parseStep(text: string): Map<number, StepEntity> {
  const data = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const start = data.indexOf('DATA;');
  const end = data.lastIndexOf('ENDSEC;');
  const body = data.slice(start >= 0 ? start + 5 : 0, end > start ? end : undefined);
  const out = new Map<number, StepEntity>();
  const re = /#(\d+)\s*=\s*([A-Z_][A-Z0-9_]*)\s*\(/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const c = new Cursor(body);
    c.k = m.index + m[0].length - 1;
    const args = c.list();
    out.set(Number(m[1]), { id: Number(m[1]), type: m[2]!.toUpperCase(), args });
    re.lastIndex = c.k;
  }
  return out;
}
