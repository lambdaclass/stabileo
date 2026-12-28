import { holdPrerender } from '../../../../lib/prerender-hold';
import { loadSections, type CodeId, type Form, type Section } from './catalog';

/** The sections of one code and form, lightest first; the last ones loaded stay until others arrive. */
export class Shelf {
  #now = $state.raw<{ key: string; sections: Section[] } | null>(null);
  #asked = '';

  ask(code: CodeId, form: Form) {
    const key = `${code} ${form}`;
    if (key === this.#asked) return;
    this.#asked = key;
    void holdPrerender(loadSections(code, form)
      .then(all => { if (key === this.#asked) this.#now = { key, sections: [...all].sort((a, b) => a.mass - b.mass) }; })
      .catch(error => { if (key === this.#asked) this.#asked = ''; console.error('The sections did not load', error); }));
  }

  of(code: CodeId, form: Form): Section[] | null { return this.#now?.key === `${code} ${form}` ? this.#now.sections : null; }
}
