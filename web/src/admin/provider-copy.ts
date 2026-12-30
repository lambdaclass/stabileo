import type { AiProviderAlertKind } from '../lib/api/admin';

export interface ProviderCopy {
  lede: string;
  alerts: string;
  noAlerts: string;
  refresh: string;
  refreshing: string;
  updated: string;
  never: string;
  noKey: string;
  environments: Record<string, string>;
  states: Record<'waiting' | 'ok' | 'retrying' | 'stale' | 'not_connected', string>;
  statesHelp: Record<'waiting' | 'ok' | 'retrying' | 'stale' | 'not_connected', string>;
  left: string;
  leftHelp: string;
  ofLimit: string;
  noLimit: string;
  noLimitHelp: string;
  used: string;
  usedAll: string;
  reserve: string;
  reserveHelp: Record<'measured' | 'minimum', string>;
  resets: Record<'daily' | 'weekly' | 'monthly' | 'none', string>;
  renews: string;
  scopes: Record<string, string>;
  scopeNote: string;
  keyLimit: string;
  spent: Record<'day' | 'week' | 'month' | 'total', string>;
  spentHelp: string;
  byok: string;
  outlookIn: string;
  outlookBefore: string;
  outlookAfter: string;
  outlookUnknown: string;
  outlookNoData: string;
  outlookNoSpend: string;
  outlookOut: string;
  hours: string;
  days: string;
  inference: string;
  inferenceHelp: string;
  lastAnswer: string;
  noAnswer: string;
  noTraffic: string;
  finished: string;
  active: string;
  failures: string;
  noFailures: string;
  categories: Record<string, string>;
  recorded: string;
  recordedHelp: string;
  recordedDay: string;
  recordedMonth: string;
  recordedPending: string;
  recordedMissing: string;
  recordedRotated: string;
  rotated: string;
  expires: string;
  dailyTitle: string;
  dailyHelp: string;
  dailyEmpty: string;
  dailyTip: string;
  peerMissing: string;
  peerOld: string;
  account: string;
  accountHelp: string;
  accountUnavailable: string;
  accountUnavailableHelp: string;
  accountWatched: string;
  accountDeclared: Record<'enough' | 'low' | 'empty', string>;
  accountMeasured: string;
  accountReserve: string;
  first: Record<'limit' | 'balance', string>;
  acknowledge: string;
  acknowledged: string;
  since: string;
  delivery: Record<'pending' | 'sent' | 'failed' | 'off' | 'quiet', string>;
  escalated: string;
  sentence: Record<AiProviderAlertKind, string>;
  sentenceUsageOut: string;
  sentenceBalanceOut: string;
  sentenceBalanceDeclaredLow: string;
  sentenceBalanceDeclaredOut: string;
  sentenceStaleLong: string;
  kinds: Record<AiProviderAlertKind, string>;
  history: string;
  historyEmpty: string;
  coverage: string;
  coverageHelp: string;
  coverageAll: string;
  coverageMissing: string;
  coverageItems: Record<string, string>;
  coverageHow: Record<string, string>;
  setup: string;
  settings: string;
  settingsHelp: string;
  fields: Record<'levels' | 'reserve' | 'margin' | 'hours' | 'spike_micros' | 'spike_factor' | 'escalate' | 'sample' | 'language', string>;
  fieldsHelp: Record<'levels' | 'reserve' | 'margin' | 'hours' | 'spike_micros' | 'spike_factor' | 'escalate' | 'sample' | 'language', string>;
  operator: string;
  operatorHelp: string;
  operatorFields: Record<'recharge' | 'threshold' | 'balance' | 'payment_alerts' | 'responsible' | 'deputy', string>;
  recharge: Record<'unknown' | 'on' | 'off', string>;
  balance: Record<'unknown' | 'enough' | 'low' | 'empty', string>;
  confirmed: string;
  save: string;
  saved: string;
  invalid: string;
  channel: string;
  channelOff: string;
  channelOn: string;
  channelUndelivered: string;
  test: string;
  tested: string;
  testFailed: string;
  errors: Record<string, string>;
}

