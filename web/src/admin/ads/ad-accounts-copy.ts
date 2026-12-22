import type { AdOutcome, LifecycleCategory } from '../../lib/api/marketing-admin';
import type { AdView, Standing } from './ad-accounts';

export interface AdAccountsCopy {
  title: string;
  help: string;
  tiles: {
    accounts: string;
    solved: string;
    tutorial: string;
    none: string;
    untracked: string;
    returned: string;
    retained: string;
    activeNow: string;
    firstResult: string;
  };
  ofTracked: string;
  stayTitle: string;
  stayHelp: string;
  stayOrganic: string;
  stayEmpty: string;
  cohortsTitle: string;
  cohortsHelp: string;
  cohortCols: { week: string; accounts: string; tracked: string; firstResult: string; weekN: string };
  listTitle: string;
  views: Record<AdView, string>;
  allCampaigns: string;
  noCampaign: string;
  search: string;
  cols: { account: string; signup: string; ad: string; first: string; saved: string; week1: string; stayed: string; days: string; today: string; last: string };
  outcome: Record<AdOutcome, string>;
  standing: Record<Standing, string>;
  category: Record<LifecycleCategory, string>;
  reported: string;
  reportedHelp: string;
  after: string;
  showing: string;
  more: string;
  truncated: string;
  empty: string;
  noMatch: string;
  exportCsv: string;
  of: string;
}

const ES: AdAccountsCopy = {
  title: 'Cuentas que trajo la publicidad',
  help: 'Cada cuenta que llegó por un anuncio y qué hizo después: si resolvió un modelo, si terminó un tutorial o ninguna de las dos, si volvió en su primera semana y si siguió usando Stabileo después. Los porcentajes dejan afuera a las cuentas que no comparten datos de uso, porque de ellas no se sabe qué hicieron.',
  tiles: {
    accounts: 'Cuentas por anuncios',
    solved: 'Resolvieron un modelo',
    tutorial: 'Solo terminaron un tutorial',
    none: 'Ninguna de las dos',
    untracked: 'Sin datos de uso',
    returned: 'Volvieron en la 1.ª semana',
    retained: 'Siguieron después',
    activeNow: 'Activas hoy',
    firstResult: 'Hasta el primer resultado',
  },
  ofTracked: '{pct} de las que tienen datos',
  stayTitle: 'Quién se queda',
  stayHelp: 'Qué parte siguió usando Stabileo después de su primera semana, según lo que hizo al llegar. Cuentan las cuentas que ya cumplieron 14 días.',
  stayOrganic: 'Sin anuncio, para comparar',
  stayEmpty: 'Todavía ninguna cuenta del período cumplió 14 días.',
  cohortsTitle: 'Por semana de alta',
  cohortsHelp: 'Qué parte de cada camada usó Stabileo en cada semana después del alta. Una semana se cuenta para las cuentas a las que ya se les terminó.',
  cohortCols: { week: 'Semana del', accounts: 'Cuentas', tracked: 'Con datos', firstResult: 'Primer resultado', weekN: 'Sem. {n}' },
  listTitle: 'Cuenta por cuenta',
  views: { all: 'Todas', solved: 'Resolvieron', tutorial: 'Tutorial', none: 'Ninguna', untracked: 'Sin datos', retained: 'Siguieron', lost: 'No volvieron' },
  allCampaigns: 'Todas las campañas',
  noCampaign: 'Sin campaña',
  search: 'Buscar por nombre o mail',
  cols: { account: 'Cuenta', signup: 'Alta', ad: 'Campaña › conjunto › anuncio', first: 'Primer resultado', saved: 'Guardó', week1: 'Volvió 1.ª sem.', stayed: 'Siguió', days: 'Días de uso', today: 'Hoy', last: 'Última vez' },
  outcome: { solved: 'Resolvió un modelo', tutorial: 'Terminó un tutorial', none: 'Ninguno', untracked: 'Sin datos' },
  standing: { yes: 'Sí', no: 'No', pending: 'Falta' },
  category: { new: 'Nueva', active: 'Activa', occasional: 'Ocasional', dormant: 'Dormida', never_returned: 'No volvió', untracked: 'Sin datos' },
  reported: 'Conversión',
  reportedHelp: 'Se informó como Activación a Meta, TikTok y X.',
  after: '{time} después del alta',
  showing: 'Mostrando {shown} de {total}',
  more: 'Mostrar {n} más',
  truncated: 'Se listan las 1000 más recientes. Acotá el período para ver el resto.',
  empty: 'Ninguna cuenta llegó por publicidad en este período.',
  noMatch: 'Ninguna cuenta coincide con el filtro.',
  exportCsv: 'Exportar CSV',
  of: '{count} de {of}',
};

