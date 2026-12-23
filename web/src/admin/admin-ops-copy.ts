export interface AdminOpsCopy {
  funnelTitle: string;
  funnelSub: string;
  funnelExportCsv: string;
  velocityWow: string;
  velocityWowMeta: string;
  velocityPace: string;
  velocityPaceMeta: string;
  velocityDoubling: string;
  velocityDoublingVal: string;
  velocityTotalMeta: string;
  velocityDays: string;
  stepVisits: string;
  stepSolving: string;
  stepSignups: string;
  stepCohortBase: string;
  stepActivated: string;
  stepAnalyzed: string;
  stepSaved: string;
  stepExported: string;
  stepReturned: string;
  stepRetentionMeta: string;
  championsTitle: string;
  championsSub: string;
  championsEmpty: string;
  championsToggleShow: string;
  championsToggleHide: string;
  championsProjects: string;
  championsEduTag: string;
  exportUsersCsv: string;
  exportFeedbackCsv: string;
  feedbackAllKinds: string;
  feedbackPageFiltered: string;
  feedbackPageEmpty: string;
  feedbackOpenIssue: string;
  feedbackIssueReviewTitle: string;
  feedbackIssueReviewHint: string;
  feedbackIssueTitleLabel: string;
  feedbackIssueBodyLabel: string;
  feedbackIssueConfirm: string;
  feedbackIssueCancel: string;
  feedbackShortcuts: string;
  milestoneSolve: string;
  milestoneSave: string;
  milestoneExport: string;
}

const EN: AdminOpsCopy = {
  funnelTitle: 'Growth velocity & activation funnel',
  funnelSub: 'Traffic solve rate and signup cohort progression through analysis, save, export, and return.',
  funnelExportCsv: 'Export CSV',
  velocityWow: '7d vs prior 7d signups',
  velocityWowMeta: '{last} vs {prev}',
  velocityPace: 'Avg signup pace',
  velocityPaceMeta: '+{n} / {days}d',
  velocityDoubling: 'Est. doubling time',
  velocityDoublingVal: '~{days} days',
  velocityTotalMeta: '{n} total',
  velocityDays: '{n} / day',
  stepVisits: 'Visits',
  stepSolving: 'Visits with solve',
  stepSignups: 'New signups',
  stepCohortBase: 'signup cohort',
  stepActivated: 'Activated (first week)',
  stepAnalyzed: 'First analysis',
  stepSaved: 'Saved project',
  stepExported: 'Exported result',
  stepReturned: 'Returned engineers',
  stepRetentionMeta: '{ret} of {elig} eligible',
  championsTitle: 'Power users & university champions',
  championsSub: 'Most active structural engineers with projects, milestones, or academic affiliations — ideal for case studies and pilots.',
  championsEmpty: 'No active champions detected in this snapshot yet.',
  championsToggleShow: 'Show champions',
  championsToggleHide: 'Hide',
  championsProjects: '{n} projects',
  championsEduTag: 'Academic',
  exportUsersCsv: 'Export page CSV',
  exportFeedbackCsv: 'Export page CSV',
  feedbackAllKinds: 'All kinds',
  feedbackPageFiltered: 'Showing {shown} of {pageCount} on this page',
  feedbackPageEmpty: 'No items of this kind on the current page. Check other pages with Next/Previous.',
  feedbackOpenIssue: 'Draft GitHub issue',
  feedbackIssueReviewTitle: 'Review public GitHub issue draft',
  feedbackIssueReviewHint: 'Emails, phones, and URL query params were scrubbed. Remove any names or private details before opening GitHub.',
  feedbackIssueTitleLabel: 'Title',
  feedbackIssueBodyLabel: 'Body',
  feedbackIssueConfirm: 'Open in GitHub ↗',
  feedbackIssueCancel: 'Cancel',
  feedbackShortcuts: 'List focus keys: j/k select · r read · d done · n new',
  milestoneSolve: 'Solved',
  milestoneSave: 'Saved',
  milestoneExport: 'Exported',
};

