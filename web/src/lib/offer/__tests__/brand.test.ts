import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { findStandingPage } from '../../blog/pages';
import { refundsPage } from '../../blog/pages/refunds';
import { ensureBlogLocale } from '../../blog/translations.svelte';
import { offerCopy } from '../i18n';
import { OFFER } from '../offer';

const sources = {
  ...import.meta.glob('../../i18n/locales/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../blog/{pages,posts}/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../blog/translations/*/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../changelog/**/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../../components/landing/ai-translations.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../{billing,ai}/*i18n*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../i18n.ts', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>;

const PAID_PLAN_CALLED_PRO = new RegExp(
  [
    String.raw`(?<![\p{L}])(?:[Pp]lan(?:u|o)?|[Pp]iano|[Aa]bonnement|[Aa]bonament|[Ss]ubskrypcja|[Ss]uscripción|[Aa]ssinatura|[Aa]bbonamento|[Aa]bonelik|[Ee]lőfizetés|[Ll]angganan|[Pp]aket|[Gg]ói(?: đăng ký)?|[Oo]ffre|[Тт]ариф\p{L}*|[Пп]одписк\p{L}*|[Ss]ubscription|套餐|订阅)\s?PRO(?![\p{L}])`,
    String.raw`(?<![\p{L}])PRO[\s-]?(?:[Pp]lan(?:s|ı\p{L}*)?|[Ss]ubscription|[Tt]arif\p{L}*|[Aa]bo(?:nnement)?\p{L}*|csomag\p{L}*|előfizetés\p{L}*|aboneli\p{L}*|プラン|サブスクリプション|요금제|구독|套餐|订阅)`,
    String.raw`Stabileo Pro\b`,
  ].join('|'),
  'u',
);

const GUARANTEE = /full refund within|you can request a full refund|podés pedir el reembolso total|satisfaction guarantee|money-back/i;

describe('the commercial name of the subscription', () => {
  beforeAll(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    for (const locale of PUBLIC_LOCALES) await ensureBlogLocale(locale);
  });

  it('is Stabileo+, and the server keeps its own identifier', () => {
    expect(OFFER.plan.name).toBe('Stabileo+');
    expect(OFFER.plan.key).toBe('pro');
  });

  it.each(['Plan PRO', 'PRO plan', 'plano PRO', 'PRO-Tarif', 'offre PRO', 'PRO planı', 'тариф PRO', 'PROプラン', 'PRO 요금제', 'PRO 套餐', 'gói PRO', 'PRO csomag', 'Stabileo Pro'])('the check recognizes the former name «%s»', (name) => {
    expect(name).toMatch(PAID_PLAN_CALLED_PRO);
  });

  it.each(['modo PRO', 'PRO mode', 'PRO · Cálculo', 'Módulo PRO', 'mode PRO', 'plano do projeto'])('and leaves the working mode alone: «%s»', (name) => {
    expect(name).not.toMatch(PAID_PLAN_CALLED_PRO);
  });

  it('no dictionary, page or post calls the subscription PRO', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(200);
    const found = Object.entries(sources).flatMap(([file, text]) =>
      text.split('\n').filter((line) => PAID_PLAN_CALLED_PRO.test(line)).map((line) => `${file}: ${line.trim().slice(0, 160)}`));
    expect(found).toEqual([]);
  });

  it('the assistant has one name per language: Stabileo IA in Spanish, Portuguese and French, Stabileo AI in the rest', () => {
    const found = Object.entries(sources).flatMap(([file, text]) =>
      text.split('\n').filter((line) => /Stabileo (?:KI|YZ|MI|ИИ)(?![\p{L}\d])/u.test(line)).map((line) => `${file}: ${line.trim().slice(0, 160)}`));
    expect(found).toEqual([]);
    for (const [file, text] of Object.entries(sources)) {
      const locale = file.match(/(?:locales|translations)\/([a-z]{2})(?:\.ts|\/)/)?.[1];
      if (locale && !['es', 'pt', 'fr'].includes(locale)) expect(text, file).not.toContain('Stabileo IA');
    }
  });

  it.each([...PUBLIC_LOCALES])('%s: the offer and the terms name it, and say that no mode requires it', (locale) => {
    const { sales, lead, blocks } = refundsPage.i18n[locale]!;
    const items = (sales.terms[1] as { items: string[] }).items;
    expect(offerCopy[locale].title).toContain(OFFER.plan.name);
    expect(offerCopy[locale].packs).toContain(OFFER.plan.name);
    expect(offerCopy[locale].free).toContain('PRO');
    expect(offerCopy[locale].free).not.toContain(OFFER.plan.name);
    expect(items[0]).toContain(OFFER.plan.name);
    expect(items[0]).toContain('PRO');
    expect(items[2]).toContain(OFFER.plan.name);
    expect(JSON.stringify([lead, blocks])).not.toContain('PRO');
  });

  it.each([...PUBLIC_LOCALES])('%s: the terms name the paid service in a sentence that stays true once sales open', (locale) => {
    const terms = JSON.stringify(findStandingPage('/terms')!.i18n[locale]!.blocks);
    expect(terms).toContain(OFFER.plan.name);
    expect(terms).not.toMatch(/Hoy no cobramos|Today we do not charge|Hoje não cobramos|Heute berechnen wir nichts|n’est pas payante|Ma nem kérünk|Saat ini kami tidak memungut|non è a pagamento|Vandaag rekenen we niets|Dziś nie pobieramy|Сейчас мы не берём|ücret almıyoruz|Hiện chúng tôi không thu|の利用は無料です|사용은 무료입니다|不收费/);
  });

  it('promises no unconditional refund anywhere', () => {
    expect(Object.entries(sources).filter(([, text]) => GUARANTEE.test(text)).map(([file]) => file)).toEqual([]);
  });
});