const EN: AdAccountsCopy = {
  title: 'Accounts the ads brought',
  help: 'Every account that came from an ad and what it did next: whether it solved a model, finished a tutorial or neither, came back in its first week and kept using Stabileo after it. Rates leave out the accounts that share no usage data, since what they did is unknown.',
  tiles: {
    accounts: 'Accounts from ads',
    solved: 'Solved a model',
    tutorial: 'Only finished a tutorial',
    none: 'Neither',
    untracked: 'No usage data',
    returned: 'Came back in week 1',
    retained: 'Stayed after it',
    activeNow: 'Active today',
    firstResult: 'Until the first result',
  },
  ofTracked: '{pct} of those with data',
  stayTitle: 'Who stays',
  stayHelp: 'The share that kept using Stabileo after its first week, by what it did on arrival. Accounts at least 14 days old count.',
  stayOrganic: 'Without an ad, to compare',
  stayEmpty: 'No account in the period is 14 days old yet.',
  cohortsTitle: 'By sign-up week',
  cohortsHelp: 'The share of each cohort that used Stabileo in each week after signing up. A week counts for the accounts it has ended for.',
  cohortCols: { week: 'Week of', accounts: 'Accounts', tracked: 'With data', firstResult: 'First result', weekN: 'Wk {n}' },
  listTitle: 'Account by account',
  views: { all: 'All', solved: 'Solved', tutorial: 'Tutorial', none: 'Neither', untracked: 'No data', retained: 'Stayed', lost: 'Never came back' },
  allCampaigns: 'All campaigns',
  noCampaign: 'No campaign',
  search: 'Search by name or email',
  cols: { account: 'Account', signup: 'Signed up', ad: 'Campaign › ad set › ad', first: 'First result', saved: 'Saved', week1: 'Back in wk 1', stayed: 'Stayed', days: 'Days used', today: 'Today', last: 'Last seen' },
  outcome: { solved: 'Solved a model', tutorial: 'Finished a tutorial', none: 'Neither', untracked: 'No data' },
  standing: { yes: 'Yes', no: 'No', pending: 'Not yet' },
  category: { new: 'New', active: 'Active', occasional: 'Occasional', dormant: 'Dormant', never_returned: 'Never came back', untracked: 'No data' },
  reported: 'Conversion',
  reportedHelp: 'Reported as Activation to Meta, TikTok and X.',
  after: '{time} after signing up',
  showing: 'Showing {shown} of {total}',
  more: 'Show {n} more',
  truncated: 'The 1000 most recent are listed. Narrow the period to see the rest.',
  empty: 'No account came from an ad in this period.',
  noMatch: 'No account matches the filter.',
  exportCsv: 'Export CSV',
  of: '{count} of {of}',
};

const PT: AdAccountsCopy = {
  title: 'Contas que vieram dos anúncios',
  help: 'Cada conta que chegou por um anúncio e o que fez depois: se resolveu um modelo, se concluiu um tutorial ou nenhum dos dois, se voltou na primeira semana e se continuou usando o Stabileo depois. As porcentagens deixam de fora as contas que não compartilham dados de uso, porque não se sabe o que fizeram.',
  tiles: {
    accounts: 'Contas por anúncios',
    solved: 'Resolveram um modelo',
    tutorial: 'Só concluíram um tutorial',
    none: 'Nenhum dos dois',
    untracked: 'Sem dados de uso',
    returned: 'Voltaram na 1ª semana',
    retained: 'Continuaram depois',
    activeNow: 'Ativas hoje',
    firstResult: 'Até o primeiro resultado',
  },
  ofTracked: '{pct} das que têm dados',
  stayTitle: 'Quem fica',
  stayHelp: 'A parte que continuou usando o Stabileo depois da primeira semana, segundo o que fez ao chegar. Contam as contas com pelo menos 14 dias.',
  stayOrganic: 'Sem anúncio, para comparar',
  stayEmpty: 'Nenhuma conta do período completou 14 dias ainda.',
  cohortsTitle: 'Por semana de cadastro',
  cohortsHelp: 'A parte de cada turma que usou o Stabileo em cada semana depois do cadastro. Uma semana conta para as contas em que ela já terminou.',
  cohortCols: { week: 'Semana de', accounts: 'Contas', tracked: 'Com dados', firstResult: 'Primeiro resultado', weekN: 'Sem. {n}' },
  listTitle: 'Conta por conta',
  views: { all: 'Todas', solved: 'Resolveram', tutorial: 'Tutorial', none: 'Nenhum', untracked: 'Sem dados', retained: 'Continuaram', lost: 'Não voltaram' },
  allCampaigns: 'Todas as campanhas',
  noCampaign: 'Sem campanha',
  search: 'Buscar por nome ou e-mail',
  cols: { account: 'Conta', signup: 'Cadastro', ad: 'Campanha › conjunto › anúncio', first: 'Primeiro resultado', saved: 'Salvou', week1: 'Voltou na 1ª sem.', stayed: 'Continuou', days: 'Dias de uso', today: 'Hoje', last: 'Última vez' },
  outcome: { solved: 'Resolveu um modelo', tutorial: 'Concluiu um tutorial', none: 'Nenhum', untracked: 'Sem dados' },
  standing: { yes: 'Sim', no: 'Não', pending: 'Falta' },
  category: { new: 'Nova', active: 'Ativa', occasional: 'Ocasional', dormant: 'Inativa', never_returned: 'Não voltou', untracked: 'Sem dados' },
  reported: 'Conversão',
  reportedHelp: 'Informado como Activation à Meta, ao TikTok e ao X.',
  after: '{time} após o cadastro',
  showing: 'Mostrando {shown} de {total}',
  more: 'Mostrar mais {n}',
  truncated: 'São listadas as 1000 mais recentes. Reduza o período para ver o resto.',
  empty: 'Nenhuma conta veio de anúncios neste período.',
  noMatch: 'Nenhuma conta corresponde ao filtro.',
  exportCsv: 'Exportar CSV',
  of: '{count} de {of}',
};

const BY_LOCALE: Record<string, AdAccountsCopy> = { es: ES, en: EN, pt: PT };

export function adAccountsCopy(locale: string): AdAccountsCopy {
  return BY_LOCALE[locale.split('-')[0]?.toLowerCase() ?? 'en'] ?? EN;
}

export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
}
