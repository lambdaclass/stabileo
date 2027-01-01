import { readQuery, writeQuery, type Schema } from './query';

const WRITE = 250;
const DEPTH = 40;

type Options<S> = {
  /** Puts in order what a link can bring out of order. */
  settle?: (state: S) => S;
  /** Keys whose default depends on the reader: a link always says them. */
  always?: readonly (keyof S & string)[];
};

/** The state of a tool, kept in the address so that reloading, sharing and undoing give it back. */
export class UrlState<S extends object> {
  now: S = $state.raw(undefined as unknown as S);
  #past = $state.raw<S[]>([]);
  #written: S;
  #held = false;
  #timer: ReturnType<typeof setTimeout> | null = null;
  readonly #schema: Schema<S>;
  readonly #defaults: S;
  readonly #options: Options<S>;

  constructor(schema: Schema<S>, defaults: S, options: Options<S> = {}) {
    this.#schema = schema; this.#defaults = defaults; this.#options = options;
    this.now = this.#written = this.#settle(typeof location === 'undefined' ? defaults : readQuery(schema, defaults, location.search));
  }

  get canUndo() { return this.#past.length > 0 || this.now !== this.#written; }
  get link() { return typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}${this.#search(true)}`; }

  set(patch: Partial<S>) {
    this.now = this.#settle({ ...this.now, ...patch });
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = this.#held ? null : setTimeout(() => this.commit(), WRITE);
  }

  /** Everything until the next `commit` is one step, however long it takes: a drag. */
  hold() { this.commit(); this.#held = true; }

  /** Ends a step, which is what `undo` takes back. */
  commit() {
    this.#held = false;
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    if (this.now === this.#written) return;
    if (this.#search() !== this.#search(false, this.#written)) this.#past = [...this.#past.slice(1 - DEPTH), this.#written];
    this.#written = this.now;
    this.#write();
  }

  undo() {
    this.commit();
    const last = this.#past.at(-1);
    if (!last) return;
    this.#past = this.#past.slice(0, -1);
    this.now = this.#written = last;
    this.#write();
  }

  reset() { this.commit(); this.set(this.#defaults); this.commit(); }

  #settle(state: S) { return this.#options.settle?.(state) ?? state; }
  #search(always = false, state = this.now) {
    const search = writeQuery(this.#schema, this.#defaults, state, location.search);
    const plain = writeQuery(this.#schema, this.#defaults, this.#defaults, location.search);
    return always || search !== plain ? writeQuery(this.#schema, this.#defaults, state, location.search, this.#options.always) : search;
  }
  #write() { history.replaceState(history.state, '', `${location.pathname}${this.#search()}${location.hash}`); }
}
