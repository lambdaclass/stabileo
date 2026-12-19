import { i18n, t } from '../lib/i18n';
import type { ActiveDefinition } from './active-definition.svelte';
import { fmtOverview } from './overview-copy';

export interface DefinitionCopy {
  rhythm: string;
  period: string;
  weekly: string;
  lead: string;
  dayIn: string;
  daysIn: string;
  dayAWeek: string;
  daysAWeek: string;
  ofLast: string;
  weeks: string;
  weeksLabel: string;
  fewerWeeks: string;
  moreWeeks: string;
  weeklyHelp: string;
  ruleDay: string;
  ruleDays: string;
  ruleWeekDay: string;
  ruleWeekDays: string;
  toPanel: string;
  retry: string;
  panelTitle: string;
  panelHelpLabel: string;
  panelHelp: string;
  result: string;
  panelRule: string;
  preview: string;
  save: string;
  saving: string;
  saved: string;
  discard: string;
  useInPanel: string;
  useInPanelHelp: string;
  audit: string;
}

const EN: DefinitionCopy = {
  rhythm: 'How it is measured',
  period: 'Days in a period',
  weekly: 'Weekly habit',
  lead: 'Active = used the app on at least',
  dayIn: 'day in the last',
  daysIn: 'days in the last',
  dayAWeek: 'day a week, in',
  daysAWeek: 'days a week, in',
  ofLast: 'of the last',
  weeks: '{n} weeks',
  weeksLabel: 'Weeks looked at',
  fewerWeeks: 'Fewer weeks',
  moreWeeks: 'More weeks',
  weeklyHelp: 'Weeks are blocks of 7 days counted back from each day, not calendar weeks.',
  ruleDay: 'at least 1 day in the last {window}',
  ruleDays: 'at least {days} days in the last {window}',
  ruleWeekDay: 'at least 1 day a week in {min} of the last {weeks} weeks',
  ruleWeekDays: 'at least {days} days a week in {min} of the last {weeks} weeks',
  toPanel: 'Back to the panel’s definition',
  retry: 'The definition could not be read. Try again',
  panelTitle: 'What an active user is',
  panelHelpLabel: 'About this definition',
  panelHelp:
    'This is the definition behind “Active users” above, and the one the charts, the metrics and the users list start with, for every admin. Changing it here shows the result above right away; it is only fixed for everyone when you save it. In a weekly habit, weeks are blocks of 7 days counted back from today. The analysis, save or export may have happened at any time before. Accounts that do not share usage data never count as active.',
  result: '{n} active users this way.',
  panelRule: 'Saved: {rule}.',
  preview: 'preview',
  save: 'Save for everyone',
  saving: 'Saving…',
  saved: 'Active users are now measured by this definition',
  discard: 'Discard',
  useInPanel: 'Use for the panel',
  useInPanelHelp: 'Brings this definition to the box above; it is fixed when you save it there.',
  audit: 'Changed what an active user is: {rule}',
};

const ES: DefinitionCopy = {
  rhythm: 'Cómo se mide',
  period: 'Días en un período',
  weekly: 'Hábito semanal',
  lead: 'Activo = usó la app al menos',
  dayIn: 'día en los últimos',
  daysIn: 'días en los últimos',
  dayAWeek: 'día por semana, en',
  daysAWeek: 'días por semana, en',
  ofLast: 'de las últimas',
  weeks: '{n} semanas',
  weeksLabel: 'Semanas que se miran',
  fewerWeeks: 'Menos semanas',
  moreWeeks: 'Más semanas',
  weeklyHelp: 'Las semanas son bloques de 7 días contados hacia atrás desde cada día, no semanas de calendario.',
  ruleDay: 'al menos 1 día en los últimos {window}',
  ruleDays: 'al menos {days} días en los últimos {window}',
  ruleWeekDay: 'al menos 1 día por semana en {min} de las últimas {weeks} semanas',
  ruleWeekDays: 'al menos {days} días por semana en {min} de las últimas {weeks} semanas',
  toPanel: 'Volver al criterio del panel',
  retry: 'No se pudo leer el criterio. Reintentar',
  panelTitle: 'Criterio de usuario activo',
  panelHelpLabel: 'Sobre este criterio',
  panelHelp:
    'Es el criterio del recuadro «Usuarios activos» de arriba, y con el que arrancan los gráficos, las métricas y la lista de usuarios, para todos los admins. Al cambiarlo acá ves el resultado arriba en el momento; queda fijo para todos recién cuando lo guardás. En el hábito semanal, las semanas son bloques de 7 días contados hacia atrás desde hoy. El cálculo, el guardado o la exportación pueden ser de cualquier momento anterior. Las cuentas que no comparten datos de uso nunca cuentan como activas.',
  result: '{n} usuarios activos con este criterio.',
  panelRule: 'Guardado: {rule}.',
  preview: 'vista previa',
  save: 'Guardar para todos',
  saving: 'Guardando…',
  saved: 'Los usuarios activos ahora se miden con este criterio',
  discard: 'Descartar',
  useInPanel: 'Usar en el panel',
  useInPanelHelp: 'Lleva este criterio al recuadro de arriba; queda fijo cuando lo guardás ahí.',
  audit: 'Cambió el criterio de usuario activo: {rule}',
};

