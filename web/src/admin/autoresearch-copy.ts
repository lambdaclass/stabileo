import type {
  AutoresearchProviderId,
  AutoresearchRunStatus,
  AutoresearchSubmissionCategory,
  AutoresearchSubmissionStatus,
} from '../lib/api/admin';

export interface AutoresearchAdminCopy {
  title: string;
  lede: string;
  refresh: string;
  killSwitchTitle: string;
  killSwitchOn: string;
  killSwitchOff: string;
  killSwitchHelp: string;
  kpiSpendToday: string;
  kpiSpendTotal: string;
  kpiGpuToday: string;
  kpiProved: string;
  kpiQueue: string;
  keysHeading: string;
  keysIntro: string;
  keySourceDb: string;
  keySourceEnv: string;
  keySourceNone: string;
  keyPlaceholder: string;
  keySave: string;
  keyRotate: string;
  keyClear: string;
  keyTest: string;
  keyTesting: string;
  keyUpdated: string;
  providers: Record<AutoresearchProviderId, { name: string; desc: string }>;
  configHeading: string;
  configIntro: string;
  defaultPreset: string;
  defaultProblem: string;
  modelOverride: string;
  modelOverridePlaceholder: string;
  baseUrlOverride: string;
  baseUrlOverridePlaceholder: string;
  maxUsdRun: string;
  maxUsdDay: string;
  maxGpuMinDay: string;
  maxAttempts: string;
  rounds: string;
  samplesPerRound: string;
  leanTimeout: string;
  forwardHfToken: string;
  forwardHfHelp: string;
  saveConfig: string;
  saving: string;
  saved: string;
  launchHeading: string;
  launchIntro: string;
  launchPreset: string;
  launchProblem: string;
  launchDryRun: string;
  launchDryRunHelp: string;
  launchButton: string;
  launchDisabledHint: string;
  launchMissingKey: string;
  workerHeading: string;
  workerIntro: string;
  workerGenerate: string;
  workerRotate: string;
  workerRevoke: string;
  workerCopy: string;
  workerCopied: string;
  workerOnceNotice: string;
  workerDismiss: string;
  workerCmdLabel: string;
  cliCmdLabel: string;
  runsHeading: string;
  runsEmpty: string;
  runsFilterAll: string;
  colStatus: string;
  colPreset: string;
  colProblem: string;
  colSpend: string;
  colGpu: string;
  colAttempts: string;
  colOutcome: string;
  colBy: string;
  colWhen: string;
  colAction: string;
  cancelRun: string;
  dryRunTag: string;
  provedTag: string;
  statuses: Record<AutoresearchRunStatus, string>;
  prev: string;
  next: string;
  autoRefreshLabel: string;
  autoRefreshOff: string;
  fleetHeading: string;
  fleetEmpty: string;
  fleetOnline: string;
  fleetStale: string;
  fleetSlots: string;
  fleetClaims: string;
  fleetSeenAgo: string;
  queueBoardHeading: string;
  queueActiveLane: string;
  queuePendingLane: string;
  queueActiveEmpty: string;
  queuePendingEmpty: string;
  queueBatchBtn: string;
  queueBatchRunning: string;
  queueBatchResult: string;
  queuePriorityLabel: string;
  queueWorkersLabel: string;
  queueRetriesLabel: string;
  queueNotesLabel: string;
  queueNotesPlaceholder: string;
  priorityUp: string;
  priorityDown: string;
  requeueRun: string;
  viewProof: string;
  gpuWorkerCmdLabel: string;
  chartsSpendTitle: string;
  chartsModelsTitle: string;
  chartsNoData: string;
  chartsLegendUsd: string;
  chartsLegendProved: string;
  chartsColPreset: string;
  chartsColRuns: string;
  chartsColProved: string;
  chartsColUsd: string;
  chartsColCostPerProof: string;
  proofModalTitle: string;
  proofCopy: string;
  proofCopied: string;
  proofClose: string;
  proofAxioms: string;
  proofZeroSorry: string;
  proofUnavailable: string;
  kpiPendingSubmissions: string;
  submissionsHeading: string;
  submissionsIntro: string;
  submissionsEmpty: string;
  submissionsFilterAll: string;
  submissionStatuses: Record<AutoresearchSubmissionStatus, string>;
  submissionCategories: Record<AutoresearchSubmissionCategory, string>;
  submissionInputsLabel: string;
  submissionExpectedLabel: string;
  submissionContactLabel: string;
  submissionNotesLabel: string;
  submissionNotesPlaceholder: string;
  submissionMarkTriaged: string;
  submissionMarkResolved: string;
  submissionDismiss: string;
  submissionPromoteBtn: string;
  submissionPromoteProblem: string;
  submissionPromotePreset: string;
  submissionPromotedToast: string;
  submissionLinkedRun: string;
  auditSubmissionTriage: string;
  auditSubmissionPromote: string;
}

