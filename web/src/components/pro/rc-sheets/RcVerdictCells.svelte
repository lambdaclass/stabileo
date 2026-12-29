<script lang="ts">
  /** A row's strength ratio and the check that decides it, with its clause and the tightest detailing check on hover. */
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { localizeCriterion } from '../../../lib/rc-sheets/criteria';
  import { shortName, type Governing, type RowReading } from '../../../lib/rc-sheets/governing';

  let { reading }: { reading: RowReading } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const said = (g: Governing) => [t(g.check.label), g.member, localizeCriterion(g.check.clause, t), g.check.ratio !== undefined ? fmt(g.check.ratio, 2) : ''].filter(Boolean).join(' · ');
  const title = $derived([reading.governs ? said(reading.governs) : '', reading.detailing && reading.detailing.check !== reading.governs?.check ? `${t('rcSheets.gov.detailing')}: ${said(reading.detailing)}` : ''].filter(Boolean).join('\n'));
</script>

<td class="n" data-testid="rc-row-ratio">{reading.ratio === null ? '—' : fmt(reading.ratio, 2)}</td>
<td class="gov" class:bad={reading.governs && !reading.governs.check.ok} {title} data-testid="rc-row-governs" data-check={reading.governs?.check.label}>{#if reading.governs}{t(shortName(reading.governs.check.label))}{#if reading.governs.member}<span class="at"> · {reading.governs.member}</span>{/if}{:else}—{/if}</td>

<style>
  td { padding: 3px 6px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; }
  .n { text-align: right; font-family: var(--st-mono); }
  .gov { max-width: 17rem; overflow: hidden; text-overflow: ellipsis; color: var(--st-text-2); }
  .gov.bad { color: var(--st-danger); }
  .at { color: var(--st-text-3); }
  .bad .at { color: inherit; }
</style>