const EN: ProviderCopy = {
  lede: 'What Stabileo AI may still spend at OpenRouter, and who hears about it before it runs out.',
  alerts: 'Open alerts',
  noAlerts: 'Nothing at risk right now.',
  refresh: 'Refresh',
  refreshing: 'Reading…',
  updated: 'Read {ago}',
  never: 'Not read yet',
  noKey: 'This deployment has no OpenRouter key, so Stabileo AI is not offered here.',
  environments: { production: 'Production', staging: 'Staging', development: 'Development', test: 'Test' },
  states: { waiting: 'Waiting for a reading', ok: 'Reading up to date', retrying: 'Retrying', stale: 'Figures are old', not_connected: 'Not connected' },
  statesHelp: {
    waiting: 'OpenRouter has not been read yet. It is within a minute of the server starting.',
    ok: 'OpenRouter answered the last reading. That says the figures are current; whether it answers requests is shown under Requests.',
    retrying: 'The last reading failed and it is being tried again. The figures are from less than 15 minutes ago.',
    stale: 'OpenRouter could not be read for over 15 minutes. These are the last figures it gave. Requests still go out.',
    not_connected: 'Staging’s figures reach production over a read-only channel that has not been set up.',
  },
  left: 'left',
  leftHelp: 'Under the limit that would stop requests first. The account’s shared balance is a separate limit.',
  ofLimit: 'of {limit} {reset}',
  noLimit: 'No limit',
  noLimitHelp: 'OpenRouter reports no limit on this key. Only the account’s balance would stop it.',
  used: '{percent} % used',
  usedAll: 'Used up',
  reserve: 'Reserve {amount}',
  reserveHelp: {
    measured: 'What must stay available so someone can act in time: the most spent in any stretch of {hours} h over two weeks, plus {margin} %, plus the requests under way.',
    minimum: 'The minimum reserve set below. Measured spending asks for less.',
  },
  resets: { daily: 'a day', weekly: 'a week', monthly: 'a month', none: 'in all, never renewed' },
  renews: 'Renews {date}',
  scopes: {
    key_limit: 'the key’s own limit',
    api_key: 'a budget on this key',
    member: 'a budget on a member',
    workspace: 'the workspace’s budget',
    workspace_default_member: 'the workspace’s default for members',
    workspace_default_key: 'the workspace’s default for keys',
    other: 'another budget of the organization',
  },
  scopeNote: 'What cuts first is {scope}.',
  keyLimit: 'The key’s own limit is {limit}.',
  spent: { day: 'Today', week: 'This week', month: 'This month', total: 'All time' },
  spentHelp: 'As OpenRouter counts it, in UTC: days start at midnight, weeks on Monday.',
  byok: 'Includes {amount} this month on a provider’s own key.',
  outlookIn: 'At the current pace it lasts {time}.',
  outlookBefore: 'At the current pace it runs out in {time}, before it renews.',
  outlookAfter: 'At the current pace it lasts until it renews.',
  outlookUnknown: 'OpenRouter does not say when it renews.',
  outlookNoData: 'There are not enough readings yet to say how long it lasts.',
  outlookNoSpend: 'No spending in the last day.',
  outlookOut: 'Requests are being refused until it renews or the limit is raised.',
  hours: '{n} h',
  days: '{n} days',
  inference: 'Requests',
  inferenceHelp: 'What OpenRouter did with real requests. Nothing is sent to test it, so with no traffic nothing is known.',
  lastAnswer: 'Last one answered {ago}',
  noAnswer: 'None answered yet',
  noTraffic: 'No requests in the last 24 h',
  finished: '{n} in the last 24 h',
  active: '{n} under way',
  failures: 'Failed in 24 h',
  noFailures: 'No failures in 24 h',
  categories: {
    key_limit: 'key’s limit reached',
    org_budget: 'organization’s budget reached',
    account_credits: 'account out of credit',
    in_flight_budget: 'too much spending at once',
    funds_unknown: 'lack of funds',
    credential: 'key refused',
    moderation: 'content refused',
    forbidden: 'not allowed',
    rate_limited: 'too many requests',
    no_provider: 'no provider available',
    provider_error: 'provider error',
    timeout: 'no answer in time',
    connection: 'no connection',
    invalid_request: 'invalid request',
  },
  recorded: 'Recorded by Stabileo',
  recordedHelp: 'OpenRouter’s cost for each request, before the markup, beside what OpenRouter counts on the key. They differ while costs are still to come, when the key is used for something else, or in the minutes around midnight UTC.',
  recordedDay: '{ours} of {theirs} today',
  recordedMonth: '{ours} of {theirs} this month',
  recordedPending: 'Costs still to come: {n}',
  recordedMissing: 'Costs never known: {n}',
  recordedRotated: 'The key changed this month: OpenRouter’s figure starts there.',
  rotated: 'Key changed {ago}',
  expires: 'The key expires {date}',
  dailyTitle: 'Spent per day, last 30 days',
  dailyHelp: 'The last reading of each UTC day.',
  dailyEmpty: 'No readings yet.',
  dailyTip: '{day}: {amount}',
  peerMissing: 'Staging is not connected to this site. Its own admin site shows its figures.',
  peerOld: 'Staging last answered {ago}.',
  account: 'Account balance',
  accountHelp: 'The credit in OpenRouter’s account. Every key of the organization draws from it, so it is shown once and not added to any environment.',
  accountUnavailable: 'Account balance not available',
  accountUnavailableHelp: 'Reading it takes a key that may only read billing, which this server does not have. Until then someone at OpenRouter has to watch it, and coverage stays incomplete.',
  accountWatched: 'For now it is up to whoever runs the OpenRouter account: balance, automatic recharge and payment method.',
  accountDeclared: { enough: 'Declared as enough', low: 'Declared as low', empty: 'Declared as empty' },
  accountMeasured: 'At the current pace it lasts {time}.',
  accountReserve: 'Under the reserve of {amount}.',
  first: { limit: 'The key’s limit would run out before the balance.', balance: 'The balance would run out before the key’s limit.' },
  acknowledge: 'Got it',
  acknowledged: 'Seen {ago}',
  since: 'Since {date}',
  delivery: { pending: 'Being sent', sent: 'Sent {ago}', failed: 'Could not be sent', off: 'Not sent: no channel', quiet: 'Not sent again: it came back within hours' },
  escalated: 'escalated {ago}',
  sentence: {
    usage: '{percent} % of the {limit} limit is used. {left} left.',
    reserve: '{left} left, under the {reserve} reserve kept to act in time.',
    projection: 'At the current pace the limit runs out in {time}, before it renews.',
    balance: '{balance} left in the account, under the {reserve} reserve.',
    recharge: 'The balance ({balance}) has stayed under the recharge threshold for over an hour. Check the payment method at OpenRouter.',
    refused: '{n} requests refused over our account: {category}.',
    provider: '{n} requests failed within 15 minutes: {category}.',
    credential: 'OpenRouter refuses our key. Stabileo AI cannot answer.',
    stale: 'Spending could not be read for over 15 minutes.',
    spike: '{last} spent in the last hour, against {usual} in a usual one.',
    expiry: 'The key expires {date}.',
    peer: 'Staging has not answered for over an hour.',
    raise: 'The automatic raise of the limit is stopped: {reason}.',
  },
  sentenceUsageOut: 'The {limit} limit has run out. OpenRouter is refusing requests.',
  sentenceBalanceOut: 'The account is out of credit. Every key is affected.',
  sentenceBalanceDeclaredLow: 'The account was declared low on credit.',
  sentenceBalanceDeclaredOut: 'The account was declared out of credit.',
  sentenceStaleLong: 'Spending could not be read for over an hour. Requests still go out, unwatched.',
  kinds: {
    usage: 'Use of the limit', reserve: 'Reserve too small', projection: 'Expected to run out', balance: 'Account balance', recharge: 'Recharge did not come in',
    refused: 'Requests refused', provider: 'Provider failures', credential: 'Key refused', stale: 'No readings', spike: 'Spending spike', expiry: 'Key expiry', peer: 'Staging does not answer', raise: 'Automatic raise stopped',
  },
  history: 'Past alerts',
  historyEmpty: 'None yet.',
  coverage: 'Coverage: {met} of {total}',
  coverageHelp: 'What has to be in place for a shortage to be seen and mended before a user notices. What this server cannot check has to be confirmed by a person.',
  coverageAll: 'Everything that can be checked or confirmed is in place.',
  coverageMissing: 'Missing: {n}. Open to see what each one takes.',
  coverageItems: {
    limit: 'The key’s limit is being read',
    reserve: 'What is left covers the reserve',
    balance: 'The account’s balance is known',
    recharge: 'Automatic recharge is on',
    payment_alerts: 'OpenRouter warns when a payment fails',
    responsible: 'Someone answers for it, and someone else in their absence',
    channel: 'Alerts leave this site',
    channel_tested: 'The alert channel was tested',
    escalation: 'Unanswered alerts go to a second topic',
    heartbeat: 'An outside service notices if this server stops',
    staging: 'Staging is connected',
    limits: 'The limit can be raised from here',
  },
  coverageHow: {
    limit: 'It clears with the next good reading.',
    reserve: 'Raise the key’s limit at OpenRouter, or lower the reserve below if it asks for too much.',
    balance: 'OPENROUTER_BILLING_KEY: a management key with Billing, read only. Without it, confirm the balance below every week.',
    recharge: 'It is set in OpenRouter’s account, by whoever runs it. Confirm it below.',
    payment_alerts: 'It is set in OpenRouter’s account. Confirm it below.',
    responsible: 'Agree on both and confirm it below.',
    channel: 'AI_ALERT_NTFY_TOPIC on the server.',
    channel_tested: 'Send a test below. It counts for 90 days.',
    escalation: 'AI_ALERT_NTFY_ESCALATION_TOPIC on the server.',
    heartbeat: 'AI_MONITOR_HEARTBEAT_URL on the server: a check that expects a call every few minutes.',
    staging: 'AI_METRICS_TOKEN on staging, AI_PEER_METRICS_URL and AI_PEER_METRICS_TOKEN here.',
    limits: 'AI_LIMIT_MAX_USD and a credential that can only change this limit. Without it, somebody has to raise it at OpenRouter.',
  },
  setup: 'Alerts and confirmations',
  settings: 'Alert settings',
  settingsHelp: 'They decide when someone is told. None of them changes a limit at OpenRouter.',
  fields: { levels: 'Alert at (% of the limit)', reserve: 'Minimum reserve (USD)', margin: 'Margin over the worst stretch (%)', hours: 'Time to act (h)', spike_micros: 'Spike from (USD in an hour)', spike_factor: 'Spike over the usual (times)', escalate: 'Escalate after (min)', sample: 'Read every (min)', language: 'Language of the messages' },
  fieldsHelp: {
    levels: 'Three rising percentages. The third is critical.',
    reserve: 'The reserve is never less than this.',
    margin: 'Added to the most spent in any stretch as long as the time to act.',
    hours: 'How long it takes to raise the limit or recharge, nights and weekends included.',
    spike_micros: 'An hour under this is never a spike.',
    spike_factor: 'How many times a usual hour counts as one.',
    escalate: 'A critical alert nobody has marked as seen goes to the second topic.',
    sample: 'From 1 to 15 minutes. OpenRouter keeps the count: reading more often costs nothing but adds little.',
    language: 'Of what is sent outside this site.',
  },
  operator: 'Confirmed by a person',
  operatorHelp: 'What this server cannot see in OpenRouter’s account. Saving records who confirmed it and when; the balance has to be confirmed again after a week.',
  operatorFields: { recharge: 'Automatic recharge', threshold: 'Recharges when under (USD)', balance: 'Balance', payment_alerts: 'OpenRouter warns when a payment fails', responsible: 'Someone answers for the account', deputy: 'Someone else does in their absence' },
  recharge: { unknown: 'Not confirmed', on: 'On', off: 'Off' },
  balance: { unknown: 'Not confirmed', enough: 'Enough', low: 'Low', empty: 'Empty' },
  confirmed: 'Confirmed {ago}',
  save: 'Save',
  saved: 'Saved. No limit at OpenRouter changed.',
  invalid: 'Check the highlighted values.',
  channel: 'Alert channel',
  channelOff: 'Not set up: alerts are only seen on this page.',
  channelOn: 'Alerts are sent to the team’s ntfy topic.',
  channelUndelivered: 'A critical alert could not be sent.',
  test: 'Send a test',
  tested: 'Test sent.',
  testFailed: 'The test did not go out.',
  errors: { rate_limited: 'Too many tries. Wait a minute.', ai_channel_not_configured: 'This deployment has no channel to send alerts on.', ai_channel_failed: 'The channel did not take the message.', not_found: 'That alert is no longer open.' },
};