const EN: AutoresearchAdminCopy = {
  title: 'Autoresearch',
  lede: 'Manage encrypted OpenRouter and Vast.ai API keys, hard USD/GPU spend guardrails, the master ON/OFF kill switch, and queued Lean 4 prover runs.',
  refresh: 'Refresh',
  killSwitchTitle: 'Master prover loop kill switch',
  killSwitchOn: 'ON',
  killSwitchOff: 'OFF',
  killSwitchHelp: 'Default OFF. Turning this switch OFF stops workers from claiming paid jobs, signals active workers to halt and tear down Vast.ai GPUs, and cancels queued runs.',
  kpiSpendToday: 'Spend today (UTC)',
  kpiSpendTotal: 'All-time spend',
  kpiGpuToday: 'GPU min today',
  kpiProved: 'Proved runs / attempts',
  kpiQueue: 'Queued / running',
  keysHeading: 'Provider API keys (AES-256-GCM encrypted at rest)',
  keysIntro: 'Write-only vault stored encrypted in PostgreSQL. Plaintext keys are never sent back to the browser or written to audit logs. Workers receive only the single key required for the run they claim.',
  keySourceDb: 'Saved in vault',
  keySourceEnv: 'From server env',
  keySourceNone: 'Not configured',
  keyPlaceholder: 'Paste API key to save or rotate…',
  keySave: 'Save key',
  keyRotate: 'Rotate key',
  keyClear: 'Clear',
  keyTest: 'Test connection',
  keyTesting: 'Testing…',
  keyUpdated: 'Updated {when} by {who}',
  providers: {
    openrouter_api_key: {
      name: 'OpenRouter',
      desc: 'Per-token LLM proving (Qwen3 Coder, DeepSeek V3) with zero idle GPU billing.',
    },
    vast_api_key: {
      name: 'Vast.ai',
      desc: 'Ephemeral vLLM GPUs for Goedel-Prover-V3-FP8 (27B), Goedel-Prover-V2-8B, and LoopedQwen.',
    },
    hf_token: {
      name: 'HuggingFace (optional)',
      desc: 'Only forwarded to third-party Vast.ai containers when the opt-in switch below is ON.',
    },
    openai_compat_api_key: {
      name: 'OpenAI-compatible endpoint (optional)',
      desc: 'Bearer key for a self-hosted local or remote vLLM / MLX server (local-openai).',
    },
  },
  configHeading: 'Defaults & spend circuit breakers',
  configIntro: 'Applied as defaults for newly queued runs and enforced before every API call or GPU rental.',
  defaultPreset: 'Default preset',
  defaultProblem: 'Default problem',
  modelOverride: 'Model override (optional)',
  modelOverridePlaceholder: 'Leave blank for preset default',
  baseUrlOverride: 'Base URL override (optional)',
  baseUrlOverridePlaceholder: 'https://… or http://127.0.0.1:8000/v1',
  maxUsdRun: 'Max USD / run',
  maxUsdDay: 'Max USD / day',
  maxGpuMinDay: 'Max GPU min / day',
  maxAttempts: 'Max attempts / problem',
  rounds: 'Repair rounds',
  samplesPerRound: 'Samples / round',
  leanTimeout: 'Lean timeout (s)',
  forwardHfToken: 'Forward HF_TOKEN to Vast.ai GPU containers',
  forwardHfHelp: 'Off by default. Enable only when pulling gated HuggingFace weights onto third-party Vast.ai hosts.',
  saveConfig: 'Save guardrails',
  saving: 'Saving…',
  saved: 'Saved.',
  launchHeading: 'Queue a prover run',
  launchIntro: 'Enqueue a job for your connected Lean 4 worker using the vault keys and guardrails above.',
  launchPreset: 'Preset',
  launchProblem: 'Open problem',
  launchDryRun: 'Dry run ($0 spent, validates wiring only)',
  launchDryRunHelp: 'Dry runs are allowed even while the master switch is OFF and receive no API keys.',
  launchButton: 'Queue run',
  launchDisabledHint: 'Turn the master kill switch ON above (or select Dry run) to enqueue a run.',
  launchMissingKey: 'Configure {env} in the vault above before queueing a live run with this preset.',
  workerHeading: 'How to run Autoresearch (Worker & CLI)',
  workerIntro: 'The Lean 4 + Mathlib compiler runs on any Lean-equipped machine or CI runner. Mint a one-time worker token here to pull Admin-queued runs automatically, or run the CLI directly with your own keys.',
  workerGenerate: 'Generate worker token',
  workerRotate: 'Rotate token',
  workerRevoke: 'Revoke',
  workerCopy: 'Copy',
  workerCopied: 'Copied',
  workerOnceNotice: 'Copy this token now — it is stored only as a SHA-256 hash and will never be shown again.',
  workerDismiss: 'Dismiss',
  workerCmdLabel: 'Connected worker (polls Admin queue):',
  cliCmdLabel: 'Standalone local CLI (bring-your-own env key):',
  runsHeading: 'Run ledger',
  runsEmpty: 'No Autoresearch runs recorded yet.',
  runsFilterAll: 'All',
  colStatus: 'Status',
  colPreset: 'Preset',
  colProblem: 'Problem',
  colSpend: 'Spend',
  colGpu: 'GPU min',
  colAttempts: 'Attempts',
  colOutcome: 'Outcome',
  colBy: 'Requested by',
  colWhen: 'Created',
  colAction: 'Action',
  cancelRun: 'Cancel',
  dryRunTag: 'dry run',
  provedTag: 'proved',
  statuses: {
    queued: 'Queued',
    running: 'Running',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  },
  prev: 'Previous',
  next: 'Next',
  autoRefreshLabel: 'Auto-refresh',
  autoRefreshOff: 'Off',
  fleetHeading: 'Connected Autoresearch workers',
  fleetEmpty: 'No workers have polled in the last 5 minutes. Start a Lean 4 worker below to claim jobs from the queue automatically.',
  fleetOnline: 'Online',
  fleetStale: 'Idle',
  fleetSlots: '{n}× slots',
  fleetClaims: '{n} claimed',
  fleetSeenAgo: '{s}s ago',
  queueBoardHeading: 'Live job queue',
  queueActiveLane: 'Running / claimed',
  queuePendingLane: 'Queued (next to claim)',
  queueActiveEmpty: 'No workers are currently executing a job.',
  queuePendingEmpty: 'Queue is empty. Enqueue a problem or batch below.',
  queueBatchBtn: 'Queue all unsolved (OP-01..OP-12)',
  queueBatchRunning: 'Queueing batch…',
  queueBatchResult: 'Queued {enqueued} job(s) ({skipped} already active or proved)',
  queuePriorityLabel: 'Priority (-10..100)',
  queueWorkersLabel: 'Parallel workers (1..8)',
  queueRetriesLabel: 'Auto-retries on lease loss (0..5)',
  queueNotesLabel: 'Note (optional)',
  queueNotesPlaceholder: 'e.g. Overnight Goedel-V3 4× sweep',
  priorityUp: 'Raise priority',
  priorityDown: 'Lower priority',
  requeueRun: 'Requeue',
  viewProof: 'View proof',
  gpuWorkerCmdLabel: 'Vast.ai GPU worker (claims Vast + local-openai jobs):',
  chartsSpendTitle: 'Daily spend & proofs (14d UTC)',
  chartsModelsTitle: 'Model cost-effectiveness',
  chartsNoData: 'No completed live runs yet.',
  chartsLegendUsd: 'Daily spend (USD)',
  chartsLegendProved: 'Day with >=1 verified proof',
  chartsColPreset: 'Preset',
  chartsColRuns: 'Runs',
  chartsColProved: 'Proved',
  chartsColUsd: 'Spend',
  chartsColCostPerProof: '$ / proof',
  proofModalTitle: 'Verified Lean 4 Proof',
  proofCopy: 'Copy Lean proof',
  proofCopied: 'Copied proof',
  proofClose: 'Close',
  proofAxioms: 'Verified axioms',
  proofZeroSorry: '0 sorry · kernel checked',
  proofUnavailable: 'Proof source was not uploaded for this run.',
  kpiPendingSubmissions: 'Pending engineer reports',
  submissionsHeading: 'Engineer reports & audit requests',
  submissionsIntro: 'Community building-code clauses, solver disagreements, committee replies, and open problems submitted from /autoresearch.',
  submissionsEmpty: 'No community reports match this filter.',
  submissionsFilterAll: 'All',
  submissionStatuses: {
    pending: 'Pending',
    triaged: 'Triaged',
    queued: 'Queued',
    resolved: 'Resolved',
    dismissed: 'Dismissed',
  },
  submissionCategories: {
    code_clause: 'Building code clause',
    solver_disagreement: 'Solver disagreement',
    open_problem: 'Open mechanics problem',
    committee_reply: 'Committee reply',
  },
  submissionInputsLabel: 'Inputs / worked numbers',
  submissionExpectedLabel: 'Expected vs. observed',
  submissionContactLabel: 'Reply email',
  submissionNotesLabel: 'Triage note',
  submissionNotesPlaceholder: 'Optional internal triage note…',
  submissionMarkTriaged: 'Mark triaged',
  submissionMarkResolved: 'Resolve',
  submissionDismiss: 'Dismiss',
  submissionPromoteBtn: 'Promote to prover queue',
  submissionPromoteProblem: 'Problem',
  submissionPromotePreset: 'Preset',
  submissionPromotedToast: 'Promoted to prover queue ({problem})',
  submissionLinkedRun: 'Linked run: {problem} ({status})',
  auditSubmissionTriage: 'Triaged community report ({category}) -> {status}',
  auditSubmissionPromote: 'Promoted community report ({category}) to {preset} on {problem}',
};

