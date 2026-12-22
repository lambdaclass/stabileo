import { i18n } from '../lib/i18n';

export interface PrivacyCopy {
  title: string;
  sub: string;
  explain: string;
  filterOpen: string;
  filterOverdue: string;
  filterAll: string;
  filterKind: string;
  allKinds: string;
  register: string;
  empty: string;
  colReference: string;
  colKind: string;
  colChannel: string;
  colStatus: string;
  colReceived: string;
  colDue: string;
  overdue: string;
  kinds: Record<string, string>;
  channels: Record<string, string>;
  statuses: Record<string, string>;
  formTitle: string;
  formKind: string;
  formReceived: string;
  formReceivedHint: string;
  formContact: string;
  formAccountEmail: string;
  formAccountEmailHint: string;
  formAccountId: string;
  formNotes: string;
  formNotesHint: string;
  formSubmit: string;
  cancel: string;
  close: string;
  working: string;
  detailMatch: string;
  match: Record<string, string>;
  duplicates: string;
  stageTimes: string;
  verifiedBy: string;
  methods: Record<string, string>;
  verifyTitle: string;
  verifyNote: string;
  verifyNoteHint: string;
  verifySubmit: string;
  impactTitle: string;
  impactLoad: string;
  impactNone: string;
  categories: Record<string, string>;
  actions: Record<string, string>;
  blockers: Record<string, string>;
  reviews: Record<string, string>;
  warnings: Record<string, string>;
  restrictTitle: string;
  restrictBody: string;
  restrictSubmit: string;
  executeTitle: string;
  executeBody: string;
  executeTypeReference: string;
  executeSubmit: string;
  reviewTitle: string;
  reviewBody: string;
  reviewReason: string;
  reviewErase: string;
  reviewPseudonymize: string;
  resultsTitle: string;
  tasksTitle: string;
  systems: Record<string, string>;
  taskActions: Record<string, string>;
  taskStatuses: Record<string, string>;
  taskNote: string;
  taskSave: string;
  receiptSent: string;
  receiptSentHint: string;
  receiptSentSave: string;
  closeTitle: string;
  closeReason: string;
  closeAs: Record<string, string>;
  dueEdit: string;
  identifiersPurged: string;
  manageErasure: string;
}

