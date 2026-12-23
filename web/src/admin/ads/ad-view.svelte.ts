import type { AdView } from './ad-accounts';

let view = $state<AdView>('all');

export const AD_LIST_ID = 'ad-accounts-list-head';

export const adView = {
  get value() { return view; },
  set(next: AdView) { view = next; },
  show(next: AdView) {
    view = next;
    globalThis.document?.getElementById(AD_LIST_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
};