const ES: AdminOpsCopy = {
  funnelTitle: 'Velocidad de crecimiento y embudo de activación',
  funnelSub: 'Tasa de cálculo en visitas y progresión de la cohorte registrada hasta análisis, guardado, exportación y retorno.',
  funnelExportCsv: 'Exportar CSV',
  velocityWow: 'Registros 7d vs 7d previos',
  velocityWowMeta: '{last} frente a {prev}',
  velocityPace: 'Ritmo promedio',
  velocityPaceMeta: '+{n} / {days}d',
  velocityDoubling: 'Duplicación estimada',
  velocityDoublingVal: '~{days} días',
  velocityTotalMeta: '{n} en total',
  velocityDays: '{n} / día',
  stepVisits: 'Visitas',
  stepSolving: 'Visitas con cálculo',
  stepSignups: 'Nuevos registros',
  stepCohortBase: 'cohorte de registros',
  stepActivated: 'Se activaron (primera semana)',
  stepAnalyzed: 'Primer análisis',
  stepSaved: 'Proyecto guardado',
  stepExported: 'Resultado exportado',
  stepReturned: 'Ingenieros que volvieron',
  stepRetentionMeta: '{ret} de {elig} elegibles',
  championsTitle: 'Usuarios destacados y universidades',
  championsSub: 'Ingenieros más activos con proyectos, hitos o afiliación académica — ideales para casos de éxito y pilotos.',
  championsEmpty: 'Aún no se detectan champions activos en esta vista.',
  championsToggleShow: 'Ver destacados',
  championsToggleHide: 'Ocultar',
  championsProjects: '{n} proyectos',
  championsEduTag: 'Académico',
  exportUsersCsv: 'Exportar página CSV',
  exportFeedbackCsv: 'Exportar página CSV',
  feedbackAllKinds: 'Todos los tipos',
  feedbackPageFiltered: 'Mostrando {shown} de {pageCount} en esta página',
  feedbackPageEmpty: 'No hay mensajes de este tipo en esta página. Revisa otras páginas con Siguiente/Anterior.',
  feedbackOpenIssue: 'Borrador de issue',
  feedbackIssueReviewTitle: 'Revisar borrador público de issue en GitHub',
  feedbackIssueReviewHint: 'Se ocultaron correos, teléfonos y parámetros de URL. Elimina nombres o datos privados antes de abrir GitHub.',
  feedbackIssueTitleLabel: 'Título',
  feedbackIssueBodyLabel: 'Descripción',
  feedbackIssueConfirm: 'Abrir en GitHub ↗',
  feedbackIssueCancel: 'Cancelar',
  feedbackShortcuts: 'Teclas con foco en la lista: j/k mover · r leído · d resuelto · n nuevo',
  milestoneSolve: 'Calculó',
  milestoneSave: 'Guardó',
  milestoneExport: 'Exportó',
};

const PT: AdminOpsCopy = {
  funnelTitle: 'Velocidade de crescimento e funil de ativação',
  funnelSub: 'Taxa de cálculo nas visitas e progressão da coorte cadastrada até análise, salvamento, exportação e retorno.',
  funnelExportCsv: 'Exportar CSV',
  velocityWow: 'Cadastros 7d vs 7d anteriores',
  velocityWowMeta: '{last} contra {prev}',
  velocityPace: 'Ritmo médio',
  velocityPaceMeta: '+{n} / {days}d',
  velocityDoubling: 'Duplicação estimada',
  velocityDoublingVal: '~{days} dias',
  velocityTotalMeta: '{n} no total',
  velocityDays: '{n} / dia',
  stepVisits: 'Visitas',
  stepSolving: 'Visitas com cálculo',
  stepSignups: 'Novos cadastros',
  stepCohortBase: 'coorte de cadastros',
  stepActivated: 'Ativadas (primeira semana)',
  stepAnalyzed: 'Primeira análise',
  stepSaved: 'Projeto salvo',
  stepExported: 'Resultado exportado',
  stepReturned: 'Engenheiros recorrentes',
  stepRetentionMeta: '{ret} de {elig} elegíveis',
  championsTitle: 'Usuários destaque e universidades',
  championsSub: 'Engenheiros mais ativos com projetos, marcos ou vínculo acadêmico — ideais para estudos de caso e pilotos.',
  championsEmpty: 'Nenhum usuário destaque detectado nesta janela.',
  championsToggleShow: 'Mostrar destaques',
  championsToggleHide: 'Ocultar',
  championsProjects: '{n} projetos',
  championsEduTag: 'Acadêmico',
  exportUsersCsv: 'Exportar página CSV',
  exportFeedbackCsv: 'Exportar página CSV',
  feedbackAllKinds: 'Todos os tipos',
  feedbackPageFiltered: 'Mostrando {shown} de {pageCount} nesta página',
  feedbackPageEmpty: 'Nenhum item deste tipo na página atual. Verifique outras páginas com Próxima/Anterior.',
  feedbackOpenIssue: 'Rascunho de issue',
  feedbackIssueReviewTitle: 'Revisar rascunho público de issue no GitHub',
  feedbackIssueReviewHint: 'E-mails, telefones e parâmetros de URL foram removidos. Retire nomes ou dados privados antes de abrir no GitHub.',
  feedbackIssueTitleLabel: 'Título',
  feedbackIssueBodyLabel: 'Corpo',
  feedbackIssueConfirm: 'Abrir no GitHub ↗',
  feedbackIssueCancel: 'Cancelar',
  feedbackShortcuts: 'Teclas com foco na lista: j/k mover · r lido · d resolvido · n novo',
  milestoneSolve: 'Calculou',
  milestoneSave: 'Salvou',
  milestoneExport: 'Exportou',
};

const BY_LOCALE: Record<string, AdminOpsCopy> = { en: EN, es: ES, pt: PT };

export function opsCopy(locale: string): AdminOpsCopy {
  const short = locale.split('-')[0]?.toLowerCase() ?? 'en';
  return BY_LOCALE[short] ?? EN;
}

export function fmtOps(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