const ES: ProviderCopy = {
  lede: 'Lo que Stabileo AI todavía puede gastar en OpenRouter y quién se entera antes de que se termine.',
  alerts: 'Alertas abiertas',
  noAlerts: 'Nada en riesgo por ahora.',
  refresh: 'Actualizar',
  refreshing: 'Leyendo…',
  updated: 'Leído {ago}',
  never: 'Todavía sin leer',
  noKey: 'Esta instalación no tiene clave de OpenRouter, así que acá no se ofrece Stabileo AI.',
  environments: { production: 'Producción', staging: 'Staging', development: 'Desarrollo', test: 'Prueba' },
  states: { waiting: 'Esperando la primera lectura', ok: 'Lectura al día', retrying: 'Reintentando', stale: 'Datos viejos', not_connected: 'No conectado' },
  statesHelp: {
    waiting: 'Todavía no se leyó OpenRouter. Pasa durante el primer minuto del servidor.',
    ok: 'OpenRouter contestó la última lectura. Eso dice que los números son actuales; si contesta pedidos se ve en Pedidos.',
    retrying: 'La última lectura falló y se está probando de nuevo. Los números tienen menos de 15 minutos.',
    stale: 'Hace más de 15 minutos que no se puede leer OpenRouter. Son los últimos números que dio. Los pedidos siguen saliendo.',
    not_connected: 'Los números de staging llegan a producción por un canal de solo lectura que falta configurar.',
  },
  left: 'disponibles',
  leftHelp: 'Dentro del límite que cortaría primero los pedidos. El saldo compartido de la cuenta es otro límite.',
  ofLimit: 'de {limit} {reset}',
  noLimit: 'Sin límite',
  noLimitHelp: 'OpenRouter no informa un límite para esta clave. Solo la frenaría el saldo de la cuenta.',
  used: '{percent} % usado',
  usedAll: 'Agotado',
  reserve: 'Reserva {amount}',
  reserveHelp: {
    measured: 'Lo que tiene que quedar disponible para llegar a intervenir: lo máximo que se gastó en cualquier tramo de {hours} h de las últimas dos semanas, más {margin} %, más los pedidos en curso.',
    minimum: 'La reserva mínima configurada abajo. El consumo medido pide menos.',
  },
  resets: { daily: 'por día', weekly: 'por semana', monthly: 'por mes', none: 'en total, sin renovación' },
  renews: 'Se renueva el {date}',
  scopes: {
    key_limit: 'el límite propio de la clave',
    api_key: 'un presupuesto sobre esta clave',
    member: 'un presupuesto sobre un miembro',
    workspace: 'el presupuesto del espacio de trabajo',
    workspace_default_member: 'el presupuesto por defecto para miembros',
    workspace_default_key: 'el presupuesto por defecto para claves',
    other: 'otro presupuesto de la organización',
  },
  scopeNote: 'Lo que corta primero es {scope}.',
  keyLimit: 'El límite propio de la clave es {limit}.',
  spent: { day: 'Hoy', week: 'Esta semana', month: 'Este mes', total: 'Histórico' },
  spentHelp: 'Según la cuenta de OpenRouter, en UTC: el día empieza a medianoche y la semana el lunes.',
  byok: 'Incluye {amount} de este mes con una clave propia del proveedor.',
  outlookIn: 'Al ritmo actual alcanza para {time}.',
  outlookBefore: 'Al ritmo actual se agota en {time}, antes de renovarse.',
  outlookAfter: 'Al ritmo actual alcanza hasta que se renueve.',
  outlookUnknown: 'OpenRouter no informa cuándo se renueva.',
  outlookNoData: 'Todavía no hay lecturas suficientes para estimar cuánto dura.',
  outlookNoSpend: 'Sin gasto en el último día.',
  outlookOut: 'Los pedidos se rechazan hasta que se renueve o se suba el límite.',
  hours: '{n} h',
  days: '{n} días',
  inference: 'Pedidos',
  inferenceHelp: 'Lo que hizo OpenRouter con pedidos reales. No se manda nada para probarlo, así que sin tráfico no se sabe.',
  lastAnswer: 'El último se contestó {ago}',
  noAnswer: 'Ninguno contestado todavía',
  noTraffic: 'Sin pedidos en las últimas 24 h',
  finished: '{n} en las últimas 24 h',
  active: '{n} en curso',
  failures: 'Fallas en 24 h',
  noFailures: 'Sin fallas en 24 h',
  categories: {
    key_limit: 'límite de la clave alcanzado',
    org_budget: 'presupuesto de la organización alcanzado',
    account_credits: 'cuenta sin saldo',
    in_flight_budget: 'demasiado gasto simultáneo',
    funds_unknown: 'falta de fondos',
    credential: 'clave rechazada',
    moderation: 'contenido rechazado',
    forbidden: 'no permitido',
    rate_limited: 'demasiados pedidos',
    no_provider: 'ningún proveedor disponible',
    provider_error: 'error del proveedor',
    timeout: 'sin respuesta a tiempo',
    connection: 'sin conexión',
    invalid_request: 'pedido inválido',
  },
  recorded: 'Registrado por Stabileo',
  recordedHelp: 'El costo de OpenRouter de cada pedido, sin el recargo, al lado de lo que OpenRouter cuenta en la clave. Difieren mientras faltan costos por llegar, si la clave se usa para otra cosa o en los minutos cercanos a la medianoche UTC.',
  recordedDay: '{ours} de {theirs} hoy',
  recordedMonth: '{ours} de {theirs} este mes',
  recordedPending: 'Costos por llegar: {n}',
  recordedMissing: 'Costos que nunca se supieron: {n}',
  recordedRotated: 'La clave cambió este mes: la cuenta de OpenRouter arranca ahí.',
  rotated: 'Clave cambiada {ago}',
  expires: 'La clave vence el {date}',
  dailyTitle: 'Gasto por día, últimos 30 días',
  dailyHelp: 'La última lectura de cada día UTC.',
  dailyEmpty: 'Todavía no hay lecturas.',
  dailyTip: '{day}: {amount}',
  peerMissing: 'Staging no está conectado a este sitio. Sus números se ven en su propio Admin.',
  peerOld: 'Staging contestó por última vez {ago}.',
  account: 'Saldo de la cuenta',
  accountHelp: 'El crédito de la cuenta de OpenRouter. Todas las claves de la organización gastan de ahí, por eso se muestra una sola vez y no se suma a ningún entorno.',
  accountUnavailable: 'Saldo de cuenta no disponible',
  accountUnavailableHelp: 'Para leerlo hace falta una clave que solo pueda ver la facturación, y este servidor no la tiene. Mientras tanto lo tiene que vigilar alguien en OpenRouter, y la cobertura queda incompleta.',
  accountWatched: 'Por ahora depende de quien administra la cuenta de OpenRouter: saldo, recarga automática y medio de pago.',
  accountDeclared: { enough: 'Declarado como suficiente', low: 'Declarado como bajo', empty: 'Declarado como agotado' },
  accountMeasured: 'Al ritmo actual alcanza para {time}.',
  accountReserve: 'Por debajo de la reserva de {amount}.',
  first: { limit: 'El límite de la clave se agotaría antes que el saldo.', balance: 'El saldo se agotaría antes que el límite de la clave.' },
  acknowledge: 'Visto',
  acknowledged: 'Visto {ago}',
  since: 'Desde el {date}',
  delivery: { pending: 'Enviando el aviso', sent: 'Avisado {ago}', failed: 'No se pudo avisar', off: 'Sin avisar: no hay canal', quiet: 'Sin repetir el aviso: volvió a las pocas horas' },
  escalated: 'escalado {ago}',
  sentence: {
    usage: 'Se usó el {percent} % del límite de {limit}. Quedan {left}.',
    reserve: 'Quedan {left} y la reserva para llegar a intervenir es de {reserve}.',
    projection: 'Al ritmo actual el límite se agota en {time}, antes de renovarse.',
    balance: 'A la cuenta le quedan {balance}, por debajo de la reserva de {reserve}.',
    recharge: 'El saldo ({balance}) sigue por debajo del umbral de recarga hace más de una hora. Revisá el medio de pago en OpenRouter.',
    refused: '{n} pedidos rechazados por nuestra cuenta: {category}.',
    provider: '{n} pedidos fallaron en 15 minutos: {category}.',
    credential: 'OpenRouter rechaza nuestra clave. Stabileo AI no puede contestar.',
    stale: 'Hace más de 15 minutos que no se puede leer el consumo.',
    spike: 'Se gastaron {last} en la última hora, contra {usual} de una hora habitual.',
    expiry: 'La clave vence el {date}.',
    peer: 'Hace más de una hora que staging no contesta.',
    raise: 'La ampliación automática del límite está frenada: {reason}.',
  },
  sentenceUsageOut: 'El límite de {limit} se agotó. OpenRouter rechaza los pedidos.',
  sentenceBalanceOut: 'La cuenta se quedó sin saldo. Afecta a todas las claves.',
  sentenceBalanceDeclaredLow: 'Se declaró que a la cuenta le queda poco saldo.',
  sentenceBalanceDeclaredOut: 'Se declaró que la cuenta está sin saldo.',
  sentenceStaleLong: 'Hace más de una hora que no se puede leer el consumo. Los pedidos siguen saliendo, sin vigilancia.',
  kinds: {
    usage: 'Uso del límite', reserve: 'Reserva insuficiente', projection: 'Agotamiento previsto', balance: 'Saldo de la cuenta', recharge: 'Recarga que no entró',
    refused: 'Pedidos rechazados', provider: 'Fallas del proveedor', credential: 'Clave rechazada', stale: 'Sin lecturas', spike: 'Pico de gasto', expiry: 'Vencimiento de la clave', peer: 'Staging no contesta', raise: 'Ampliación automática frenada',
  },
  history: 'Alertas anteriores',
  historyEmpty: 'Ninguna todavía.',
  coverage: 'Cobertura: {met} de {total}',
  coverageHelp: 'Lo que tiene que estar en su lugar para que una falta se vea y se arregle antes de que la note un usuario. Lo que este servidor no puede comprobar lo tiene que confirmar una persona.',
  coverageAll: 'Está en su lugar todo lo que se puede comprobar o confirmar.',
  coverageMissing: 'Faltan {n}. Adentro está qué hace falta para cada una.',
  coverageItems: {
    limit: 'Se está leyendo el límite de la clave',
    reserve: 'Lo disponible cubre la reserva',
    balance: 'Se conoce el saldo de la cuenta',
    recharge: 'La recarga automática está activada',
    payment_alerts: 'OpenRouter avisa si falla un pago',
    responsible: 'Hay una persona a cargo y otra que la reemplaza',
    channel: 'Los avisos salen de este sitio',
    channel_tested: 'El canal de avisos se probó',
    escalation: 'Lo que nadie contesta va a un segundo canal',
    heartbeat: 'Un servicio externo nota si este servidor se detiene',
    staging: 'Staging está conectado',
    limits: 'El límite se puede subir desde acá',
  },
  coverageHow: {
    limit: 'Se resuelve con la próxima lectura buena.',
    reserve: 'Subí el límite de la clave en OpenRouter, o bajá la reserva acá abajo si pide de más.',
    balance: 'OPENROUTER_BILLING_KEY: una clave de administración con Billing de solo lectura. Sin ella, confirmá el saldo acá abajo todas las semanas.',
    recharge: 'Se configura en la cuenta de OpenRouter, la persona que la administra. Confirmalo acá abajo.',
    payment_alerts: 'Se configura en la cuenta de OpenRouter. Confirmalo acá abajo.',
    responsible: 'Acuerden quiénes son y confirmalo acá abajo.',
    channel: 'AI_ALERT_NTFY_TOPIC en el servidor.',
    channel_tested: 'Mandá una prueba acá abajo. Vale por 90 días.',
    escalation: 'AI_ALERT_NTFY_ESCALATION_TOPIC en el servidor.',
    heartbeat: 'AI_MONITOR_HEARTBEAT_URL en el servidor: un control que espera una llamada cada pocos minutos.',
    staging: 'AI_METRICS_TOKEN en staging, AI_PEER_METRICS_URL y AI_PEER_METRICS_TOKEN acá.',
    limits: 'AI_LIMIT_MAX_USD y una credencial que solo pueda cambiar este límite. Sin ella, alguien lo tiene que subir en OpenRouter.',
  },
  setup: 'Avisos y confirmaciones',
  settings: 'Ajustes de alertas',
  settingsHelp: 'Deciden cuándo se avisa. Ninguno cambia un límite en OpenRouter.',
  fields: { levels: 'Avisar al (% del límite)', reserve: 'Reserva mínima (USD)', margin: 'Margen sobre el peor tramo (%)', hours: 'Tiempo para intervenir (h)', spike_micros: 'Pico desde (USD en una hora)', spike_factor: 'Pico sobre lo habitual (veces)', escalate: 'Escalar a los (min)', sample: 'Leer cada (min)', language: 'Idioma de los avisos' },
  fieldsHelp: {
    levels: 'Tres porcentajes crecientes. El tercero es crítico.',
    reserve: 'La reserva nunca es menor que esto.',
    margin: 'Se suma a lo máximo que se gastó en un tramo tan largo como el tiempo para intervenir.',
    hours: 'Lo que se tarda en subir el límite o recargar, contando noches y fines de semana.',
    spike_micros: 'Una hora por debajo de esto nunca es un pico.',
    spike_factor: 'Cuántas veces una hora habitual cuenta como pico.',
    escalate: 'Una alerta crítica que nadie marcó como vista va al segundo canal.',
    sample: 'De 1 a 15 minutos. La cuenta la lleva OpenRouter: leer más seguido no cuesta, pero agrega poco.',
    language: 'De lo que se manda fuera de este sitio.',
  },
  operator: 'Confirmado por una persona',
  operatorHelp: 'Lo que este servidor no puede ver de la cuenta de OpenRouter. Al guardar queda registrado quién lo confirmó y cuándo; el saldo hay que volver a confirmarlo a la semana.',
  operatorFields: { recharge: 'Recarga automática', threshold: 'Recarga al bajar de (USD)', balance: 'Saldo', payment_alerts: 'OpenRouter avisa si falla un pago', responsible: 'Hay una persona a cargo de la cuenta', deputy: 'Hay otra que la reemplaza' },
  recharge: { unknown: 'Sin confirmar', on: 'Activada', off: 'Desactivada' },
  balance: { unknown: 'Sin confirmar', enough: 'Suficiente', low: 'Bajo', empty: 'Agotado' },
  confirmed: 'Confirmado {ago}',
  save: 'Guardar',
  saved: 'Guardado. No cambió ningún límite en OpenRouter.',
  invalid: 'Revisá los valores marcados.',
  channel: 'Canal de avisos',
  channelOff: 'Sin configurar: las alertas solo se ven en esta página.',
  channelOn: 'Los avisos van al canal de ntfy del equipo.',
  channelUndelivered: 'Una alerta crítica no se pudo avisar.',
  test: 'Mandar una prueba',
  tested: 'Prueba enviada.',
  testFailed: 'La prueba no salió.',
  errors: { rate_limited: 'Demasiados intentos. Esperá un minuto.', ai_channel_not_configured: 'Esta instalación no tiene canal para mandar avisos.', ai_channel_failed: 'El canal no recibió el mensaje.', not_found: 'Esa alerta ya no está abierta.' },
};