const EN: PrivacyCopy = {
  title: 'Privacy and contract requests',
  sub: '{count} requests',
  explain:
    'Erasure, access, objection, cancellation and withdrawal requests from the profile, the public form and mail. Due dates are internal targets from the original reception: business days skip weekends and fixed holidays only, so check movable holidays and the law that applies. There is no mail transport: send receipts and answers from contact@stabileo.com and record when.',
  filterOpen: 'Open',
  filterOverdue: 'Overdue',
  filterAll: 'All',
  filterKind: 'Kind',
  allKinds: 'All kinds',
  register: 'Register a request received by mail',
  empty: 'No requests here.',
  colReference: 'Reference',
  colKind: 'Kind',
  colChannel: 'Channel',
  colStatus: 'Status',
  colReceived: 'Received',
  colDue: 'Due',
  overdue: 'overdue',
  kinds: { erasure: 'Erasure', access: 'Access and copy', objection: 'Objection', cancellation: 'Service cancellation', withdrawal: 'Withdrawal' },
  channels: { profile: 'Profile', email: 'Mail', admin: 'Admin', form: 'Public form' },
  statuses: { received: 'Received', verified: 'Verified', restricted: 'Restricted', needs_review: 'Needs review', executed: 'Executed, tasks open', closed: 'Closed', rejected: 'Rejected', cancelled: 'Cancelled' },
  formTitle: 'Register a request',
  formKind: 'Kind',
  formReceived: 'Received at (original mail, spam folder included)',
  formReceivedHint: 'The time of the first message. A duplicate or a verification never restarts it.',
  formContact: 'Reply to (address the request came from)',
  formAccountEmail: 'Account email, exactly as registered',
  formAccountEmailHint: 'Matched exactly after trimming and lowercasing. Gmail dots, + aliases and names are never matched.',
  formAccountId: 'Or account id (UUID)',
  formNotes: 'Notes',
  formNotesHint: 'Facts needed to handle it. No identity documents. Purged after closure.',
  formSubmit: 'Register',
  cancel: 'Cancel',
  close: 'Close',
  working: 'Working…',
  detailMatch: 'Account',
  match: { none: 'No account matched', one: 'Matches an active account', disabled: 'Matches a disabled account' },
  duplicates: '{count} other open requests from the same address',
  stageTimes: 'Stages',
  verifiedBy: 'Verified by',
  methods: { google_reauth: 'Google re-authentication', registered_mailbox: 'Reply from the account address', registered_channel: 'Registered channel', other: 'Other (explain in the note)' },
  verifyTitle: 'Verify the requester',
  verifyNote: 'How it was checked',
  verifyNoteHint: 'For example: the request came from the account address and the headers pass SPF and DKIM. Do not ask for identity documents unless there is reasonable doubt.',
  verifySubmit: 'Mark verified',
  impactTitle: 'Impact (dry run, nothing written)',
  impactLoad: 'Count what an erasure would touch',
  impactNone: 'Nothing in this category.',
  categories: {
    profile: 'Profile', sessions: 'Sessions', consents: 'Consent records', projects_active: 'Cloud projects', projects_inactive: 'Deleted projects (metadata)',
    signup_source: 'Sign-up source', milestones: 'Milestones', active_days: 'Active days', annotation: 'Admin annotation', feedback: 'Own comments',
    assignments: 'Own assignments without other students', assignments_with_other_students: 'Assignments with other students', other_students_attempts: 'Other students’ attempts',
    own_attempts_in_other_assignments: 'Own attempts on others’ assignments', feedback_same_email_other_sender: 'Comments from others with the same address',
    research_forms_same_email: 'Research forms with the same address', audit_entries: 'Audit rows naming the account', allowlist_inactive: 'Removed admin allowlist rows',
    conversion_jobs: 'Advertising conversion jobs', conversion_jobs_shared: 'Conversion jobs shared with others', usage_events_this_browser: 'Usage events of the requesting browser',
  },
  actions: { delete: 'deleted', review: 'review', redact: 'redacted', cancel_or_redact: 'cancelled or scrubbed', not_linkable: 'not linkable', deleted: 'deleted', kept_for_review: 'kept for review', not_found: 'not found', erase: 'erased', pseudonymize: 'pseudonymized' },
  blockers: { admin_account: 'The account is an admin: remove it from the allowlist first.', admin_access: 'An active allowlist row names this address.', self: 'You cannot erase your own account.' },
  reviews: {
    third_party_attempts: 'Other students have attempts on this account’s assignments. Deleting would delete their work.',
    attempts_in_other_assignments: 'The account has attempts on other teachers’ assignments.',
    feedback_same_email: 'Comments from other senders share the address. They are not deleted by address.',
    research_form_same_email: 'Public research forms share the address. They are not deleted by address.',
    shared_conversion_job: 'A conversion job carries this account and others. It is left untouched.',
  },
  warnings: { open_assignments_hidden_when_restricted: 'Restricting hides this account’s open assignments from students.' },
  restrictTitle: 'Restrict',
  restrictBody: 'Disables the account, revokes every session, withdraws optional consents and cancels waiting advertising conversions. The account cannot be re-enabled while the request is open.',
  restrictSubmit: 'Restrict now',
  executeTitle: 'Execute the erasure',
  executeBody: 'One transaction, with the impact counted again under locks. Data shared with other people is kept for review. This cannot be undone.',
  executeTypeReference: 'Type the reference to confirm',
  executeSubmit: 'Erase',
  reviewTitle: 'Review',
  reviewBody: 'Decide only after asking the course or institution concerned. Nothing is transferred to another teacher.',
  reviewReason: 'Reason and who was consulted',
  reviewErase: 'Erase all, including the shared data',
  reviewPseudonymize: 'Pseudonymize and keep until the assignments’ retention',
  resultsTitle: 'Results',
  tasksTitle: 'External tasks',
  systems: { meta: 'Meta', tiktok: 'TikTok', x: 'X', google_ads: 'Google', research_copies: 'Research copies', mailbox: 'Mailbox', backups: 'Backups', server_logs: 'Server logs', ai_provider: 'AI provider', review: 'Review' },
  taskActions: { notify: 'notify', verify: 'verify', delete: 'delete', decide: 'decide' },
  taskStatuses: { pending: 'Pending', done: 'Done', not_applicable: 'Not applicable', failed: 'Failed' },
  taskNote: 'Evidence (what was checked, when, answer)',
  taskSave: 'Save',
  receiptSent: 'Answer or receipt sent on',
  receiptSentHint: 'Record it only after sending it. Writing a draft is not sending it.',
  receiptSentSave: 'Record',
  closeTitle: 'Close',
  closeReason: 'Reason',
  closeAs: { closed: 'Close as done', rejected: 'Reject', cancelled: 'Cancel' },
  dueEdit: 'Due date',
  identifiersPurged: 'Contact address and notes were purged on {date}.',
  manageErasure: 'Manage erasure',
};

