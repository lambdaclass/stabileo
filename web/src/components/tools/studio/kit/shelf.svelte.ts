import { holdPrerender } from '../../../../lib/prerender-hold';
import { loadSections, type CodeId, type Form, type Section } from './catalog';

const RETRIES = 5, RETRY_AFTER = 3000;

/** The sections of one code and form, lightest first; the last ones loaded stay until others arrive. */
export class Shelf {
  #now = $state.raw<{ key: string; sections: Section[] } | null>(null);
  #asked = '';
  #failures = 0;

  ask(code: CodeId, form: Form) {
    const key = `${code} ${form}`;
    if (key === this.#asked) return;
    this.#asked = key;
    void holdPrerender(loadSections(code, form)
      .then(all => { if (key !== this.#asked) return; this.#failures = 0; this.#now = { key, sections: [...all].sort((a, b) => a.mass - b.mass) }; })
      .catch(error => {
        console.error('The sections did not load', error);
        if (key !== this.#asked) return;
        this.#asked = '';
        if (this.#failures++ < RETRIES) setTimeout(() => { if (this.#asked === '') this.ask(code, form); }, RETRY_AFTER);
      }));
  }

  of(code: CodeId, form: Form): Section[] | null { return this.#now?.key === `${code} ${form}` ? this.#now.sections : null; }
}
