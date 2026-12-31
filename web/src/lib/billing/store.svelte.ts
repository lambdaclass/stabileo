import {
  billingApi,
  type BillingAccount,
  type BillingClient,
  type BillingConfig,
  type BillingOrder,
  type BillingProduct,
  type BillingTransaction,
  type CreditEntry,
} from '../api/billing';
import { billing as billingBuilt } from '../features';
import { authStore } from '../store/auth.svelte';
import { openPaddleCheckout } from './paddle';
import { browserSyncEnv, whileVisible, type SyncEnv } from './sync';
import './i18n';

export type BillingTab = 'plans' | 'account' | 'spend' | 'history';

/** What the dialog says after the server answered a change to the renewal; never before it. */
export type BillingNotice =
  | { kind: 'canceled' | 'reactivated'; date: string | null; plan: string | null }
  | { kind: 'pending' };

const NOTICE_MS = 8000;
const INTENT_KEY = 'stabileo-billing-intent';
const INTENT_MS = 30 * 60_000;
const TABS: BillingTab[] = ['plans', 'account', 'spend', 'history'];

export type CheckoutFlow =
  | { step: 'idle' }
  | { step: 'confirm'; product: BillingProduct; change: boolean }
  | { step: 'opening'; product: BillingProduct }
  | { step: 'simulated'; product: BillingProduct; order: BillingOrder }
  | { step: 'waiting'; product: BillingProduct; order: BillingOrder }
  | { step: 'done'; product: BillingProduct; order: BillingOrder }
  | { step: 'declined'; product: BillingProduct; order: BillingOrder }
  | { step: 'closed'; product: BillingProduct; order: BillingOrder }
  | { step: 'pending'; product: BillingProduct; order: BillingOrder }
  | { step: 'error'; product: BillingProduct; error: unknown };

const POLL_MS = 3000;
const POLL_LIMIT = 100;

class BillingStore {
  open = $state(false);
  tab = $state<BillingTab>('plans');
  config = $state<BillingConfig | null>(null);
  products = $state<BillingProduct[]>([]);
  account = $state<BillingAccount | null>(null);
  credits = $state<CreditEntry[]>([]);
  transactions = $state<BillingTransaction[]>([]);
  loading = $state(false);
  error = $state<unknown>(null);
  busy = $state(false);
  flow = $state<CheckoutFlow>({ step: 'idle' });
  notice = $state<BillingNotice | null>(null);
  blockedLink = $state<string | null>(null);
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private polls = 0;
  private accountTicket = 0;
  private accountOwner: string | null = null;
  private syncing: Promise<void> | null = null;
  private watchers = 0;
  private stopWatching: (() => void) | null = null;

  get available(): boolean {
    return billingBuilt() && this.config?.enabled === true;
  }

  get sandbox(): boolean {
    return this.config?.sandbox !== false;
  }

  get tabs(): BillingTab[] {
    return this.sandbox ? ['plans', 'account', 'spend', 'history'] : ['plans', 'account', 'history'];
  }

  get plans(): BillingProduct[] {
    return this.products.filter((p) => p.kind === 'plan');
  }

  get packs(): BillingProduct[] {
    return this.products.filter((p) => p.kind === 'credit_pack' && p.price);
  }

  show(tab: BillingTab = 'plans'): void {
    if (!authStore.isAuthenticated) this.rememberIntent(tab);
    this.tab = tab;
    this.open = true;
    void this.load();
  }

  /** Someone signed out asked to see plans: kept for half an hour in this tab, so signing in (even through a redirect) brings them back. It never starts a payment. */
  rememberIntent(tab: BillingTab, storage: Storage | undefined = globalThis.sessionStorage): void {
    try {
      storage?.setItem(INTENT_KEY, JSON.stringify({ tab, at: Date.now() }));
    } catch {
      return;
    }
  }

  takeIntent(storage: Storage | undefined = globalThis.sessionStorage): BillingTab | null {
    try {
      const raw = storage?.getItem(INTENT_KEY);
      storage?.removeItem(INTENT_KEY);
      const intent = raw ? (JSON.parse(raw) as { tab?: string; at?: number }) : null;
      if (!intent || typeof intent.at !== 'number' || Date.now() - intent.at > INTENT_MS) return null;
      return TABS.includes(intent.tab as BillingTab) ? (intent.tab as BillingTab) : null;
    } catch {
      return null;
    }
  }

  close(): void {
    this.open = false;
    this.blockedLink = null;
    if (this.flow.step !== 'waiting') this.flow = { step: 'idle' };
  }

  async loadConfig(): Promise<void> {
    if (!billingBuilt()) return;
    try {
      this.config = await billingApi.config();
    } catch {
      this.config = null;
    }
  }