const ES: PrivacyCopy = {
  ...EN,
  title: 'Solicitudes de privacidad y de contrato',
  sub: '{count} solicitudes',
  explain:
    'Pedidos de supresión, acceso, oposición, baja y arrepentimiento llegados por el perfil, el formulario público y el mail. Los vencimientos son objetivos internos desde la recepción original: los días hábiles saltean fines de semana y feriados fijos, así que revisá los feriados trasladables y la ley aplicable. No hay envío de mails: mandá los acuses y respuestas desde contact@stabileo.com y registrá cuándo.',
  filterOpen: 'Abiertas',
  filterOverdue: 'Vencidas',
  filterAll: 'Todas',
  filterKind: 'Tipo',
  allKinds: 'Todos los tipos',
  register: 'Registrar una solicitud recibida por mail',
  empty: 'No hay solicitudes acá.',
  colReference: 'Código',
  colKind: 'Tipo',
  colChannel: 'Canal',
  colStatus: 'Estado',
  colReceived: 'Recibida',
  colDue: 'Vence',
  overdue: 'vencida',
  kinds: { erasure: 'Supresión', access: 'Acceso y copia', objection: 'Oposición', cancellation: 'Baja del servicio', withdrawal: 'Arrepentimiento' },
  channels: { profile: 'Perfil', email: 'Mail', admin: 'Admin', form: 'Formulario público' },
  statuses: { received: 'Recibida', verified: 'Verificada', restricted: 'Restringida', needs_review: 'En revisión', executed: 'Ejecutada, tareas abiertas', closed: 'Cerrada', rejected: 'Rechazada', cancelled: 'Cancelada' },
  formTitle: 'Registrar una solicitud',
  formKind: 'Tipo',
  formReceived: 'Recibida el (mail original, aunque haya caído en spam)',
  formReceivedHint: 'La hora del primer mensaje. Un duplicado o una verificación no la reinician.',
  formContact: 'Responder a (dirección desde la que llegó)',
  formAccountEmail: 'Email de la cuenta, tal como está registrado',
  formAccountEmailHint: 'Se busca exacto, sin espacios y en minúsculas. Nunca por puntos de Gmail, alias con + ni nombres.',
  formAccountId: 'O identificador de la cuenta (UUID)',
  formNotes: 'Notas',
  formNotesHint: 'Lo necesario para atenderla. Sin documentos de identidad. Se borran al cerrar.',
  formSubmit: 'Registrar',
  cancel: 'Cancelar',
  close: 'Cerrar',
  working: 'Un momento…',
  detailMatch: 'Cuenta',
  match: { none: 'Ninguna cuenta coincide', one: 'Coincide con una cuenta activa', disabled: 'Coincide con una cuenta deshabilitada' },
  duplicates: '{count} solicitudes abiertas más desde la misma dirección',
  stageTimes: 'Etapas',
  verifiedBy: 'Verificada por',
  methods: { google_reauth: 'Reautenticación con Google', registered_mailbox: 'Respuesta desde la dirección de la cuenta', registered_channel: 'Canal registrado', other: 'Otro (explicalo en la nota)' },
  verifyTitle: 'Verificar a quien pide',
  verifyNote: 'Cómo se comprobó',
  verifyNoteHint: 'Por ejemplo: el pedido llegó desde la dirección de la cuenta y los encabezados pasan SPF y DKIM. No pidas documentos salvo duda razonable.',
  verifySubmit: 'Marcar verificada',
  impactTitle: 'Impacto (simulación, no escribe nada)',
  impactLoad: 'Contar qué tocaría la supresión',
  impactNone: 'Nada en esta categoría.',
  categories: {
    profile: 'Perfil', sessions: 'Sesiones', consents: 'Registros de consentimiento', projects_active: 'Proyectos en la nube', projects_inactive: 'Proyectos borrados (metadatos)',
    signup_source: 'Origen del alta', milestones: 'Hitos', active_days: 'Días activos', annotation: 'Nota del admin', feedback: 'Comentarios propios',
    assignments: 'Tareas propias sin otros alumnos', assignments_with_other_students: 'Tareas con otros alumnos', other_students_attempts: 'Entregas de otros alumnos',
    own_attempts_in_other_assignments: 'Entregas propias en tareas de otros', feedback_same_email_other_sender: 'Comentarios de otros con la misma dirección',
    research_forms_same_email: 'Formularios de investigación con la misma dirección', audit_entries: 'Filas de auditoría que nombran la cuenta', allowlist_inactive: 'Filas quitadas de la lista de admins',
    conversion_jobs: 'Trabajos de conversión publicitaria', conversion_jobs_shared: 'Trabajos de conversión compartidos', usage_events_this_browser: 'Eventos de uso del navegador que pidió',
  },
  actions: { delete: 'se borra', review: 'revisión', redact: 'se redacta', cancel_or_redact: 'se cancela o se limpia', not_linkable: 'no vinculable', deleted: 'borrado', kept_for_review: 'guardado para revisión', not_found: 'no encontrado', erase: 'borrado', pseudonymize: 'seudonimizado' },
  blockers: { admin_account: 'La cuenta es de un admin: sacala primero de la lista de acceso.', admin_access: 'Una fila activa de la lista de admins nombra esta dirección.', self: 'No podés suprimir tu propia cuenta.' },
  reviews: {
    third_party_attempts: 'Otros alumnos tienen entregas en tareas de esta cuenta. Borrarlas borraría su trabajo.',
    attempts_in_other_assignments: 'La cuenta tiene entregas en tareas de otros docentes.',
    feedback_same_email: 'Comentarios de otros remitentes comparten la dirección. No se borran por dirección.',
    research_form_same_email: 'Formularios públicos de investigación comparten la dirección. No se borran por dirección.',
    shared_conversion_job: 'Un trabajo de conversión lleva esta cuenta y otras. No se toca.',
  },
  warnings: { open_assignments_hidden_when_restricted: 'Restringir oculta a los alumnos las tareas abiertas de esta cuenta.' },
  restrictTitle: 'Restringir',
  restrictBody: 'Deshabilita la cuenta, revoca todas las sesiones, retira los consentimientos opcionales y cancela las conversiones publicitarias en espera. Mientras la solicitud esté abierta, la cuenta no se puede reactivar.',
  restrictSubmit: 'Restringir ahora',
  executeTitle: 'Ejecutar la supresión',
  executeBody: 'Una sola transacción, que vuelve a contar el impacto bajo bloqueo. Lo que también es de otras personas queda para revisión. No se puede deshacer.',
  executeTypeReference: 'Escribí el código para confirmar',
  executeSubmit: 'Suprimir',
  reviewTitle: 'Revisión',
  reviewBody: 'Decidí recién después de consultar a la cátedra o institución afectada. Nada se transfiere a otro docente.',
  reviewReason: 'Motivo y a quién se consultó',
  reviewErase: 'Borrar todo, también lo compartido',
  reviewPseudonymize: 'Seudonimizar y conservar hasta la retención de las tareas',
  resultsTitle: 'Resultados',
  tasksTitle: 'Tareas externas',
  systems: { ...EN.systems, research_copies: 'Copias de investigación', mailbox: 'Casilla de correo', backups: 'Backups', server_logs: 'Logs del servidor', ai_provider: 'Proveedor de IA', review: 'Revisión' },
  taskActions: { notify: 'avisar', verify: 'verificar', delete: 'borrar', decide: 'decidir' },
  taskStatuses: { pending: 'Pendiente', done: 'Hecha', not_applicable: 'No corresponde', failed: 'Falló' },
  taskNote: 'Evidencia (qué se revisó, cuándo, respuesta)',
  taskSave: 'Guardar',
  receiptSent: 'Respuesta o constancia enviada el',
  receiptSentHint: 'Registralo recién después de enviarla. Escribir el borrador no es enviarla.',
  receiptSentSave: 'Registrar',
  closeTitle: 'Cerrar',
  closeReason: 'Motivo',
  closeAs: { closed: 'Cerrar como resuelta', rejected: 'Rechazar', cancelled: 'Cancelar' },
  dueEdit: 'Vencimiento',
  identifiersPurged: 'La dirección de contacto y las notas se borraron el {date}.',
  manageErasure: 'Gestionar supresión',
};

