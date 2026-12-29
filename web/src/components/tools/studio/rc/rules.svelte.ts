import { memberRulesFor, type MemberRules } from '../../../../lib/rc-sheets/codes/members';
import { holdPrerender } from '../../../../lib/prerender-hold';
import type { RcCode } from './codes';

/** The rules of the code in use, loaded when it is chosen. The last ones stay until the new ones arrive. */
export class CodeRules {
  loaded = $state.raw<{ code: RcCode; rules: MemberRules } | null>(null);
  #asked: RcCode | null = null;

  ask(code: RcCode) {
    if (this.#asked === code) return;
    this.#asked = code;
    void holdPrerender(memberRulesFor(code).then((rules) => { if (this.#asked === code) this.loaded = { code, rules }; }))
      .catch((error) => { if (this.#asked === code) this.#asked = null; console.error('The rules of the code did not load', error); });
  }
  of(code: RcCode): MemberRules | null { return this.loaded?.code === code ? this.loaded.rules : null; }
}