const PT: DefinitionCopy = {
  rhythm: 'Como se mede',
  period: 'Dias em um período',
  weekly: 'Hábito semanal',
  lead: 'Ativo = usou o app em pelo menos',
  dayIn: 'dia nos últimos',
  daysIn: 'dias nos últimos',
  dayAWeek: 'dia por semana, em',
  daysAWeek: 'dias por semana, em',
  ofLast: 'das últimas',
  weeks: '{n} semanas',
  weeksLabel: 'Semanas consideradas',
  fewerWeeks: 'Menos semanas',
  moreWeeks: 'Mais semanas',
  weeklyHelp: 'As semanas são blocos de 7 dias contados para trás a partir de cada dia, não semanas do calendário.',
  ruleDay: 'pelo menos 1 dia nos últimos {window}',
  ruleDays: 'pelo menos {days} dias nos últimos {window}',
  ruleWeekDay: 'pelo menos 1 dia por semana em {min} das últimas {weeks} semanas',
  ruleWeekDays: 'pelo menos {days} dias por semana em {min} das últimas {weeks} semanas',
  toPanel: 'Voltar ao critério do painel',
  retry: 'Não foi possível ler o critério. Tentar de novo',
  panelTitle: 'Critério de usuário ativo',
  panelHelpLabel: 'Sobre este critério',
  panelHelp:
    'É o critério do quadro «Usuários ativos» acima, e com o qual começam os gráficos, as métricas e a lista de usuários, para todos os admins. Ao mudá-lo aqui você vê o resultado acima na hora; ele só fica fixo para todos quando você salva. No hábito semanal, as semanas são blocos de 7 dias contados para trás a partir de hoje. O cálculo, o salvamento ou a exportação podem ser de qualquer momento anterior. As contas que não compartilham dados de uso nunca contam como ativas.',
  result: '{n} usuários ativos com este critério.',
  panelRule: 'Salvo: {rule}.',
  preview: 'prévia',
  save: 'Salvar para todos',
  saving: 'Salvando…',
  saved: 'Os usuários ativos agora são medidos com este critério',
  discard: 'Descartar',
  useInPanel: 'Usar no painel',
  useInPanelHelp: 'Leva este critério ao quadro acima; ele fica fixo quando você o salva lá.',
  audit: 'Mudou o critério de usuário ativo: {rule}',
};

const BY_LOCALE: Record<string, DefinitionCopy> = { en: EN, es: ES, pt: PT };

export function definitionCopy(locale: string = i18n.locale): DefinitionCopy {
  return BY_LOCALE[locale.split('-')[0]?.toLowerCase() ?? 'en'] ?? EN;
}

export function definitionRule(d: ActiveDefinition): string {
  const copy = definitionCopy();
  const one = d.minDays === 1;
  const template = d.weeks ? (one ? copy.ruleWeekDay : copy.ruleWeekDays) : one ? copy.ruleDay : copy.ruleDays;
  const rule = fmtOverview(template, { days: d.minDays, window: d.window, min: d.minWeeks ?? 0, weeks: d.weeks ?? 0 });
  return d.require ? `${rule} ${t(`admin.life.req.${d.require}`)}` : rule;
}
