import type { AdOutcome, LifecycleCategory } from '../../lib/api/marketing-admin';
import type { AdView, Standing } from './ad-accounts';
import type { FunnelLane, FunnelStageKey } from './ad-funnel';

export interface AdAccountsCopy {
  title: string;
  help: string;
  funnel: {
    title: string;
    help: string;
    lanes: Record<FunnelLane, string>;
    stages: Record<FunnelStageKey, string>;
    cost: Partial<Record<FunnelStageKey, string>>;
    link: Partial<Record<FunnelStageKey, string>>;
    share: Partial<Record<FunnelStageKey, string>>;
    solved: string;
    tutorialOnly: string;
    open: string;
    median: string;
    untracked: string;
    activeNow: string;
  };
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
  title: 'Las {n} cuentas del embudo',
  help: 'Las mismas cuentas que «Cuentas» en el embudo: quién se queda según lo que hizo al llegar, cómo sigue cada semana de alta y cada una con su anuncio. Los porcentajes dejan afuera a las cuentas sin datos de uso, porque de ellas no se sabe qué hicieron.',
  funnel: {
    title: 'De la publicidad a las cuentas que se quedan',
    help: 'Gasto, impresiones y clics son los que informan las plataformas de anuncios. Desde Cuentas son esas mismas cuentas en Stabileo. El primer resultado se calcula sobre las cuentas con datos de uso; volver y quedarse, sobre las que ya cumplieron 7 y 14 días. Los costos con ≈ reparten el gasto según esas proporciones. Tocá una etapa de Stabileo para ver sus cuentas en la lista.',
    lanes: { ads: 'En los anuncios', stabileo: 'En Stabileo' },
    stages: { spend: 'Gasto', impressions: 'Impresiones', clicks: 'Clics', accounts: 'Cuentas', first: 'Primer resultado', week1: 'Volvieron en la 1.ª semana', stayed: 'Se quedaron' },
    cost: { impressions: '{v} cada mil', clicks: '{v} por clic', accounts: '{v} por cuenta', first: '≈ {v} por cada una', stayed: '≈ {v} por cada una' },
    link: { clicks: 'de las impresiones', accounts: 'de los clics' },
    share: { first: '{pct} de las que tienen datos ({count} de {of})', week1: '{pct} de las que cumplieron 7 días ({count} de {of})', stayed: '{pct} de las que cumplieron 14 días ({count} de {of})' },
    solved: 'Resolvieron un modelo: {n}',
    tutorialOnly: 'Solo un tutorial: {n}',
    open: 'Ver estas cuentas en la lista',
    median: 'Mediana: {time} después del alta',
    untracked: 'Sin datos de uso: {n}',
    activeNow: 'Activas hoy: {n}',
  },
  stayTitle: 'Quién se queda',
  stayHelp: 'Qué parte siguió usando Stabileo después de su primera semana, según lo que hizo al llegar. Cuentan las cuentas que ya cumplieron 14 días.',
  stayOrganic: 'Sin anuncio, para comparar',
  stayEmpty: 'Todavía ninguna cuenta del período cumplió 14 días.',
  cohortsTitle: 'Por semana de alta',
  cohortsHelp: 'Qué parte de cada camada usó Stabileo en cada semana después del alta. Una semana se cuenta para las cuentas a las que ya se les terminó.',
  cohortCols: { week: 'Semana del', accounts: 'Cuentas', tracked: 'Con datos', firstResult: 'Primer resultado', weekN: 'Sem. {n}' },
  listTitle: 'Cuenta por cuenta',
  views: { all: 'Todas', first: 'Primer resultado', returned: 'Volvieron 1.ª sem.', solved: 'Resolvieron', tutorial: 'Tutorial', none: 'Ninguna', untracked: 'Sin datos', retained: 'Se quedaron', lost: 'No volvieron' },
  allCampaigns: 'Todas las campañas',
  noCampaign: 'Sin campaña',
  search: 'Buscar por nombre o mail',
  cols: { account: 'Cuenta', signup: 'Alta', ad: 'Campaña › conjunto › anuncio', first: 'Primer resultado', saved: 'Guardó', week1: 'Volvió 1.ª sem.', stayed: 'Se quedó', days: 'Días de uso', today: 'Hoy', last: 'Última vez' },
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
  title: 'The {n} accounts in the funnel',
  help: 'The same accounts as “Accounts” in the funnel: who stays by what it did on arrival, how each sign-up week carries on, and each one with its ad. Rates leave out the accounts that share no usage data, since what they did is unknown.',
  funnel: {
    title: 'From the ads to the accounts that stay',
    help: 'Spend, impressions and clicks are the ad platforms\' own figures. From Accounts on, the same accounts in Stabileo. The first result is a share of the accounts with usage data; coming back and staying, of those at least 7 and 14 days old. Costs marked ≈ split the spend by those shares. Click a Stabileo stage to see its accounts in the list.',
    lanes: { ads: 'In the ads', stabileo: 'In Stabileo' },
    stages: { spend: 'Spend', impressions: 'Impressions', clicks: 'Clicks', accounts: 'Accounts', first: 'First result', week1: 'Came back in week 1', stayed: 'Stayed' },
    cost: { impressions: '{v} per thousand', clicks: '{v} per click', accounts: '{v} per account', first: '≈ {v} each', stayed: '≈ {v} each' },
    link: { clicks: 'of impressions', accounts: 'of clicks' },
    share: { first: '{pct} of those with data ({count} of {of})', week1: '{pct} of those 7 days old ({count} of {of})', stayed: '{pct} of those 14 days old ({count} of {of})' },
    solved: 'Solved a model: {n}',
    tutorialOnly: 'Only a tutorial: {n}',
    open: 'See these accounts in the list',
    median: 'Median: {time} after signing up',
    untracked: 'No usage data: {n}',
    activeNow: 'Active today: {n}',
  },
  stayTitle: 'Who stays',
  stayHelp: 'The share that kept using Stabileo after its first week, by what it did on arrival. Accounts at least 14 days old count.',
  stayOrganic: 'Without an ad, to compare',
  stayEmpty: 'No account in the period is 14 days old yet.',
  cohortsTitle: 'By sign-up week',
  cohortsHelp: 'The share of each cohort that used Stabileo in each week after signing up. A week counts for the accounts it has ended for.',
  cohortCols: { week: 'Week of', accounts: 'Accounts', tracked: 'With data', firstResult: 'First result', weekN: 'Wk {n}' },
  listTitle: 'Account by account',
  views: { all: 'All', first: 'First result', returned: 'Back in wk 1', solved: 'Solved', tutorial: 'Tutorial', none: 'Neither', untracked: 'No data', retained: 'Stayed', lost: 'Never came back' },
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
  title: 'As {n} contas do funil',
  help: 'As mesmas contas de «Contas» no funil: quem fica segundo o que fez ao chegar, como segue cada semana de cadastro e cada uma com seu anúncio. As porcentagens deixam de fora as contas sem dados de uso, porque não se sabe o que fizeram.',
  funnel: {
    title: 'Dos anúncios às contas que ficam',
    help: 'Gasto, impressões e cliques são os números das plataformas de anúncios. A partir de Contas, são essas mesmas contas no Stabileo. O primeiro resultado é calculado sobre as contas com dados de uso; voltar e ficar, sobre as que já completaram 7 e 14 dias. Os custos com ≈ dividem o gasto segundo essas proporções. Clique numa etapa do Stabileo para ver as contas na lista.',
    lanes: { ads: 'Nos anúncios', stabileo: 'No Stabileo' },
    stages: { spend: 'Gasto', impressions: 'Impressões', clicks: 'Cliques', accounts: 'Contas', first: 'Primeiro resultado', week1: 'Voltaram na 1ª semana', stayed: 'Ficaram' },
    cost: { impressions: '{v} por mil', clicks: '{v} por clique', accounts: '{v} por conta', first: '≈ {v} cada uma', stayed: '≈ {v} cada uma' },
    link: { clicks: 'das impressões', accounts: 'dos cliques' },
    share: { first: '{pct} das que têm dados ({count} de {of})', week1: '{pct} das que completaram 7 dias ({count} de {of})', stayed: '{pct} das que completaram 14 dias ({count} de {of})' },
    solved: 'Resolveram um modelo: {n}',
    tutorialOnly: 'Só um tutorial: {n}',
    open: 'Ver estas contas na lista',
    median: 'Mediana: {time} após o cadastro',
    untracked: 'Sem dados de uso: {n}',
    activeNow: 'Ativas hoje: {n}',
  },
  stayTitle: 'Quem fica',
  stayHelp: 'A parte que continuou usando o Stabileo depois da primeira semana, segundo o que fez ao chegar. Contam as contas com pelo menos 14 dias.',
  stayOrganic: 'Sem anúncio, para comparar',
  stayEmpty: 'Nenhuma conta do período completou 14 dias ainda.',
  cohortsTitle: 'Por semana de cadastro',
  cohortsHelp: 'A parte de cada turma que usou o Stabileo em cada semana depois do cadastro. Uma semana conta para as contas em que ela já terminou.',
  cohortCols: { week: 'Semana de', accounts: 'Contas', tracked: 'Com dados', firstResult: 'Primeiro resultado', weekN: 'Sem. {n}' },
  listTitle: 'Conta por conta',
  views: { all: 'Todas', first: 'Primeiro resultado', returned: 'Voltaram na 1ª sem.', solved: 'Resolveram', tutorial: 'Tutorial', none: 'Nenhum', untracked: 'Sem dados', retained: 'Ficaram', lost: 'Não voltaram' },
  allCampaigns: 'Todas as campanhas',
  noCampaign: 'Sem campanha',
  search: 'Buscar por nome ou e-mail',
  cols: { account: 'Conta', signup: 'Cadastro', ad: 'Campanha › conjunto › anúncio', first: 'Primeiro resultado', saved: 'Salvou', week1: 'Voltou na 1ª sem.', stayed: 'Ficou', days: 'Dias de uso', today: 'Hoje', last: 'Última vez' },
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
