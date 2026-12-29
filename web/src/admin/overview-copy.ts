export interface OverviewAdminCopy {
  title: string;
  lede: string;
  refresh: string;
  searchHint: string;
  kpiUsers: string;
  kpiUsersSub: string;
  kpiActive: string;
  kpiActiveSub: string;
  kpiReach: string;
  kpiReachSub: string;
  kpiFeedback: string;
  kpiFeedbackAllClear: string;
  kpiFeedbackOpen: string;
  kpiAutoresearch: string;
  kpiAutoresearchSub: string;
  growthTitle: string;
  growthRange30: string;
  growthRange90: string;
  growthRangeAll: string;
  growthEmpty: string;
  growthTotalLabel: string;
  growthShow: string;
  growthModeActive: string;
  growthModeSignups: string;
  activeTitle: string;
  activeEmpty: string;
  activeReadout: string;
  queuePulseTitle: string;
  queuePulseOpen: string;
  queuePulseOnline: string;
  queuePulseSpend: string;
  queuePulseEmpty: string;
  recentSignupsTitle: string;
  recentSignupsAll: string;
  recentSignupsEmpty: string;
  unreadFeedbackTitle: string;
  unreadFeedbackAll: string;
  unreadFeedbackEmpty: string;
  recentAuditTitle: string;
  recentAuditAll: string;
  recentAuditEmpty: string;
  cmdPlaceholder: string;
  cmdPages: string;
  cmdUsers: string;
  cmdInstitutions: string;
  cmdActions: string;
  cmdToggleTheme: string;
  cmdOpenQueue: string;
  cmdOpenFeedback: string;
  cmdEmpty: string;
  cmdHint: string;
  collapseSidebar: string;
  expandSidebar: string;
  openMenu: string;
  themeToLight: string;
  themeToDark: string;
  statusOn: string;
  statusOff: string;
}

const EN: OverviewAdminCopy = {
  title: 'Overview',
  lede: 'Live company pulse: user growth, active structural engineers, global reach, unread feedback, and Autoresearch proving fleet.',
  refresh: 'Refresh',
  searchHint: 'Search…',
  kpiUsers: 'Registered users',
  kpiUsersSub: '+{n} in last 30 days',
  kpiActive: 'Active users',
  kpiActiveSub: '{pct} of users · {change} vs 30 days ago',
  kpiReach: 'Global reach',
  kpiReachSub: '{countries} countries · {located} geolocated',
  kpiFeedback: 'Unread feedback',
  kpiFeedbackAllClear: 'Inbox zero',
  kpiFeedbackOpen: 'Open inbox →',
  kpiAutoresearch: 'Autoresearch',
  kpiAutoresearchSub: '{running} running · {queued} queued · {proved} proved',
  growthTitle: 'Cumulative user growth',
  growthRange30: '30d',
  growthRange90: '90d',
  growthRangeAll: 'All',
  growthEmpty: 'Waiting for signup history…',
  growthTotalLabel: '{total} users on {date} (+{delta})',
  growthShow: 'What the chart shows',
  growthModeActive: 'Active',
  growthModeSignups: 'Sign-ups',
  activeTitle: 'Active users per day',
  activeEmpty: 'No days of use recorded yet.',
  activeReadout: '{total} active on {date} ({delta} vs the day before)',
  queuePulseTitle: 'Autoresearch queue & 14d spend',
  queuePulseOpen: 'Open queue →',
  queuePulseOnline: '{n} worker(s) online',
  queuePulseSpend: '${today} / ${cap} today',
  queuePulseEmpty: 'No queued or running prover jobs right now.',
  recentSignupsTitle: 'Recent signups',
  recentSignupsAll: 'All users →',
  recentSignupsEmpty: 'No recent signups yet.',
  unreadFeedbackTitle: 'Unread feedback',
  unreadFeedbackAll: 'All feedback →',
  unreadFeedbackEmpty: 'No unread messages.',
  recentAuditTitle: 'Recent admin activity',
  recentAuditAll: 'Audit log →',
  recentAuditEmpty: 'No audit events recorded yet.',
  cmdPlaceholder: 'Jump to page, search users or institutions, or run an action…',
  cmdPages: 'Pages',
  cmdUsers: 'Users',
  cmdInstitutions: 'Institutions',
  cmdActions: 'Quick actions',
  cmdToggleTheme: 'Toggle light / dark theme',
  cmdOpenQueue: 'Open Autoresearch job queue',
  cmdOpenFeedback: 'Review unread feedback',
  cmdEmpty: 'No matching pages, users, or actions.',
  cmdHint: '↑↓ navigate · Enter open · Esc close',
  collapseSidebar: 'Collapse sidebar',
  expandSidebar: 'Expand sidebar',
  openMenu: 'Open navigation menu',
  themeToLight: 'Switch to light theme',
  themeToDark: 'Switch to dark theme',
  statusOn: 'ON',
  statusOff: 'OFF',
};