  async load(): Promise<void> {
    this.loading = true;
    try {
      if (!this.config) await this.loadConfig();
      if (!this.available) return;
      const ticket = ++this.accountTicket;
      const owner = this.owner();
      const [catalog, account] = await Promise.all([
        billingApi.catalog(),
        authStore.isAuthenticated ? billingApi.account() : Promise.resolve(null),
      ]);
      this.products = catalog.products;
      this.applyAccount(ticket, owner, account);
      this.error = null;
      if (account && this.tab === 'history') await this.loadHistory();
    } catch (e) {
      this.error = e;
    } finally {
      this.loading = false;
    }
  }

  /** The offer alone, for a screen outside the dialog that names the plan; signed in or not. */
  async loadCatalog(): Promise<void> {
    if (!this.config) await this.loadConfig();
    if (!this.available || this.products.length) return;
    this.products = (await billingApi.catalog()).products;
  }

  async loadHistory(): Promise<void> {
    const [credits, transactions] = await Promise.all([billingApi.credits(), billingApi.transactions()]);
    this.credits = credits.data;
    this.transactions = transactions.data;
  }

  async refreshAccount(): Promise<void> {
    if (!authStore.isAuthenticated || !this.available) return;
    const ticket = ++this.accountTicket;
    const owner = this.owner();
    this.applyAccount(ticket, owner, await billingApi.account());
  }

  /** A background refresh: one request at a time, failures left for the next one. */
  sync(): Promise<void> {
    this.syncing ??= this.refreshAccount()
      .catch(() => undefined)
      .finally(() => {
        this.syncing = null;
      });
    return this.syncing;
  }