const ES: AutoresearchAdminCopy = {
  title: 'Autoresearch',
  lede: 'Administra claves cifradas de OpenRouter y Vast.ai, límites duros de gasto en USD/GPU, el interruptor general ON/OFF y la cola de ejecuciones de Lean 4.',
  refresh: 'Actualizar',
  killSwitchTitle: 'Interruptor general del loop de demostración',
  killSwitchOn: 'ACTIVO',
  killSwitchOff: 'APAGADO',
  killSwitchHelp: 'Apagado por defecto. Al apagarlo los workers dejan de tomar trabajos pagos, los workers activos detienen y destruyen GPUs de Vast.ai, y se cancelan los trabajos en cola.',
  kpiSpendToday: 'Gasto hoy (UTC)',
  kpiSpendTotal: 'Gasto acumulado',
  kpiGpuToday: 'Minutos GPU hoy',
  kpiProved: 'Demostrados / intentos',
  kpiQueue: 'En cola / ejecutando',
  keysHeading: 'Claves API de proveedores (cifradas AES-256-GCM)',
  keysIntro: 'Bóveda de solo escritura cifrada en PostgreSQL. Las claves nunca regresan al navegador ni aparecen en auditoría. Cada worker recibe únicamente la clave necesaria para la corrida que toma.',
  keySourceDb: 'Guardada en bóveda',
  keySourceEnv: 'Desde entorno del servidor',
  keySourceNone: 'Sin configurar',
  keyPlaceholder: 'Pegá la clave API para guardar o rotar…',
  keySave: 'Guardar clave',
  keyRotate: 'Rotar clave',
  keyClear: 'Borrar',
  keyTest: 'Probar conexión',
  keyTesting: 'Probando…',
  keyUpdated: 'Actualizada {when} por {who}',
  providers: {
    openrouter_api_key: {
      name: 'OpenRouter',
      desc: 'Demostración por token (Qwen3 Coder, DeepSeek V3) sin costo de GPU ociosa.',
    },
    vast_api_key: {
      name: 'Vast.ai',
      desc: 'GPUs efímeras con vLLM para Goedel-Prover-V3-FP8 (27B), Goedel-Prover-V2-8B y LoopedQwen.',
    },
    hf_token: {
      name: 'HuggingFace (opcional)',
      desc: 'Solo se reenvía a contenedores de Vast.ai si activás la opción explícita de abajo.',
    },
    openai_compat_api_key: {
      name: 'Endpoint compatible con OpenAI (opcional)',
      desc: 'Token Bearer para un servidor propio vLLM / MLX (local-openai).',
    },
  },
  configHeading: 'Valores por defecto y límites de gasto',
  configIntro: 'Se aplican como defaults a nuevas corridas y se verifican antes de cada llamada API o alquiler de GPU.',
  defaultPreset: 'Preset por defecto',
  defaultProblem: 'Problema por defecto',
  modelOverride: 'Modelo personalizado (opcional)',
  modelOverridePlaceholder: 'Dejar vacío para usar el preset',
  baseUrlOverride: 'URL base personalizada (opcional)',
  baseUrlOverridePlaceholder: 'https://… o http://127.0.0.1:8000/v1',
  maxUsdRun: 'Máx. USD / corrida',
  maxUsdDay: 'Máx. USD / día',
  maxGpuMinDay: 'Máx. min GPU / día',
  maxAttempts: 'Máx. intentos / problema',
  rounds: 'Rondas de reparación',
  samplesPerRound: 'Muestras / ronda',
  leanTimeout: 'Timeout Lean (s)',
  forwardHfToken: 'Reenviar HF_TOKEN a contenedores Vast.ai',
  forwardHfHelp: 'Apagado por defecto. Activar solo para descargar pesos protegidos de HuggingFace en hosts de terceros.',
  saveConfig: 'Guardar límites',
  saving: 'Guardando…',
  saved: 'Guardado.',
  launchHeading: 'Encolar una corrida',
  launchIntro: 'Encola un trabajo para tu worker Lean 4 conectado usando las claves y límites configurados arriba.',
  launchPreset: 'Preset',
  launchProblem: 'Problema abierto',
  launchDryRun: 'Dry run ($0 gastado, solo valida configuración)',
  launchDryRunHelp: 'Los dry runs funcionan incluso con el interruptor apagado y no reciben claves API.',
  launchButton: 'Encolar corrida',
  launchDisabledHint: 'Activá el interruptor general arriba (o marcá Dry run) para encolar una corrida.',
  launchMissingKey: 'Configurá {env} en la bóveda arriba antes de encolar una corrida real con este preset.',
  workerHeading: 'Cómo ejecutar Autoresearch (Worker y CLI)',
  workerIntro: 'El compilador Lean 4 + Mathlib corre en cualquier máquina con Lean o runner CI. Generá un token de worker acá para consumir la cola del Admin automáticamente, o corré el CLI localmente con tus propias claves.',
  workerGenerate: 'Generar token de worker',
  workerRotate: 'Rotar token',
  workerRevoke: 'Revocar',
  workerCopy: 'Copiar',
  workerCopied: 'Copiado',
  workerOnceNotice: 'Copiá este token ahora — solo se guarda su hash SHA-256 y no volverá a mostrarse.',
  workerDismiss: 'Ocultar',
  workerCmdLabel: 'Worker conectado (consume la cola del Admin):',
  cliCmdLabel: 'CLI local independiente (con clave propia en env):',
  runsHeading: 'Registro de corridas',
  runsEmpty: 'Todavía no hay corridas de Autoresearch registradas.',
  runsFilterAll: 'Todas',
  colStatus: 'Estado',
  colPreset: 'Preset',
  colProblem: 'Problema',
  colSpend: 'Gasto',
  colGpu: 'Min GPU',
  colAttempts: 'Intentos',
  colOutcome: 'Resultado',
  colBy: 'Solicitado por',
  colWhen: 'Creado',
  colAction: 'Acción',
  cancelRun: 'Cancelar',
  dryRunTag: 'dry run',
  provedTag: 'demostrado',
  statuses: {
    queued: 'En cola',
    running: 'Ejecutando',
    completed: 'Completada',
    failed: 'Fallida',
    cancelled: 'Cancelada',
  },
  prev: 'Anterior',
  next: 'Siguiente',
  autoRefreshLabel: 'Auto-actualizar',
  autoRefreshOff: 'Pausado',
  fleetHeading: 'Workers de Autoresearch conectados',
  fleetEmpty: 'Ningún worker consultó la cola en los últimos 5 minutos. Iniciá un worker Lean 4 abajo para tomar trabajos automáticamente.',
  fleetOnline: 'En línea',
  fleetStale: 'Inactivo',
  fleetSlots: '{n}× paralelos',
  fleetClaims: '{n} tomadas',
  fleetSeenAgo: 'hace {s}s',
  queueBoardHeading: 'Cola de trabajos en vivo',
  queueActiveLane: 'En ejecución / tomadas',
  queuePendingLane: 'En cola (próximas a tomar)',
  queueActiveEmpty: 'No hay workers ejecutando trabajos en este momento.',
  queuePendingEmpty: 'La cola está vacía. Encolá un problema o lote abajo.',
  queueBatchBtn: 'Encolar todos sin resolver (OP-01..OP-12)',
  queueBatchRunning: 'Encolando lote…',
  queueBatchResult: 'Se encolaron {enqueued} trabajo(s) ({skipped} ya activos o demostrados)',
  queuePriorityLabel: 'Prioridad (-10..100)',
  queueWorkersLabel: 'Workers paralelos (1..8)',
  queueRetriesLabel: 'Reintentos si cae el lease (0..5)',
  queueNotesLabel: 'Nota (opcional)',
  queueNotesPlaceholder: 'ej. Barrido nocturno Goedel-V3 4×',
  priorityUp: 'Subir prioridad',
  priorityDown: 'Bajar prioridad',
  requeueRun: 'Reencolar',
  viewProof: 'Ver prueba',
  gpuWorkerCmdLabel: 'Worker GPU Vast.ai (toma trabajos Vast + local-openai):',
  chartsSpendTitle: 'Gasto diario y pruebas (14d UTC)',
  chartsModelsTitle: 'Costo-efectividad por modelo',
  chartsNoData: 'Todavía no hay corridas pagas completadas.',
  chartsLegendUsd: 'Gasto diario (USD)',
  chartsLegendProved: 'Día con >=1 prueba verificada',
  chartsColPreset: 'Preset',
  chartsColRuns: 'Corridas',
  chartsColProved: 'Probadas',
  chartsColUsd: 'Gasto',
  chartsColCostPerProof: '$ / prueba',
  proofModalTitle: 'Prueba Lean 4 verificada',
  proofCopy: 'Copiar prueba Lean',
  proofCopied: 'Prueba copiada',
  proofClose: 'Cerrar',
  proofAxioms: 'Axiomas verificados',
  proofZeroSorry: '0 sorry · verificado por kernel',
  proofUnavailable: 'No se subió el código fuente de la prueba para esta corrida.',
  kpiPendingSubmissions: 'Reportes pendientes',
  submissionsHeading: 'Reportes de ingenieros y solicitudes de auditoría',
  submissionsIntro: 'Cláusulas de reglamentos, diferencias entre programas, respuestas de comités y problemas abiertos enviados desde /autoresearch.',
  submissionsEmpty: 'No hay reportes comunitarios con este filtro.',
  submissionsFilterAll: 'Todos',
  submissionStatuses: {
    pending: 'Pendiente',
    triaged: 'Evaluado',
    queued: 'En cola',
    resolved: 'Resuelto',
    dismissed: 'Descartado',
  },
  submissionCategories: {
    code_clause: 'Cláusula de reglamento',
    solver_disagreement: 'Diferencia entre programas',
    open_problem: 'Problema abierto de mecánica',
    committee_reply: 'Respuesta de comité',
  },
  submissionInputsLabel: 'Datos / ejemplo numérico',
  submissionExpectedLabel: 'Esperado vs. observado',
  submissionContactLabel: 'Correo de respuesta',
  submissionNotesLabel: 'Nota de triaje',
  submissionNotesPlaceholder: 'Nota interna opcional…',
  submissionMarkTriaged: 'Marcar evaluado',
  submissionMarkResolved: 'Resolver',
  submissionDismiss: 'Descartar',
  submissionPromoteBtn: 'Promover a cola de pruebas',
  submissionPromoteProblem: 'Problema',
  submissionPromotePreset: 'Preset',
  submissionPromotedToast: 'Promovido a la cola ({problem})',
  submissionLinkedRun: 'Corrida vinculada: {problem} ({status})',
  auditSubmissionTriage: 'Evaluó reporte comunitario ({category}) -> {status}',
  auditSubmissionPromote: 'Promovió reporte comunitario ({category}) a {preset} en {problem}',
};