const ES: OverviewAdminCopy = {
  title: 'Resumen',
  lede: 'Pulso en vivo de Stabileo: crecimiento de usuarios, ingenieros activos, alcance global, feedback sin leer y flota de Autoresearch.',
  refresh: 'Actualizar',
  searchHint: 'Buscar…',
  kpiUsers: 'Usuarios registrados',
  kpiUsersSub: '+{n} en los últimos 30 días',
  kpiActive: 'Usuarios activos',
  kpiActiveSub: '{pct} del total · {change} vs. hace 30 días',
  kpiReach: 'Alcance global',
  kpiReachSub: '{countries} países · {located} geolocalizados',
  kpiFeedback: 'Feedback sin leer',
  kpiFeedbackAllClear: 'Todo al día',
  kpiFeedbackOpen: 'Abrir bandeja →',
  kpiAutoresearch: 'Autoresearch',
  kpiAutoresearchSub: '{running} activas · {queued} en cola · {proved} demostradas',
  growthTitle: 'Crecimiento acumulado de usuarios',
  growthRange30: '30d',
  growthRange90: '90d',
  growthRangeAll: 'Todo',
  growthEmpty: 'Esperando historial de registros…',
  growthTotalLabel: '{total} usuarios el {date} (+{delta})',
  growthShow: 'Qué muestra el gráfico',
  growthModeActive: 'Activos',
  growthModeSignups: 'Registros',
  activeTitle: 'Usuarios activos por día',
  activeEmpty: 'Todavía no hay días de uso registrados.',
  activeReadout: '{total} activos el {date} ({delta} vs. el día anterior)',
  queuePulseTitle: 'Cola de Autoresearch y gasto (14d)',
  queuePulseOpen: 'Abrir cola →',
  queuePulseOnline: '{n} worker(s) en línea',
  queuePulseSpend: '${today} / ${cap} hoy',
  queuePulseEmpty: 'No hay trabajos en cola ni en ejecución.',
  recentSignupsTitle: 'Registros recientes',
  recentSignupsAll: 'Ver usuarios →',
  recentSignupsEmpty: 'Aún no hay registros recientes.',
  unreadFeedbackTitle: 'Feedback sin leer',
  unreadFeedbackAll: 'Todo el feedback →',
  unreadFeedbackEmpty: 'Sin mensajes pendientes.',
  recentAuditTitle: 'Actividad reciente de admin',
  recentAuditAll: 'Historial →',
  recentAuditEmpty: 'Sin eventos de auditoría aún.',
  cmdPlaceholder: 'Ir a sección, buscar usuarios o instituciones, o ejecutar acción…',
  cmdPages: 'Secciones',
  cmdUsers: 'Usuarios',
  cmdInstitutions: 'Instituciones',
  cmdActions: 'Acciones rápidas',
  cmdToggleTheme: 'Cambiar tema claro / oscuro',
  cmdOpenQueue: 'Abrir cola de trabajos de Autoresearch',
  cmdOpenFeedback: 'Revisar feedback sin leer',
  cmdEmpty: 'Sin resultados para esta búsqueda.',
  cmdHint: '↑↓ navegar · Enter abrir · Esc cerrar',
  collapseSidebar: 'Contraer menú lateral',
  expandSidebar: 'Expandir menú lateral',
  openMenu: 'Abrir menú de navegación',
  themeToLight: 'Cambiar a tema claro',
  themeToDark: 'Cambiar a tema oscuro',
  statusOn: 'ACTIVO',
  statusOff: 'APAGADO',
};