const PT: PrivacyCopy = {
  ...EN,
  title: 'Solicitações de privacidade e de contrato',
  sub: '{count} solicitações',
  explain:
    'Pedidos de exclusão, acesso, oposição, cancelamento e arrependimento vindos do perfil, do formulário público e do e-mail. Os prazos são metas internas a partir do recebimento original: os dias úteis pulam fins de semana e feriados fixos, então confira os feriados móveis e a lei aplicável. Não há envio de e-mails: mande confirmações e respostas por contact@stabileo.com e registre quando.',
  filterOpen: 'Abertas',
  filterOverdue: 'Vencidas',
  filterAll: 'Todas',
  filterKind: 'Tipo',
  allKinds: 'Todos os tipos',
  register: 'Registrar uma solicitação recebida por e-mail',
  empty: 'Nenhuma solicitação aqui.',
  colReference: 'Código',
  colKind: 'Tipo',
  colChannel: 'Canal',
  colStatus: 'Status',
  colReceived: 'Recebida',
  colDue: 'Prazo',
  overdue: 'vencida',
  kinds: { erasure: 'Exclusão', access: 'Acesso e cópia', objection: 'Oposição', cancellation: 'Cancelamento do serviço', withdrawal: 'Arrependimento' },
  channels: { profile: 'Perfil', email: 'E-mail', admin: 'Admin', form: 'Formulário público' },
  statuses: { received: 'Recebida', verified: 'Verificada', restricted: 'Restrita', needs_review: 'Em revisão', executed: 'Executada, tarefas abertas', closed: 'Encerrada', rejected: 'Recusada', cancelled: 'Cancelada' },
  formTitle: 'Registrar uma solicitação',
  formKind: 'Tipo',
  formReceived: 'Recebida em (e-mail original, mesmo se caiu no spam)',
  formReceivedHint: 'A hora da primeira mensagem. Uma duplicata ou uma verificação não a reiniciam.',
  formContact: 'Responder para (endereço de onde veio)',
  formAccountEmail: 'E-mail da conta, exatamente como registrado',
  formAccountEmailHint: 'Busca exata, sem espaços e em minúsculas. Nunca por pontos do Gmail, apelidos com + ou nomes.',
  formAccountId: 'Ou identificador da conta (UUID)',
  formNotes: 'Notas',
  formNotesHint: 'O necessário para atendê-la. Sem documentos de identidade. Apagadas ao encerrar.',
  formSubmit: 'Registrar',
  cancel: 'Cancelar',
  close: 'Fechar',
  working: 'Um momento…',
  detailMatch: 'Conta',
  match: { none: 'Nenhuma conta corresponde', one: 'Corresponde a uma conta ativa', disabled: 'Corresponde a uma conta desativada' },
  duplicates: '{count} outras solicitações abertas do mesmo endereço',
  stageTimes: 'Etapas',
  verifiedBy: 'Verificada por',
  methods: { google_reauth: 'Nova autenticação com o Google', registered_mailbox: 'Resposta do endereço da conta', registered_channel: 'Canal registrado', other: 'Outro (explique na nota)' },
  verifyTitle: 'Verificar quem pede',
  verifyNote: 'Como foi verificado',
  verifyNoteHint: 'Por exemplo: o pedido veio do endereço da conta e os cabeçalhos passam em SPF e DKIM. Não peça documentos salvo dúvida razoável.',
  verifySubmit: 'Marcar verificada',
  impactTitle: 'Impacto (simulação, nada é gravado)',
  impactLoad: 'Contar o que a exclusão atingiria',
  impactNone: 'Nada nesta categoria.',
  restrictTitle: 'Restringir',
  restrictBody: 'Desativa a conta, revoga todas as sessões, retira os consentimentos opcionais e cancela as conversões publicitárias em espera. Enquanto a solicitação estiver aberta, a conta não pode ser reativada.',
  restrictSubmit: 'Restringir agora',
  executeTitle: 'Executar a exclusão',
  executeBody: 'Uma única transação, que recontabiliza o impacto sob bloqueio. O que também é de outras pessoas fica para revisão. Não pode ser desfeito.',
  executeTypeReference: 'Digite o código para confirmar',
  executeSubmit: 'Excluir',
  reviewTitle: 'Revisão',
  reviewBody: 'Decida só depois de consultar a disciplina ou instituição afetada. Nada é transferido a outro professor.',
  reviewReason: 'Motivo e quem foi consultado',
  reviewErase: 'Excluir tudo, inclusive o compartilhado',
  reviewPseudonymize: 'Pseudonimizar e manter até a retenção das tarefas',
  resultsTitle: 'Resultados',
  tasksTitle: 'Tarefas externas',
  taskStatuses: { pending: 'Pendente', done: 'Feita', not_applicable: 'Não se aplica', failed: 'Falhou' },
  taskNote: 'Evidência (o que foi verificado, quando, resposta)',
  taskSave: 'Salvar',
  receiptSent: 'Resposta ou comprovante enviado em',
  receiptSentHint: 'Registre só depois de enviar. Escrever o rascunho não é enviar.',
  receiptSentSave: 'Registrar',
  closeTitle: 'Encerrar',
  closeReason: 'Motivo',
  closeAs: { closed: 'Encerrar como resolvida', rejected: 'Recusar', cancelled: 'Cancelar' },
  dueEdit: 'Prazo',
  identifiersPurged: 'O endereço de contato e as notas foram apagados em {date}.',
  manageErasure: 'Gerenciar exclusão',
};

const BY_LOCALE: Record<string, PrivacyCopy> = { en: EN, es: ES, pt: PT };

export function privacyCopy(locale: string = i18n.locale): PrivacyCopy {
  return BY_LOCALE[locale.split('-')[0]?.toLowerCase() ?? 'en'] ?? EN;
}

export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}
