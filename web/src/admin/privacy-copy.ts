import { i18n } from '../lib/i18n';
import { ApiError } from '../lib/api/client';
import { adminErrorText } from './error-text';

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
  pendingTasks: string;
  late: Record<string, string>;
  delays: Record<string, string>;
  uncertain: string;
  pagePrev: string;
  pageNext: string;
  pageRange: string;
  subject: string;
  ackDue: string;
  answerDue: string;
  reviewDue: string;
  authTime: string;
  linkTitle: string;
  linkBody: string;
  linkSubmit: string;
  noAccountTitle: string;
  noAccountBody: string;
  noAccountSubmit: string;
  decisions: Record<string, string>;
  basisLabel: string;
  bases: Record<string, string>;
  reviewNote: string;
  reviewSubmit: string;
  reviewDecided: string;
  evidenceLabel: string;
  evidence: Record<string, string>;
  taskNoteHint: string;
  deliveryTitle: string;
  deliveryHint: string;
  deliveryReceipt: string;
  deliveryAnswer: string;
  deliveryBoth: string;
  deliveryCode: string;
  deliveryAt: string;
  deliveryChannel: string;
  deliveryChannels: Record<string, string>;
  deliveryRecorded: string;
  closeCode: string;
  closingCodes: Record<string, string>;
  closeHint: string;
  closeSubmit: string;
  closedAs: string;
  itemsTitle: string;
  itemsHint: string;
  itemsNone: string;
  itemsErased: string;
  itemReasons: Record<string, string>;
  restored: string;
  restoredRequest: string;
  executionUncertain: string;
  registerDown: string;
  registerProblem: string;
  executionOrdered: string;
  ledger: Record<string, string>;
  errors: Record<string, string>;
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
    ai_requests: 'AI requests (counts, no content)', ai_balance_entries: 'AI balance movements', ai_purchases: 'AI balance purchases', subscriptions: 'Active subscriptions', payments: 'Payments on record',
    own_attempts_in_other_assignments: 'Own attempts on others’ assignments', feedback_same_email_other_account: 'Other accounts’ comments with this address', feedback_same_email_other_sender: 'Comments from others with the same address',
    research_forms_same_email: 'Research forms with the same address', audit_entries: 'Audit rows naming the account', allowlist_inactive: 'Removed admin allowlist rows',
    conversion_jobs: 'Advertising conversion jobs', conversion_jobs_mixed: 'Conversion jobs that also carry other accounts', conversion_jobs_conflict: 'Conversions matched only by the address', conversions: 'Advertising conversions',
  },
  actions: { end: 'ended at the provider', unlink: 'kept without the person', delete: 'deleted', review: 'review', redact: 'redacted', cancel_or_redact: 'cancelled or scrubbed', remove_own_events: 'only this account’s events removed', deleted: 'deleted', kept_for_review: 'kept for review', keep: 'kept', absent: 'no longer there', not_found: 'not found', pseudonymized: 'pseudonymized' },
  blockers: { admin_account: 'The account is an admin: remove it from the allowlist first.', admin_access: 'An active allowlist row names this address.', self: 'You cannot erase your own account.' },
  reviews: {
    third_party_attempts: 'Other students have attempts on this account’s exams. They are never deleted with it: the account can only be pseudonymized.',
    attempts_in_other_assignments: 'The account has attempts on other teachers’ exams.',
    ai_purchases: 'The account bought AI balance, or has a payment under way. Keeping the purchases pseudonymizes the account; erasing them removes their record here, not the payment processor’s.',
    feedback_same_email: 'Comments from other senders share the address. They are not deleted by address.',
    research_form_same_email: 'Public research forms share the address. They are not deleted by address.',
    conversion_identity_conflict: 'A conversion matches only the address, or the address with another account. An address can belong to two accounts over time.',
  },
  warnings: { open_assignments_continue_for_started_attempts: 'Students who already started this account’s open exams can finish them; nobody can start a new one once it is restricted.', subscription_ends_now: 'The subscription is ended at the payment provider right away, with no automatic refund.' },
  restrictTitle: 'Restrict',
  restrictBody: 'Disables the account, revokes every session, withdraws optional consents and cancels waiting advertising conversions. The account cannot be re-enabled while the request is open.',
  restrictSubmit: 'Restrict now',
  executeTitle: 'Execute the erasure',
  executeBody: 'One transaction, with the impact counted again under locks. Data shared with other people is kept for review. This cannot be undone.',
  executeTypeReference: 'Type the reference to confirm',
  executeSubmit: 'Erase',
  reviewTitle: 'Review',
  reviewBody: 'One decision per reason, each with its basis. Decide only after asking the course or institution concerned. The account goes when the last one is decided.',
  reviewReason: 'Reason and who was consulted',
  reviewErase: 'Erase all, including the shared data',
  reviewPseudonymize: 'Pseudonymize and keep until the assignments’ retention',
  resultsTitle: 'Results',
  tasksTitle: 'External tasks',
  systems: { meta: 'Meta', tiktok: 'TikTok', x: 'X', google_ads: 'Google', research_copies: 'Research copies', mailbox: 'Mailbox', backups: 'Backups', server_logs: 'Server logs', ai_provider: 'AI provider', payment_processor: 'Payment processor', ai_purchases: 'Review: AI balance purchases', conversions_in_flight: 'Conversions being sent', third_party_attempts: 'Review: other students’ attempts', attempts_in_other_assignments: 'Review: own attempts elsewhere', feedback_same_email: 'Review: comments with the address', research_form_same_email: 'Review: research forms', conversion_identity_conflict: 'Review: conversions by address' },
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
  pendingTasks: '{count} open tasks',
  late: { acknowledgement: 'acknowledgement late', answer: 'answer late', review: 'review late', tasks: 'tasks late' },
  delays: { acknowledgement: 'acknowledged after its term', answer: 'answered after its term' },
  uncertain: 'erasure step unconfirmed',
  pagePrev: 'Previous',
  pageNext: 'Next',
  pageRange: '{from}–{to} of {total}',
  subject: 'Address named as the account’s',
  ackDue: 'Acknowledgement due',
  answerDue: 'Answer due',
  reviewDue: 'Review due',
  authTime: 'Google sign-in time',
  linkTitle: 'Link the account',
  linkBody: 'When the request named no account, or the account was found later. The account’s address must match the one the request named.',
  linkSubmit: 'Link',
  noAccountTitle: 'No account found',
  noAccountBody: 'Opens a task for each system that could still hold the person’s data. Close each with what was checked, record the answer, and close as “no account”.',
  noAccountSubmit: 'Investigate without an account',
  decisions: { erase: 'Erase', keep: 'Keep', pseudonymize: 'Pseudonymize the account, keep the exams', scrub: 'Remove the events' },
  basisLabel: 'Basis',
  bases: {
    same_person_confirmed: 'Same person, confirmed', different_person: 'A different person', academic_record: 'Academic record of other people',
    legal_obligation: 'Legal obligation', third_party_rights: 'Other people’s rights', no_evidence: 'No evidence either way', other: 'Other (explain in the note)',
  },
  reviewNote: 'Note (purged after closure)',
  reviewSubmit: 'Record the decision',
  reviewDecided: 'Decided',
  evidenceLabel: 'Evidence',
  evidence: {
    provider_confirmation: 'Provider’s confirmation', system_check: 'Checked in the system', records_checked: 'Records reviewed', message_sent: 'Message sent',
    decision_recorded: 'Decision recorded', system_not_used: 'The system is not used', no_data_found: 'No data of the person found', outside_scope: 'Outside the request',
  },
  taskNoteHint: 'At least ten characters: what was checked, when and the answer.',
  deliveryTitle: 'Acknowledgement and answer',
  deliveryHint: 'Record each one only after sending it, with the time it left. Nothing is sent from here.',
  deliveryReceipt: 'Acknowledgement sent',
  deliveryAnswer: 'Answer sent',
  deliveryBoth: 'One message: acknowledgement and answer',
  deliveryCode: 'Code that message carried',
  deliveryAt: 'Sent on',
  deliveryChannel: 'Through',
  deliveryChannels: { email: 'Email', profile: 'Profile', form: 'Form', post: 'Post', other: 'Other' },
  deliveryRecorded: 'recorded',
  closeCode: 'Outcome',
  closingCodes: {
    done: 'Done', no_account: 'No account', unverified: 'Identity not verified', duplicate: 'Duplicate',
    withdrawn_by_requester: 'Withdrawn by the person', out_of_scope: 'Outside the law that applies', other: 'Other',
  },
  closeHint: 'Needs the answer recorded. An erasure also needs every task closed, and once restricted it can only close as done.',
  closeSubmit: 'Close the request',
  closedAs: 'Closed as',
  itemsTitle: 'Choose each element that is this person’s',
  itemsHint: 'Only the ones chosen are removed; everything else stays, including whatever arrives meanwhile. Removing needs the basis “Same person, confirmed”.',
  itemsNone: 'Nothing left to choose here: keep.',
  itemsErased: '{count} removed',
  itemReasons: { address_only: 'only the address matches', names_another_account: 'names another account', identifiers_disagree: 'its identifiers disagree' },
  restored: 'brought back from the external record',
  restoredRequest: 'This request was brought back from the external record after a backup was restored. Check its dates, contact and tasks: the database copy had lost them.',
  executionUncertain: 'The external record announced a step that this database may never have finished. Check the account and repeat the step if it is missing.',
  registerDown: 'The external record has not answered since {date}. Restrictions apply and nothing else is erased until it does: ordered erasures then finish on their own. Tell whoever runs the server.',
  registerProblem: 'The last comparison with the external record found a problem ({problem}). A restored backup may not be able to repeat the erasures: tell whoever runs the server.',
  executionOrdered: 'Erasure ordered on {date}. It has not run because the external record did not answer; it finishes on its own when it does.',
  ledger: { recorded: 'Written down in the external record: a restored backup would repeat it.', unconfirmed: 'The external record announced this step and has not confirmed it yet. It is retried on its own.', missing: 'The external record does not have this step. A restored backup could bring the data back: tell whoever runs the server.', none: '' },
  errors: {
    erasure_in_progress: 'An erasure of this account is in progress.',
    invalid_transition: 'The request cannot move to that state from where it is.',
    not_in_review: 'The request is not waiting for a review.',
    tasks_pending: 'The request still has open tasks.',
    receipt_missing: 'Record the acknowledgement, with the code it carried, before closing. One message can be both.',
    answer_missing: 'Record the answer sent to the person before closing.',
    answer_before_action: 'The answer recorded was sent before the erasure finished. Send and record one from after it.',
    sends_unsettled: 'A conversion that was being sent has no outcome yet, or a subscription is still being ended at the payment provider. Wait for it and try again.',
    task_changed: 'The task changed since you opened it. Open the request again and read it.',
    items_changed: 'Some of the chosen elements are no longer there. Open the request again and choose.',
    review_decided: 'That review has already been decided.',
    review_pending: 'Decisions on data shared with other people are pending.',
    request_closed: 'The request is closed.',
    erasure_already_open: 'An erasure of this account is already open.',
    identity_conflict: 'The account and the address name different accounts.',
    account_already_linked: 'The request already names an account.',
    ledger_unavailable: 'The external record did not answer, so nothing was erased. An erasure you ordered finishes on its own when it does; a decision of a review has to be repeated.',
    register_pending: 'The external record does not have the last step yet. It is retried every minute: close the request once it does.',
    service_held: 'The service is on hold until the external record is checked against the database.',
    date_future: 'The date cannot be in the future.',
    date_before: 'The date cannot be before the request arrived.',
    date_invalid: 'That date is not possible: it cannot be in the future nor before the request arrived.',
  },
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
    ai_requests: 'Pedidos a la IA (cantidades, sin contenido)', ai_balance_entries: 'Movimientos del saldo de IA', ai_purchases: 'Compras de saldo de IA', subscriptions: 'Suscripciones activas', payments: 'Pagos registrados',
    own_attempts_in_other_assignments: 'Entregas propias en tareas de otros', feedback_same_email_other_account: 'Comentarios de otras cuentas con esta dirección', feedback_same_email_other_sender: 'Comentarios de otros con la misma dirección',
    research_forms_same_email: 'Formularios de investigación con la misma dirección', audit_entries: 'Filas de auditoría que nombran la cuenta', allowlist_inactive: 'Filas quitadas de la lista de admins',
    conversion_jobs: 'Trabajos de conversión publicitaria', conversion_jobs_mixed: 'Trabajos de conversión que también llevan otras cuentas', conversion_jobs_conflict: 'Conversiones que solo coinciden por la dirección', conversions: 'Conversiones publicitarias',
  },
  actions: { end: 'se termina en el proveedor', unlink: 'se conserva sin la persona', delete: 'se borra', review: 'revisión', redact: 'se redacta', cancel_or_redact: 'se cancela o se limpia', remove_own_events: 'se quitan solo los eventos de esta cuenta', deleted: 'borrado', kept_for_review: 'guardado para revisión', keep: 'se conserva', absent: 'ya no estaba', not_found: 'no encontrado', pseudonymized: 'seudonimizado' },
  blockers: { admin_account: 'La cuenta es de un admin: sacala primero de la lista de acceso.', admin_access: 'Una fila activa de la lista de admins nombra esta dirección.', self: 'No podés suprimir tu propia cuenta.' },
  reviews: {
    third_party_attempts: 'Otros alumnos tienen entregas en exámenes de esta cuenta. Nunca se borran con ella: la cuenta solo puede seudonimizarse.',
    attempts_in_other_assignments: 'La cuenta tiene entregas en exámenes de otros docentes.',
    ai_purchases: 'La cuenta compró saldo de IA o tiene un pago en curso. Conservar las compras seudonimiza la cuenta; borrarlas quita su registro acá, no el del procesador de pagos.',
    feedback_same_email: 'Comentarios de otros remitentes comparten la dirección. No se borran por dirección.',
    research_form_same_email: 'Formularios públicos de investigación comparten la dirección. No se borran por dirección.',
    conversion_identity_conflict: 'Una conversión coincide solo por la dirección, o por la dirección con otra cuenta. Una dirección puede ser de dos cuentas en distintos momentos.',
  },
  warnings: { open_assignments_continue_for_started_attempts: 'Quien ya empezó un examen abierto de esta cuenta puede terminarlo; una vez restringida, nadie puede empezar uno nuevo.', subscription_ends_now: 'La suscripción se termina en el proveedor de pagos en el acto, sin reembolso automático.' },
  restrictTitle: 'Restringir',
  restrictBody: 'Deshabilita la cuenta, revoca todas las sesiones, retira los consentimientos opcionales y cancela las conversiones publicitarias en espera. Mientras la solicitud esté abierta, la cuenta no se puede reactivar.',
  restrictSubmit: 'Restringir ahora',
  executeTitle: 'Ejecutar la supresión',
  executeBody: 'Una sola transacción, que vuelve a contar el impacto bajo bloqueo. Lo que también es de otras personas queda para revisión. No se puede deshacer.',
  executeTypeReference: 'Escribí el código para confirmar',
  executeSubmit: 'Suprimir',
  reviewTitle: 'Revisión',
  reviewBody: 'Una decisión por motivo, cada una con su fundamento. Decidí recién después de consultar a la cátedra o institución afectada. La cuenta se va cuando se decide la última.',
  reviewReason: 'Motivo y a quién se consultó',
  reviewErase: 'Borrar todo, también lo compartido',
  reviewPseudonymize: 'Seudonimizar y conservar hasta la retención de las tareas',
  resultsTitle: 'Resultados',
  tasksTitle: 'Tareas externas',
  systems: { ...EN.systems, research_copies: 'Copias de investigación', mailbox: 'Casilla de correo', backups: 'Backups', server_logs: 'Logs del servidor', ai_provider: 'Proveedor de IA', payment_processor: 'Procesador de pagos', ai_purchases: 'Revisión: compras de saldo de IA', conversions_in_flight: 'Conversiones en envío', third_party_attempts: 'Revisión: entregas de otros alumnos', attempts_in_other_assignments: 'Revisión: entregas propias en otros exámenes', feedback_same_email: 'Revisión: comentarios con la dirección', research_form_same_email: 'Revisión: formularios de investigación', conversion_identity_conflict: 'Revisión: conversiones por dirección' },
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
  pendingTasks: '{count} tareas abiertas',
  late: { acknowledgement: 'constancia vencida', answer: 'respuesta vencida', review: 'revisión vencida', tasks: 'tareas vencidas' },
  delays: { acknowledgement: 'constancia enviada fuera de término', answer: 'respuesta enviada fuera de término' },
  uncertain: 'paso de supresión sin confirmar',
  pagePrev: 'Anterior',
  pageNext: 'Siguiente',
  pageRange: '{from}–{to} de {total}',
  subject: 'Dirección indicada como la de la cuenta',
  ackDue: 'Constancia vence',
  answerDue: 'Respuesta vence',
  reviewDue: 'Revisión vence',
  authTime: 'Hora del ingreso con Google',
  linkTitle: 'Vincular la cuenta',
  linkBody: 'Cuando la solicitud no nombró una cuenta, o la cuenta apareció después. La dirección de la cuenta tiene que coincidir con la que nombró la solicitud.',
  linkSubmit: 'Vincular',
  noAccountTitle: 'No se encontró cuenta',
  noAccountBody: 'Abre una tarea por cada sistema que todavía pueda tener datos de la persona. Cerrá cada una con lo que revisaste, registrá la respuesta y cerrá como «sin cuenta».',
  noAccountSubmit: 'Investigar sin cuenta',
  decisions: { erase: 'Borrar', keep: 'Conservar', pseudonymize: 'Seudonimizar la cuenta y conservar los exámenes', scrub: 'Quitar los eventos' },
  basisLabel: 'Fundamento',
  bases: {
    same_person_confirmed: 'Misma persona, confirmado', different_person: 'Otra persona', academic_record: 'Registro académico de otras personas',
    legal_obligation: 'Obligación legal', third_party_rights: 'Derechos de otras personas', no_evidence: 'Sin evidencia en ningún sentido', other: 'Otro (explicalo en la nota)',
  },
  reviewNote: 'Nota (se borra al cerrar)',
  reviewSubmit: 'Registrar la decisión',
  reviewDecided: 'Decidido',
  evidenceLabel: 'Evidencia',
  evidence: {
    provider_confirmation: 'Confirmación del proveedor', system_check: 'Revisado en el sistema', records_checked: 'Registros revisados', message_sent: 'Mensaje enviado',
    decision_recorded: 'Decisión registrada', system_not_used: 'El sistema no se usa', no_data_found: 'No hay datos de la persona', outside_scope: 'Fuera del pedido',
  },
  taskNoteHint: 'Al menos diez caracteres: qué se revisó, cuándo y la respuesta.',
  deliveryTitle: 'Constancia y respuesta',
  deliveryHint: 'Registrá cada una recién después de enviarla, con la hora en que salió. Desde acá no se envía nada.',
  deliveryReceipt: 'Constancia enviada',
  deliveryAnswer: 'Respuesta enviada',
  deliveryBoth: 'Un solo mensaje: constancia y respuesta',
  deliveryCode: 'Código que llevaba ese mensaje',
  deliveryAt: 'Enviada el',
  deliveryChannel: 'Por',
  deliveryChannels: { email: 'Email', profile: 'Perfil', form: 'Formulario', post: 'Correo postal', other: 'Otro' },
  deliveryRecorded: 'registrada',
  closeCode: 'Resultado',
  closingCodes: {
    done: 'Resuelta', no_account: 'Sin cuenta', unverified: 'Identidad no verificada', duplicate: 'Duplicada',
    withdrawn_by_requester: 'Desistida por la persona', out_of_scope: 'Fuera de la ley aplicable', other: 'Otro',
  },
  closeHint: 'Necesita la respuesta registrada. Una supresión además necesita todas las tareas cerradas y, una vez restringida, solo puede cerrarse como resuelta.',
  closeSubmit: 'Cerrar la solicitud',
  closedAs: 'Cerrada como',
  itemsTitle: 'Elegí cada elemento que sea de esta persona',
  itemsHint: 'Solo se quitan los elegidos; el resto queda, incluido lo que llegue mientras tanto. Para quitar hace falta el fundamento «Misma persona, confirmado».',
  itemsNone: 'No queda nada para elegir: conservá.',
  itemsErased: '{count} quitados',
  itemReasons: { address_only: 'solo coincide la dirección', names_another_account: 'nombra otra cuenta', identifiers_disagree: 'sus identificadores no coinciden entre sí' },
  restored: 'recuperada del registro externo',
  restoredRequest: 'Esta solicitud se recuperó del registro externo después de restaurar un backup. Revisá fechas, contacto y tareas: la copia de la base los había perdido.',
  executionUncertain: 'El registro externo anunció un paso que esta base quizás nunca terminó. Revisá la cuenta y repetí el paso si falta.',
  registerDown: 'El registro externo no responde desde {date}. Las restricciones se aplican y no se borra nada más hasta que responda: las supresiones ordenadas terminan solas en ese momento. Avisá a quien administra el servidor.',
  registerProblem: 'La última comparación con el registro externo encontró un problema ({problem}). Un backup restaurado podría no repetir las supresiones: avisá a quien administra el servidor.',
  executionOrdered: 'Supresión ordenada el {date}. No corrió porque el registro externo no respondió; termina sola cuando responda.',
  ledger: { recorded: 'Anotada en el registro externo: un backup restaurado la repetiría.', unconfirmed: 'El registro externo anunció este paso y todavía no lo confirmó. Se reintenta solo.', missing: 'El registro externo no tiene este paso. Un backup restaurado podría traer los datos de vuelta: avisá a quien administra el servidor.', none: '' },
  errors: {
    erasure_in_progress: 'Hay una supresión de esta cuenta en curso.',
    invalid_transition: 'La solicitud no puede pasar a ese estado desde el actual.',
    not_in_review: 'La solicitud no está esperando una revisión.',
    tasks_pending: 'La solicitud todavía tiene tareas abiertas.',
    receipt_missing: 'Registrá la constancia, con el código que llevaba, antes de cerrar. Un mismo mensaje puede ser las dos cosas.',
    answer_missing: 'Registrá la respuesta enviada a la persona antes de cerrar.',
    answer_before_action: 'La respuesta registrada se envió antes de que terminara la supresión. Enviá y registrá una posterior.',
    sends_unsettled: 'Una conversión que se estaba enviando todavía no tiene resultado, o falta terminar una suscripción en el proveedor de pagos. Esperá y volvé a intentar.',
    task_changed: 'La tarea cambió desde que la abriste. Volvé a abrir la solicitud y leela.',
    items_changed: 'Algunos de los elementos elegidos ya no están. Volvé a abrir la solicitud y elegí.',
    review_decided: 'Esa revisión ya se decidió.',
    review_pending: 'Faltan decisiones sobre datos compartidos con otras personas.',
    request_closed: 'La solicitud está cerrada.',
    erasure_already_open: 'Ya hay una supresión abierta de esta cuenta.',
    identity_conflict: 'La cuenta y la dirección nombran cuentas distintas.',
    account_already_linked: 'La solicitud ya nombra una cuenta.',
    ledger_unavailable: 'El registro externo no respondió, así que no se borró nada. Una supresión que ordenaste termina sola cuando responda; la decisión de una revisión hay que repetirla.',
    register_pending: 'El registro externo todavía no tiene el último paso. Se reintenta cada minuto: cerrá la solicitud cuando lo tenga.',
    service_held: 'El servicio está en espera hasta comparar el registro externo con la base.',
    date_future: 'La fecha no puede ser futura.',
    date_before: 'La fecha no puede ser anterior a la llegada de la solicitud.',
    date_invalid: 'Esa fecha no es posible: no puede ser futura ni anterior a la llegada de la solicitud.',
  },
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
  pendingTasks: '{count} tarefas abertas',
  late: { acknowledgement: 'comprovante vencido', answer: 'resposta vencida', review: 'revisão vencida', tasks: 'tarefas vencidas' },
  delays: { acknowledgement: 'comprovante enviado fora do prazo', answer: 'resposta enviada fora do prazo' },
  uncertain: 'etapa de exclusão sem confirmação',
  pagePrev: 'Anterior',
  pageNext: 'Próxima',
  pageRange: '{from}–{to} de {total}',
  subject: 'Endereço indicado como o da conta',
  ackDue: 'Comprovante vence',
  answerDue: 'Resposta vence',
  reviewDue: 'Revisão vence',
  authTime: 'Hora do acesso com o Google',
  linkTitle: 'Vincular a conta',
  linkBody: 'Quando a solicitação não indicou uma conta, ou a conta apareceu depois. O endereço da conta precisa coincidir com o indicado na solicitação.',
  linkSubmit: 'Vincular',
  noAccountTitle: 'Nenhuma conta encontrada',
  noAccountBody: 'Abre uma tarefa para cada sistema que ainda possa ter dados da pessoa. Encerre cada uma com o que foi verificado, registre a resposta e encerre como “sem conta”.',
  noAccountSubmit: 'Investigar sem conta',
  decisions: { erase: 'Apagar', keep: 'Manter', pseudonymize: 'Pseudonimizar a conta e manter as provas', scrub: 'Remover os eventos' },
  basisLabel: 'Fundamento',
  bases: {
    same_person_confirmed: 'Mesma pessoa, confirmado', different_person: 'Outra pessoa', academic_record: 'Registro acadêmico de outras pessoas',
    legal_obligation: 'Obrigação legal', third_party_rights: 'Direitos de outras pessoas', no_evidence: 'Sem evidência em nenhum sentido', other: 'Outro (explique na nota)',
  },
  reviewNote: 'Nota (apagada ao encerrar)',
  reviewSubmit: 'Registrar a decisão',
  reviewDecided: 'Decidido',
  evidenceLabel: 'Evidência',
  evidence: {
    provider_confirmation: 'Confirmação do fornecedor', system_check: 'Verificado no sistema', records_checked: 'Registros revisados', message_sent: 'Mensagem enviada',
    decision_recorded: 'Decisão registrada', system_not_used: 'O sistema não é usado', no_data_found: 'Nenhum dado da pessoa', outside_scope: 'Fora do pedido',
  },
  taskNoteHint: 'Pelo menos dez caracteres: o que foi verificado, quando e a resposta.',
  deliveryTitle: 'Comprovante e resposta',
  deliveryHint: 'Registre cada um só depois de enviar, com a hora em que saiu. Nada é enviado daqui.',
  deliveryReceipt: 'Comprovante enviado',
  deliveryAnswer: 'Resposta enviada',
  deliveryBoth: 'Uma só mensagem: comprovante e resposta',
  deliveryCode: 'Código que essa mensagem levava',
  deliveryAt: 'Enviado em',
  deliveryChannel: 'Por',
  deliveryChannels: { email: 'E-mail', profile: 'Perfil', form: 'Formulário', post: 'Correio', other: 'Outro' },
  deliveryRecorded: 'registrado',
  closeCode: 'Resultado',
  closingCodes: {
    done: 'Resolvida', no_account: 'Sem conta', unverified: 'Identidade não verificada', duplicate: 'Duplicada',
    withdrawn_by_requester: 'Desistência da pessoa', out_of_scope: 'Fora da lei aplicável', other: 'Outro',
  },
  closeHint: 'Precisa da resposta registrada. Uma exclusão também precisa de todas as tarefas encerradas e, depois de restrita, só pode ser encerrada como resolvida.',
  closeSubmit: 'Encerrar a solicitação',
  closedAs: 'Encerrada como',
  categories: { ...EN.categories, subscriptions: 'Assinaturas ativas', payments: 'Pagamentos registrados', feedback_same_email_other_account: 'Comentários de outras contas com este endereço' },
  actions: { ...EN.actions, end: 'encerrada no provedor', unlink: 'mantido sem a pessoa', keep: 'mantido', absent: 'já não estava' },
  warnings: { ...EN.warnings, subscription_ends_now: 'A assinatura é encerrada no provedor de pagamentos na hora, sem reembolso automático.' },
  itemsTitle: 'Escolha cada elemento que seja desta pessoa',
  itemsHint: 'Só os escolhidos são removidos; o resto fica, inclusive o que chegar enquanto isso. Para remover é preciso o fundamento “Mesma pessoa, confirmado”.',
  itemsNone: 'Não há mais nada para escolher: mantenha.',
  itemsErased: '{count} removidos',
  itemReasons: { address_only: 'só o endereço coincide', names_another_account: 'indica outra conta', identifiers_disagree: 'seus identificadores não coincidem entre si' },
  restored: 'recuperada do registro externo',
  restoredRequest: 'Esta solicitação foi recuperada do registro externo depois de restaurar um backup. Confira datas, contato e tarefas: a cópia do banco os havia perdido.',
  executionUncertain: 'O registro externo anunciou uma etapa que este banco talvez nunca tenha terminado. Confira a conta e repita a etapa se faltar.',
  registerDown: 'O registro externo não responde desde {date}. As restrições se aplicam e nada mais é apagado até que responda: as exclusões ordenadas terminam sozinhas nesse momento. Avise quem administra o servidor.',
  registerProblem: 'A última comparação com o registro externo encontrou um problema ({problem}). Um backup restaurado poderia não repetir as exclusões: avise quem administra o servidor.',
  executionOrdered: 'Exclusão ordenada em {date}. Não rodou porque o registro externo não respondeu; termina sozinha quando ele responder.',
  ledger: { recorded: 'Anotada no registro externo: um backup restaurado a repetiria.', unconfirmed: 'O registro externo anunciou esta etapa e ainda não a confirmou. A tentativa se repete sozinha.', missing: 'O registro externo não tem esta etapa. Um backup restaurado poderia trazer os dados de volta: avise quem administra o servidor.', none: '' },
  errors: {
    erasure_in_progress: 'Há uma exclusão desta conta em andamento.',
    invalid_transition: 'A solicitação não pode passar a esse estado a partir do atual.',
    not_in_review: 'A solicitação não está aguardando revisão.',
    tasks_pending: 'A solicitação ainda tem tarefas abertas.',
    receipt_missing: 'Registre o comprovante, com o código que levava, antes de encerrar. Uma mesma mensagem pode ser as duas coisas.',
    answer_missing: 'Registre a resposta enviada à pessoa antes de encerrar.',
    answer_before_action: 'A resposta registrada foi enviada antes de a exclusão terminar. Envie e registre uma posterior.',
    sends_unsettled: 'Uma conversão que estava sendo enviada ainda não tem resultado, ou falta encerrar uma assinatura no provedor de pagamentos. Espere e tente de novo.',
    task_changed: 'A tarefa mudou desde que você a abriu. Abra a solicitação de novo e leia.',
    items_changed: 'Alguns dos elementos escolhidos não estão mais lá. Abra a solicitação de novo e escolha.',
    review_decided: 'Essa revisão já foi decidida.',
    review_pending: 'Faltam decisões sobre dados compartilhados com outras pessoas.',
    request_closed: 'A solicitação está encerrada.',
    erasure_already_open: 'Já há uma exclusão aberta desta conta.',
    identity_conflict: 'A conta e o endereço indicam contas diferentes.',
    account_already_linked: 'A solicitação já indica uma conta.',
    ledger_unavailable: 'O registro externo não respondeu, então nada foi apagado. Uma exclusão que você ordenou termina sozinha quando ele responder; a decisão de uma revisão precisa ser repetida.',
    register_pending: 'O registro externo ainda não tem a última etapa. A tentativa se repete a cada minuto: encerre a solicitação quando ele a tiver.',
    service_held: 'O serviço está em espera até comparar o registro externo com o banco.',
    date_future: 'A data não pode ser futura.',
    date_before: 'A data não pode ser anterior à chegada da solicitação.',
    date_invalid: 'Essa data não é possível: não pode ser futura nem anterior à chegada da solicitação.',
  },
};

const BY_LOCALE: Record<string, PrivacyCopy> = { en: EN, es: ES, pt: PT };

export function privacyCopy(locale: string = i18n.locale): PrivacyCopy {
  return BY_LOCALE[locale.split('-')[0]?.toLowerCase() ?? 'en'] ?? EN;
}

const DATE_FIELDS = ['received_at', 'due_at', 'receipt_sent_at', 'answered_at', 'at'];

export function privacyErrorText(e: unknown, copy: PrivacyCopy = privacyCopy()): string {
  if (!(e instanceof ApiError)) return adminErrorText(e);
  if (e.code === 'validation_error' && DATE_FIELDS.some((f) => e.details[f])) return copy.errors.date_invalid;
  return copy.errors[e.code] ?? adminErrorText(e);
}

export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}