const PT: ProviderCopy = {
  lede: 'Quanto a Stabileo AI ainda pode gastar na OpenRouter e quem fica sabendo antes que acabe.',
  alerts: 'Alertas abertos',
  noAlerts: 'Nada em risco no momento.',
  refresh: 'Atualizar',
  refreshing: 'Lendo…',
  updated: 'Lido {ago}',
  never: 'Ainda não lido',
  noKey: 'Esta instalação não tem chave da OpenRouter, então a Stabileo AI não é oferecida aqui.',
  environments: { production: 'Produção', staging: 'Staging', development: 'Desenvolvimento', test: 'Teste' },
  states: { waiting: 'Aguardando a primeira leitura', ok: 'Leitura em dia', retrying: 'Tentando de novo', stale: 'Dados antigos', not_connected: 'Não conectado' },
  statesHelp: {
    waiting: 'A OpenRouter ainda não foi lida. Acontece no primeiro minuto do servidor.',
    ok: 'A OpenRouter respondeu à última leitura. Isso diz que os números são atuais; se ela responde aos pedidos aparece em Pedidos.',
    retrying: 'A última leitura falhou e está sendo tentada de novo. Os números têm menos de 15 minutos.',
    stale: 'Há mais de 15 minutos não é possível ler a OpenRouter. São os últimos números que ela deu. Os pedidos continuam saindo.',
    not_connected: 'Os números de staging chegam à produção por um canal somente leitura que falta configurar.',
  },
  left: 'disponíveis',
  leftHelp: 'Dentro do limite que cortaria os pedidos primeiro. O saldo compartilhado da conta é outro limite.',
  ofLimit: 'de {limit} {reset}',
  noLimit: 'Sem limite',
  noLimitHelp: 'A OpenRouter não informa um limite para esta chave. Só o saldo da conta a pararia.',
  used: '{percent} % usado',
  usedAll: 'Esgotado',
  reserve: 'Reserva {amount}',
  reserveHelp: {
    measured: 'O que precisa ficar disponível para dar tempo de agir: o máximo gasto em qualquer trecho de {hours} h das últimas duas semanas, mais {margin} %, mais os pedidos em andamento.',
    minimum: 'A reserva mínima configurada abaixo. O consumo medido pede menos.',
  },
  resets: { daily: 'por dia', weekly: 'por semana', monthly: 'por mês', none: 'no total, sem renovação' },
  renews: 'Renova em {date}',
  scopes: {
    key_limit: 'o limite próprio da chave',
    api_key: 'um orçamento desta chave',
    member: 'um orçamento de um membro',
    workspace: 'o orçamento do espaço de trabalho',
    workspace_default_member: 'o orçamento padrão para membros',
    workspace_default_key: 'o orçamento padrão para chaves',
    other: 'outro orçamento da organização',
  },
  scopeNote: 'O que corta primeiro é {scope}.',
  keyLimit: 'O limite próprio da chave é {limit}.',
  spent: { day: 'Hoje', week: 'Esta semana', month: 'Este mês', total: 'Histórico' },
  spentHelp: 'Segundo a conta da OpenRouter, em UTC: o dia começa à meia-noite e a semana na segunda-feira.',
  byok: 'Inclui {amount} deste mês com uma chave própria do provedor.',
  outlookIn: 'No ritmo atual dura {time}.',
  outlookBefore: 'No ritmo atual acaba em {time}, antes de renovar.',
  outlookAfter: 'No ritmo atual dura até renovar.',
  outlookUnknown: 'A OpenRouter não informa quando renova.',
  outlookNoData: 'Ainda não há leituras suficientes para estimar quanto dura.',
  outlookNoSpend: 'Sem gasto no último dia.',
  outlookOut: 'Os pedidos são recusados até renovar ou o limite subir.',
  hours: '{n} h',
  days: '{n} dias',
  inference: 'Pedidos',
  inferenceHelp: 'O que a OpenRouter fez com pedidos reais. Nada é enviado para testar, então sem tráfego não se sabe.',
  lastAnswer: 'O último foi respondido {ago}',
  noAnswer: 'Nenhum respondido ainda',
  noTraffic: 'Sem pedidos nas últimas 24 h',
  finished: '{n} nas últimas 24 h',
  active: '{n} em andamento',
  failures: 'Falhas em 24 h',
  noFailures: 'Sem falhas em 24 h',
  categories: {
    key_limit: 'limite da chave atingido',
    org_budget: 'orçamento da organização atingido',
    account_credits: 'conta sem saldo',
    in_flight_budget: 'gasto simultâneo demais',
    funds_unknown: 'falta de fundos',
    credential: 'chave recusada',
    moderation: 'conteúdo recusado',
    forbidden: 'não permitido',
    rate_limited: 'pedidos demais',
    no_provider: 'nenhum provedor disponível',
    provider_error: 'erro do provedor',
    timeout: 'sem resposta a tempo',
    connection: 'sem conexão',
    invalid_request: 'pedido inválido',
  },
  recorded: 'Registrado pelo Stabileo',
  recordedHelp: 'O custo da OpenRouter de cada pedido, sem o acréscimo, ao lado do que a OpenRouter conta na chave. Diferem enquanto faltam custos por chegar, se a chave é usada para outra coisa ou nos minutos próximos à meia-noite UTC.',
  recordedDay: '{ours} de {theirs} hoje',
  recordedMonth: '{ours} de {theirs} este mês',
  recordedPending: 'Custos por chegar: {n}',
  recordedMissing: 'Custos nunca conhecidos: {n}',
  recordedRotated: 'A chave mudou este mês: a conta da OpenRouter começa aí.',
  rotated: 'Chave trocada {ago}',
  expires: 'A chave vence em {date}',
  dailyTitle: 'Gasto por dia, últimos 30 dias',
  dailyHelp: 'A última leitura de cada dia UTC.',
  dailyEmpty: 'Ainda não há leituras.',
  dailyTip: '{day}: {amount}',
  peerMissing: 'Staging não está conectado a este site. Seus números aparecem no próprio Admin.',
  peerOld: 'Staging respondeu pela última vez {ago}.',
  account: 'Saldo da conta',
  accountHelp: 'O crédito da conta da OpenRouter. Todas as chaves da organização gastam dele, por isso aparece uma vez só e não se soma a nenhum ambiente.',
  accountUnavailable: 'Saldo da conta não disponível',
  accountUnavailableHelp: 'Para lê-lo é preciso uma chave que só possa ver o faturamento, e este servidor não a tem. Até lá alguém na OpenRouter precisa acompanhá-lo, e a cobertura fica incompleta.',
  accountWatched: 'Por enquanto depende de quem administra a conta da OpenRouter: saldo, recarga automática e meio de pagamento.',
  accountDeclared: { enough: 'Declarado como suficiente', low: 'Declarado como baixo', empty: 'Declarado como esgotado' },
  accountMeasured: 'No ritmo atual dura {time}.',
  accountReserve: 'Abaixo da reserva de {amount}.',
  first: { limit: 'O limite da chave acabaria antes do saldo.', balance: 'O saldo acabaria antes do limite da chave.' },
  acknowledge: 'Visto',
  acknowledged: 'Visto {ago}',
  since: 'Desde {date}',
  delivery: { pending: 'Enviando o aviso', sent: 'Avisado {ago}', failed: 'Não foi possível avisar', off: 'Sem aviso: não há canal', quiet: 'Aviso não repetido: voltou em poucas horas' },
  escalated: 'escalado {ago}',
  sentence: {
    usage: 'Foram usados {percent} % do limite de {limit}. Restam {left}.',
    reserve: 'Restam {left} e a reserva para dar tempo de agir é de {reserve}.',
    projection: 'No ritmo atual o limite acaba em {time}, antes de renovar.',
    balance: 'Restam {balance} na conta, abaixo da reserva de {reserve}.',
    recharge: 'O saldo ({balance}) continua abaixo do valor de recarga há mais de uma hora. Revise o meio de pagamento na OpenRouter.',
    refused: '{n} pedidos recusados por nossa conta: {category}.',
    provider: '{n} pedidos falharam em 15 minutos: {category}.',
    credential: 'A OpenRouter recusa nossa chave. A Stabileo AI não consegue responder.',
    stale: 'Há mais de 15 minutos não é possível ler o consumo.',
    spike: 'Foram gastos {last} na última hora, contra {usual} de uma hora habitual.',
    expiry: 'A chave vence em {date}.',
    peer: 'Há mais de uma hora staging não responde.',
    raise: 'O aumento automático do limite está parado: {reason}.',
  },
  sentenceUsageOut: 'O limite de {limit} acabou. A OpenRouter recusa os pedidos.',
  sentenceBalanceOut: 'A conta ficou sem saldo. Afeta todas as chaves.',
  sentenceBalanceDeclaredLow: 'Foi declarado que resta pouco saldo na conta.',
  sentenceBalanceDeclaredOut: 'Foi declarado que a conta está sem saldo.',
  sentenceStaleLong: 'Há mais de uma hora não é possível ler o consumo. Os pedidos continuam saindo, sem acompanhamento.',
  kinds: {
    usage: 'Uso do limite', reserve: 'Reserva insuficiente', projection: 'Esgotamento previsto', balance: 'Saldo da conta', recharge: 'Recarga que não entrou',
    refused: 'Pedidos recusados', provider: 'Falhas do provedor', credential: 'Chave recusada', stale: 'Sem leituras', spike: 'Pico de gasto', expiry: 'Vencimento da chave', peer: 'Staging não responde', raise: 'Aumento automático parado',
  },
  history: 'Alertas anteriores',
  historyEmpty: 'Nenhum ainda.',
  coverage: 'Cobertura: {met} de {total}',
  coverageHelp: 'O que precisa estar no lugar para que uma falta seja vista e resolvida antes que um usuário a perceba. O que este servidor não pode verificar precisa ser confirmado por uma pessoa.',
  coverageAll: 'Está no lugar tudo o que se pode verificar ou confirmar.',
  coverageMissing: 'Faltam {n}. Dentro está o que cada uma precisa.',
  coverageItems: {
    limit: 'O limite da chave está sendo lido',
    reserve: 'O disponível cobre a reserva',
    balance: 'O saldo da conta é conhecido',
    recharge: 'A recarga automática está ativada',
    payment_alerts: 'A OpenRouter avisa se um pagamento falha',
    responsible: 'Há uma pessoa responsável e outra que a substitui',
    channel: 'Os avisos saem deste site',
    channel_tested: 'O canal de avisos foi testado',
    escalation: 'O que ninguém responde vai para um segundo canal',
    heartbeat: 'Um serviço externo percebe se este servidor para',
    staging: 'Staging está conectado',
    limits: 'O limite pode ser aumentado por aqui',
  },
  coverageHow: {
    limit: 'Resolve-se com a próxima leitura boa.',
    reserve: 'Aumente o limite da chave na OpenRouter, ou diminua a reserva abaixo se ela pede demais.',
    balance: 'OPENROUTER_BILLING_KEY: uma chave de administração com Billing somente leitura. Sem ela, confirme o saldo abaixo toda semana.',
    recharge: 'É configurada na conta da OpenRouter, por quem a administra. Confirme abaixo.',
    payment_alerts: 'É configurado na conta da OpenRouter. Confirme abaixo.',
    responsible: 'Combinem quem são e confirme abaixo.',
    channel: 'AI_ALERT_NTFY_TOPIC no servidor.',
    channel_tested: 'Envie um teste abaixo. Vale por 90 dias.',
    escalation: 'AI_ALERT_NTFY_ESCALATION_TOPIC no servidor.',
    heartbeat: 'AI_MONITOR_HEARTBEAT_URL no servidor: um controle que espera uma chamada a cada poucos minutos.',
    staging: 'AI_METRICS_TOKEN em staging, AI_PEER_METRICS_URL e AI_PEER_METRICS_TOKEN aqui.',
    limits: 'AI_LIMIT_MAX_USD e uma credencial que só possa alterar este limite. Sem ela, alguém precisa aumentá-lo na OpenRouter.',
  },
  setup: 'Avisos e confirmações',
  settings: 'Ajustes de alertas',
  settingsHelp: 'Decidem quando alguém é avisado. Nenhum muda um limite na OpenRouter.',
  fields: { levels: 'Avisar em (% do limite)', reserve: 'Reserva mínima (USD)', margin: 'Margem sobre o pior trecho (%)', hours: 'Tempo para agir (h)', spike_micros: 'Pico a partir de (USD em uma hora)', spike_factor: 'Pico sobre o habitual (vezes)', escalate: 'Escalar após (min)', sample: 'Ler a cada (min)', language: 'Idioma dos avisos' },
  fieldsHelp: {
    levels: 'Três porcentagens crescentes. A terceira é crítica.',
    reserve: 'A reserva nunca é menor que isto.',
    margin: 'Soma-se ao máximo gasto em um trecho tão longo quanto o tempo para agir.',
    hours: 'Quanto se leva para aumentar o limite ou recarregar, contando noites e fins de semana.',
    spike_micros: 'Uma hora abaixo disto nunca é um pico.',
    spike_factor: 'Quantas vezes uma hora habitual conta como pico.',
    escalate: 'Um alerta crítico que ninguém marcou como visto vai para o segundo canal.',
    sample: 'De 1 a 15 minutos. Quem faz a conta é a OpenRouter: ler mais vezes não custa, mas acrescenta pouco.',
    language: 'Do que é enviado para fora deste site.',
  },
  operator: 'Confirmado por uma pessoa',
  operatorHelp: 'O que este servidor não vê da conta da OpenRouter. Ao salvar fica registrado quem confirmou e quando; o saldo precisa ser confirmado de novo após uma semana.',
  operatorFields: { recharge: 'Recarga automática', threshold: 'Recarrega ao baixar de (USD)', balance: 'Saldo', payment_alerts: 'A OpenRouter avisa se um pagamento falha', responsible: 'Há uma pessoa responsável pela conta', deputy: 'Há outra que a substitui' },
  recharge: { unknown: 'Não confirmado', on: 'Ativada', off: 'Desativada' },
  balance: { unknown: 'Não confirmado', enough: 'Suficiente', low: 'Baixo', empty: 'Esgotado' },
  confirmed: 'Confirmado {ago}',
  save: 'Salvar',
  saved: 'Salvo. Nenhum limite mudou na OpenRouter.',
  invalid: 'Revise os valores marcados.',
  channel: 'Canal de avisos',
  channelOff: 'Não configurado: os alertas só aparecem nesta página.',
  channelOn: 'Os avisos vão para o canal de ntfy da equipe.',
  channelUndelivered: 'Um alerta crítico não pôde ser avisado.',
  test: 'Enviar um teste',
  tested: 'Teste enviado.',
  testFailed: 'O teste não saiu.',
  errors: { rate_limited: 'Tentativas demais. Espere um minuto.', ai_channel_not_configured: 'Esta instalação não tem canal para enviar avisos.', ai_channel_failed: 'O canal não recebeu a mensagem.', not_found: 'Esse alerta já não está aberto.' },
};

const BY_LOCALE: Record<string, ProviderCopy> = { en: EN, es: ES, pt: PT };

export function providerCopy(locale: string): ProviderCopy {
  return BY_LOCALE[locale.slice(0, 2)] ?? EN;
}