const PT: AutoresearchAdminCopy = {
  title: 'Autoresearch',
  lede: 'Gerencie chaves criptografadas da OpenRouter e Vast.ai, limites rígidos de gasto em USD/GPU, o interruptor geral ON/OFF e a fila de execuções Lean 4.',
  refresh: 'Atualizar',
  killSwitchTitle: 'Interruptor geral do loop de demonstração',
  killSwitchOn: 'ATIVO',
  killSwitchOff: 'DESLIGADO',
  killSwitchHelp: 'Desligado por padrão. Ao desligar, workers param de pegar tarefas pagas, workers ativos encerram GPUs Vast.ai e execuções na fila são canceladas.',
  kpiSpendToday: 'Gasto hoje (UTC)',
  kpiSpendTotal: 'Gasto total',
  kpiGpuToday: 'Min GPU hoje',
  kpiProved: 'Provados / tentativas',
  kpiQueue: 'Na fila / rodando',
  keysHeading: 'Chaves de API dos provedores (criptografia AES-256-GCM)',
  keysIntro: 'Cofre somente escrita criptografado no PostgreSQL. Chaves em texto puro nunca voltam ao navegador nem entram no log de auditoria. Cada worker recebe apenas a chave necessária para a execução que reivindica.',
  keySourceDb: 'Salva no cofre',
  keySourceEnv: 'Do ambiente do servidor',
  keySourceNone: 'Não configurada',
  keyPlaceholder: 'Cole a chave de API para salvar ou rotacionar…',
  keySave: 'Salvar chave',
  keyRotate: 'Rotacionar',
  keyClear: 'Remover',
  keyTest: 'Testar conexão',
  keyTesting: 'Testando…',
  keyUpdated: 'Atualizada {when} por {who}',
  providers: {
    openrouter_api_key: {
      name: 'OpenRouter',
      desc: 'Demonstração por token (Qwen3 Coder, DeepSeek V3) sem custo de GPU ociosa.',
    },
    vast_api_key: {
      name: 'Vast.ai',
      desc: 'GPUs efêmeras com vLLM para Goedel-Prover-V3-FP8 (27B), Goedel-Prover-V2-8B e LoopedQwen.',
    },
    hf_token: {
      name: 'HuggingFace (opcional)',
      desc: 'Encaminhado a contêineres Vast.ai somente quando a opção explícita abaixo está ligada.',
    },
    openai_compat_api_key: {
      name: 'Endpoint compatível com OpenAI (opcional)',
      desc: 'Chave Bearer para um servidor próprio vLLM / MLX (local-openai).',
    },
  },
  configHeading: 'Padrões e limites de gasto',
  configIntro: 'Aplicados como padrão para novas execuções e verificados antes de cada chamada API ou aluguel de GPU.',
  defaultPreset: 'Preset padrão',
  defaultProblem: 'Problema padrão',
  modelOverride: 'Modelo personalizado (opcional)',
  modelOverridePlaceholder: 'Deixe em branco para usar o preset',
  baseUrlOverride: 'URL base personalizada (opcional)',
  baseUrlOverridePlaceholder: 'https://… ou http://127.0.0.1:8000/v1',
  maxUsdRun: 'Máx. USD / execução',
  maxUsdDay: 'Máx. USD / dia',
  maxGpuMinDay: 'Máx. min GPU / dia',
  maxAttempts: 'Máx. tentativas / problema',
  rounds: 'Rodadas de reparo',
  samplesPerRound: 'Amostras / rodada',
  leanTimeout: 'Timeout Lean (s)',
  forwardHfToken: 'Encaminhar HF_TOKEN a contêineres Vast.ai',
  forwardHfHelp: 'Desligado por padrão. Ative somente para baixar pesos restritos do HuggingFace em hosts de terceiros.',
  saveConfig: 'Salvar limites',
  saving: 'Salvando…',
  saved: 'Salvo.',
  launchHeading: 'Enfileirar execução',
  launchIntro: 'Enfileire um trabalho para seu worker Lean 4 conectado usando as chaves e limites acima.',
  launchPreset: 'Preset',
  launchProblem: 'Problema aberto',
  launchDryRun: 'Dry run ($0 gasto, apenas valida configuração)',
  launchDryRunHelp: 'Dry runs funcionam mesmo com o interruptor desligado e não recebem chaves de API.',
  launchButton: 'Enfileirar',
  launchDisabledHint: 'Ligue o interruptor geral acima (ou marque Dry run) para enfileirar uma execução.',
  launchMissingKey: 'Configure {env} no cofre acima antes de enfileirar uma execução real com este preset.',
  workerHeading: 'Como executar o Autoresearch (Worker e CLI)',
  workerIntro: 'O compilador Lean 4 + Mathlib roda em qualquer máquina com Lean ou runner CI. Gere um token de worker aqui para consumir a fila do Admin automaticamente, ou rode o CLI localmente com suas próprias chaves.',
  workerGenerate: 'Gerar token de worker',
  workerRotate: 'Rotacionar token',
  workerRevoke: 'Revogar',
  workerCopy: 'Copiar',
  workerCopied: 'Copiado',
  workerOnceNotice: 'Copie este token agora — apenas o hash SHA-256 é armazenado e ele não será mostrado novamente.',
  workerDismiss: 'Fechar',
  workerCmdLabel: 'Worker conectado (consome a fila do Admin):',
  cliCmdLabel: 'CLI local independente (com sua própria chave no env):',
  runsHeading: 'Histórico de execuções',
  runsEmpty: 'Nenhuma execução do Autoresearch registrada ainda.',
  runsFilterAll: 'Todas',
  colStatus: 'Status',
  colPreset: 'Preset',
  colProblem: 'Problema',
  colSpend: 'Gasto',
  colGpu: 'Min GPU',
  colAttempts: 'Tentativas',
  colOutcome: 'Resultado',
  colBy: 'Solicitado por',
  colWhen: 'Criado em',
  colAction: 'Ação',
  cancelRun: 'Cancelar',
  dryRunTag: 'dry run',
  provedTag: 'provado',
  statuses: {
    queued: 'Na fila',
    running: 'Rodando',
    completed: 'Concluída',
    failed: 'Falhou',
    cancelled: 'Cancelada',
  },
  prev: 'Anterior',
  next: 'Próxima',
  autoRefreshLabel: 'Auto-atualizar',
  autoRefreshOff: 'Pausado',
  fleetHeading: 'Workers do Autoresearch conectados',
  fleetEmpty: 'Nenhum worker consultou a fila nos últimos 5 minutos. Inicie um worker Lean 4 abaixo para puxar trabalhos automaticamente.',
  fleetOnline: 'Online',
  fleetStale: 'Inativo',
  fleetSlots: '{n}× paralelos',
  fleetClaims: '{n} puxadas',
  fleetSeenAgo: 'há {s}s',
  queueBoardHeading: 'Fila de trabalhos ao vivo',
  queueActiveLane: 'Em execução / puxadas',
  queuePendingLane: 'Na fila (próximas a puxar)',
  queueActiveEmpty: 'Nenhum worker executando um trabalho agora.',
  queuePendingEmpty: 'A fila está vazia. Enfileire um problema ou lote abaixo.',
  queueBatchBtn: 'Enfileirar todos abertos (OP-01..OP-12)',
  queueBatchRunning: 'Enfileirando lote…',
  queueBatchResult: 'Enfileirados {enqueued} trabalho(s) ({skipped} já ativos ou provados)',
  queuePriorityLabel: 'Prioridade (-10..100)',
  queueWorkersLabel: 'Workers paralelos (1..8)',
  queueRetriesLabel: 'Retentativas automáticas (0..5)',
  queueNotesLabel: 'Nota (opcional)',
  queueNotesPlaceholder: 'ex. Varredura noturna Goedel-V3 4×',
  priorityUp: 'Aumentar prioridade',
  priorityDown: 'Reduzir prioridade',
  requeueRun: 'Reenfileirar',
  viewProof: 'Ver prova',
  gpuWorkerCmdLabel: 'Worker GPU Vast.ai (puxa trabalhos Vast + local-openai):',
  chartsSpendTitle: 'Gasto diário e provas (14d UTC)',
  chartsModelsTitle: 'Custo-benefício por modelo',
  chartsNoData: 'Nenhuma execução real concluída ainda.',
  chartsLegendUsd: 'Gasto diário (USD)',
  chartsLegendProved: 'Dia com >=1 prova verificada',
  chartsColPreset: 'Preset',
  chartsColRuns: 'Execuções',
  chartsColProved: 'Provadas',
  chartsColUsd: 'Gasto',
  chartsColCostPerProof: '$ / prova',
  proofModalTitle: 'Prova Lean 4 verificada',
  proofCopy: 'Copiar prova Lean',
  proofCopied: 'Prova copiada',
  proofClose: 'Fechar',
  proofAxioms: 'Axiomas verificados',
  proofZeroSorry: '0 sorry · checado pelo kernel',
  proofUnavailable: 'O código da prova não foi enviado para esta execução.',
  kpiPendingSubmissions: 'Relatos pendentes',
  submissionsHeading: 'Relatos de engenheiros e pedidos de auditoria',
  submissionsIntro: 'Cláusulas de normas, divergências entre programas, respostas de comitês e problemas abertos enviados via /autoresearch.',
  submissionsEmpty: 'Nenhum relato comunitário corresponde a este filtro.',
  submissionsFilterAll: 'Todos',
  submissionStatuses: {
    pending: 'Pendente',
    triaged: 'Triado',
    queued: 'Na fila',
    resolved: 'Resolvido',
    dismissed: 'Descartado',
  },
  submissionCategories: {
    code_clause: 'Cláusula de norma',
    solver_disagreement: 'Divergência entre programas',
    open_problem: 'Problema aberto de mecânica',
    committee_reply: 'Resposta de comitê',
  },
  submissionInputsLabel: 'Dados / exemplo numérico',
  submissionExpectedLabel: 'Esperado vs. observado',
  submissionContactLabel: 'E-mail de resposta',
  submissionNotesLabel: 'Nota de triagem',
  submissionNotesPlaceholder: 'Nota interna opcional…',
  submissionMarkTriaged: 'Marcar triado',
  submissionMarkResolved: 'Resolver',
  submissionDismiss: 'Descartar',
  submissionPromoteBtn: 'Promover para a fila',
  submissionPromoteProblem: 'Problema',
  submissionPromotePreset: 'Preset',
  submissionPromotedToast: 'Promovido para a fila ({problem})',
  submissionLinkedRun: 'Execução vinculada: {problem} ({status})',
  auditSubmissionTriage: 'Triou relato comunitário ({category}) -> {status}',
  auditSubmissionPromote: 'Promoveu relato comunitário ({category}) para {preset} em {problem}',
};

const BY_LOCALE: Record<string, AutoresearchAdminCopy> = { en: EN, es: ES, pt: PT };

export function autoresearchCopy(locale: string): AutoresearchAdminCopy {
  const base = locale.toLowerCase().split('-')[0];
  return BY_LOCALE[base] ?? EN;
}

export function fillCopy(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