const PT: OverviewAdminCopy = {
  title: 'Visão geral',
  lede: 'Pulso ao vivo da Stabileo: crescimento de usuários, engenheiros ativos, alcance global, feedback pendente e frota de Autoresearch.',
  refresh: 'Atualizar',
  searchHint: 'Buscar…',
  kpiUsers: 'Usuários registrados',
  kpiUsersSub: '+{n} nos últimos 30 dias',
  kpiActive: 'Usuários ativos',
  kpiActiveSub: '{pct} do total · {change} vs. há 30 dias',
  kpiReach: 'Alcance global',
  kpiReachSub: '{countries} países · {located} geolocalizados',
  kpiFeedback: 'Feedback não lido',
  kpiFeedbackAllClear: 'Tudo em dia',
  kpiFeedbackOpen: 'Abrir caixa →',
  kpiAutoresearch: 'Autoresearch',
  kpiAutoresearchSub: '{running} ativas · {queued} na fila · {proved} provadas',
  growthTitle: 'Crescimento acumulado de usuários',
  growthRange30: '30d',
  growthRange90: '90d',
  growthRangeAll: 'Tudo',
  growthEmpty: 'Aguardando histórico de cadastros…',
  growthTotalLabel: '{total} usuários em {date} (+{delta})',
  growthShow: 'O que o gráfico mostra',
  growthModeActive: 'Ativos',
  growthModeSignups: 'Cadastros',
  activeTitle: 'Usuários ativos por dia',
  activeEmpty: 'Ainda não há dias de uso registrados.',
  activeReadout: '{total} ativos em {date} ({delta} vs. o dia anterior)',
  queuePulseTitle: 'Fila do Autoresearch e gasto (14d)',
  queuePulseOpen: 'Abrir fila →',
  queuePulseOnline: '{n} worker(s) online',
  queuePulseSpend: '${today} / ${cap} hoje',
  queuePulseEmpty: 'Nenhum trabalho na fila ou em execução.',
  recentSignupsTitle: 'Cadastros recentes',
  recentSignupsAll: 'Ver usuários →',
  recentSignupsEmpty: 'Sem cadastros recentes.',
  unreadFeedbackTitle: 'Feedback não lido',
  unreadFeedbackAll: 'Todo feedback →',
  unreadFeedbackEmpty: 'Sem mensagens pendentes.',
  recentAuditTitle: 'Atividade recente de admin',
  recentAuditAll: 'Auditoria →',
  recentAuditEmpty: 'Sem eventos registrados.',
  cmdPlaceholder: 'Ir para página, buscar usuários ou instituições, ou ação…',
  cmdPages: 'Páginas',
  cmdUsers: 'Usuários',
  cmdInstitutions: 'Instituições',
  cmdActions: 'Ações rápidas',
  cmdToggleTheme: 'Alternar tema claro / escuro',
  cmdOpenQueue: 'Abrir fila do Autoresearch',
  cmdOpenFeedback: 'Ver feedback não lido',
  cmdEmpty: 'Nenhum resultado encontrado.',
  cmdHint: '↑↓ navegar · Enter abrir · Esc fechar',
  collapseSidebar: 'Recolher barra lateral',
  expandSidebar: 'Expandir barra lateral',
  openMenu: 'Abrir menu de navegação',
  themeToLight: 'Mudar para tema claro',
  themeToDark: 'Mudar para tema escuro',
  statusOn: 'LIGADO',
  statusOff: 'DESLIGADO',
};

const BY_LOCALE: Record<string, OverviewAdminCopy> = { en: EN, es: ES, pt: PT };

export function overviewCopy(locale: string): OverviewAdminCopy {
  const short = locale.split('-')[0]?.toLowerCase() ?? 'en';
  return BY_LOCALE[short] ?? EN;
}

export function fmtOverview(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