  /** Keeps the account in step with the server while some view shows it; the returned function stops watching. */
  watch(env: SyncEnv = browserSyncEnv()): () => void {
    if (this.watchers++ === 0) this.stopWatching = whileVisible(() => void this.sync(), env);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--this.watchers === 0) {
        this.stopWatching?.();
        this.stopWatching = null;
      }
    };
  }

  /** The signed-in account changed: what was shown for the previous one goes. */
  forOwner(id: string | null): void {
    if (this.account && this.accountOwner !== id) this.account = null;
  }

  private owner(): string | null {
    return authStore.account?.id ?? null;
  }

  private applyAccount(ticket: number, owner: string | null, account: BillingAccount | null): void {
    if (ticket !== this.accountTicket || this.owner() !== owner) return;
    this.account = account;
    this.accountOwner = owner;
  }

  choose(product: BillingProduct): void {
    const change = product.kind === 'plan' && !!this.account?.subscription && this.account.plan !== product.key;
    this.flow = { step: 'confirm', product, change };
  }

  back(): void {
    this.stopPolling();
    this.flow = { step: 'idle' };
  }

  async confirm(): Promise<void> {
    if (this.flow.step !== 'confirm' || !this.flow.product.price) return;
    const { product, change } = this.flow;
    this.flow = { step: 'opening', product };
    try {
      if (change) {
        await billingApi.change(product.price!.id);
        await this.refreshAccount();
        this.flow = { step: 'done', product, order: { id: '', kind: 'subscription', status: 'completed', external_id: null, checkout_url: null, price_id: product.price!.id, inserted_at: '' } };
        return;
      }
      const { order, client } = await billingApi.checkout(product.price!.id);
      if (client.provider === 'simulated') {
        this.flow = { step: 'simulated', product, order };
      } else {
        this.flow = { step: 'waiting', product, order };
        this.startPolling(order);
        await this.openProvider(client, order.external_id!, () => void this.check());
      }
    } catch (error) {
      this.flow = { step: 'error', product, error };
    }
  }

  async simulatePay(card: string, country: string): Promise<void> {
    if (this.flow.step !== 'simulated' && this.flow.step !== 'declined') return;
    const { product, order } = this.flow;
    this.busy = true;
    try {
      const paid = await billingApi.simulatePay(order.id, card, country);
      if (paid.status === 'completed') {
        this.flow = { step: 'done', product, order: paid };
        await this.refreshAccount();
      } else {
        this.flow = { step: 'declined', product, order: paid };
      }
    } catch (error) {
      this.flow = { step: 'error', product, error };
    } finally {
      this.busy = false;
    }
  }

  /** Asks the backend, which asks the provider. Nothing the browser saw is trusted. */
  async check(): Promise<void> {
    if (this.flow.step !== 'waiting' && this.flow.step !== 'pending') return;
    const { product, order } = this.flow;
    try {
      const fresh = await billingApi.refresh(order.id);
      if (fresh.status === 'completed') {
        this.stopPolling();
        this.flow = { step: 'done', product, order: fresh };
        await this.refreshAccount();
      } else if (fresh.status === 'canceled' || fresh.status === 'expired') {
        this.stopPolling();
        this.flow = { step: 'closed', product, order: fresh };
      }
    } catch {
      return;
    }
  }

  private startPolling(order: BillingOrder): void {
    this.stopPolling();
    this.polls = 0;
    const tick = () => {
      this.timer = setTimeout(async () => {
        this.polls += 1;
        await this.check();
        if (this.flow.step === 'waiting' && this.flow.order.id === order.id) {
          if (this.polls < POLL_LIMIT) tick();
          else this.flow = { step: 'pending', product: this.flow.product, order: this.flow.order };
        }
      }, POLL_MS);
    };
    tick();
  }

  stopPolling(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private async openProvider(client: BillingClient, transactionId: string, onCompleted: () => void): Promise<void> {
    if (client.provider === 'paddle' && client.client_token) {
      await openPaddleCheckout({ token: client.client_token, environment: client.environment, transactionId, onCompleted });
    }
  }

  async act(run: () => Promise<unknown>): Promise<void> {
    this.busy = true;
    try {
      await run();
      await this.refreshAccount();
      this.error = null;
    } catch (e) {
      this.error = e;
    } finally {
      this.busy = false;
    }
  }

  cancel = () => this.renewal(false);
  reactivate = () => this.renewal(true);

  /** Turns renewal off or back on. The notice comes only from the server's answer: an error shows the error, an answer that does not show the change yet says it is pending. */
  async renewal(on: boolean): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    this.dismissNotice();
    let sub;
    try {
      sub = on ? await billingApi.reactivate() : await billingApi.cancel();
      this.error = null;
    } catch (e) {
      this.error = e;
      this.busy = false;
      return false;
    }
    await this.refreshAccount().catch(() => undefined);
    this.busy = false;
    const done = sub.cancel_at_period_end === !on;
    this.showNotice(done ? { kind: on ? 'reactivated' : 'canceled', date: sub.current_period_end, plan: this.planName(sub.plan) } : { kind: 'pending' });
    return done;
  }

  private planName(key: string | null): string | null {
    return (key && this.products.find((p) => p.key === key)?.name) || key;
  }

  showNotice(notice: BillingNotice, ms = NOTICE_MS): void {
    this.dismissNotice();
    this.notice = notice;
    this.noticeTimer = setTimeout(() => this.dismissNotice(), ms);
  }

  dismissNotice(): void {
    if (this.noticeTimer !== null) clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    this.notice = null;
  }

  async updatePaymentMethod(): Promise<'opened' | 'simulated'> {
    const method = await billingApi.paymentMethod();
    if (method.provider === 'simulated') return 'simulated';
    await this.openProvider(method, method.external_id, () => void this.refreshAccount());
    return 'opened';
  }

  openPortal = (win: Window = window) => this.openOutside(() => billingApi.portal(), win);
  openReceipt = (id: string, win: Window = window) => this.openOutside(() => billingApi.receipt(id), win);

  /** Opens the provider's page in a tab taken before the request, so the browser counts it as the click's; a blocked tab leaves the link to open by hand. */
  private async openOutside(fetchUrl: () => Promise<{ url: string }>, win: Window): Promise<void> {
    this.blockedLink = null;
    const tab = win.open('', '_blank');
    try {
      const { url } = await fetchUrl();
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        this.blockedLink = url;
      }
      this.error = null;
    } catch (e) {
      tab?.close();
      this.error = e;
    }
  }

  /** `?_ptxn=` is Paddle's default payment link: an email or a past-due notice sends the person here to pay. */
  async handleLanding(location: Location = window.location, history: History = window.history): Promise<void> {
    const params = new URLSearchParams(location.search);
    const ptxn = params.get('_ptxn');
    const tab = params.get('billing');
    if (!ptxn && !tab) return;
    params.delete('_ptxn');
    params.delete('billing');
    params.delete('txn');
    params.delete('receipt');
    const query = params.toString();
    history.replaceState(history.state, '', location.pathname + (query ? `?${query}` : '') + location.hash);
    await this.loadConfig();
    if (!this.available) return;
    if (ptxn && this.config?.client?.provider === 'paddle' && this.config.client.client_token) {
      await openPaddleCheckout({ token: this.config.client.client_token, environment: this.config.client.environment, transactionId: ptxn, onCompleted: () => void this.refreshAccount() });
      return;
    }
    this.show(this.tabs.find((known) => known === tab) ?? 'plans');
  }
}

export const billingStore = new BillingStore();
