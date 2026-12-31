export interface LimitCopy {
  edit: string;
  readOnly: string;
  readOnlyServer: string;
  readOnlyPerson: string;
  readOnlyPeer: string;
  title: string;
  help: string;
  current: string;
  period: string;
  used: string;
  left: string;
  reserve: string;
  balance: string;
  none: string;
  amount: string;
  maximum: string;
  next: string;
  back: string;
  cancel: string;
  invalid: Record<'format' | 'maximum' | 'same' | 'low', string>;
  review: string;
  after: string;
  otherBudget: string;
  balanceShort: string;
  stillShort: string;
  confirm: string;
  sending: string;
  made: string;
  uncertain: string;
  open: string;
  recent: string;
  signIn: string;
  changes: string;
  changesHelp: string;
  changesEmpty: string;
  automatic: string;
  nobody: string;
  statuses: Record<'pending' | 'uncertain' | 'confirmed' | 'refused' | 'failed' | 'superseded', string>;
  failures: Record<string, string>;
  raise: string;
  raiseHelp: string;
  raiseOff: string;
  raiseOn: string;
  raiseStopped: string;
  raiseImpossible: string;
  fields: Record<'trigger' | 'step' | 'cap' | 'expires', string>;
  fieldsHelp: Record<'trigger' | 'step' | 'cap' | 'expires', string>;
  raiseInvalid: string;
  raiseReview: string;
  raiseWorst: string;
  authorize: string;
  authorized: string;
  stop: string;
  stopped: string;
  /** Why an authorised raise would not act. Follows a colon. */
  reasons: Record<string, string>;
  errors: Record<string, string>;
}

const EN: LimitCopy = {
  edit: 'Edit limit',
  readOnly: 'Read only',
  readOnlyServer: 'This server has nothing to change limits with, so the limit is changed at OpenRouter. It is enabled with AI_LIMIT_MAX_USD, and OPENROUTER_LIMITS_KEY with OPENROUTER_KEY_HASH.',
  readOnlyPerson: 'The people listed in AI_LIMIT_ADMINS can change it.',
  readOnlyPeer: 'The staging limit is changed from the staging admin. Here it is only read.',
  title: '{environment} limit at OpenRouter',
  help: 'Changes the real cap of the key at OpenRouter. It adds no credit and leaves other budgets alone. The period is set at OpenRouter and stays as it is.',
  current: 'Current limit',
  period: 'Period',
  used: 'Used this period',
  left: 'Left now',
  reserve: 'Reserve',
  balance: 'Account balance',
  none: 'No limit',
  amount: 'New limit (USD)',
  maximum: 'Authorised maximum: {amount}',
  next: 'Continue',
  back: 'Back',
  cancel: 'Cancel',
  invalid: {
    format: 'Enter an amount over zero, with up to two decimals.',
    maximum: 'It is over the authorised maximum of {amount}.',
    same: 'That is the limit already.',
    low: 'It would leave {left} and the reserve is {reserve}. Lowering it that far can cut the service.',
  },
  review: 'You are about to change the limit of {environment}',
  after: 'Left after the change',
  otherBudget: '{scope} cuts before this key does, with {left} left. Raising this limit is not enough.',
  balanceShort: 'The account has {balance}. Whatever the limit, no more than that can be spent.',
  stillShort: 'That is still under the reserve of {reserve}.',
  confirm: 'Change it in {environment}',
  sending: 'Changing…',
  made: 'OpenRouter confirmed the new limit: {amount}.',
  uncertain: 'OpenRouter did not confirm the change. It keeps being read until it is known, and is not sent again.',
  open: 'The change from {from} to {to} is not confirmed yet. OpenRouter is read again every minute, and nothing is sent twice.',
  recent: 'Changing the limit takes having signed in within the last {n} minutes.',
  signIn: 'Sign in again',
  changes: 'Limit changes',
  changesHelp: 'The ones made from here. Those made at OpenRouter are not recorded.',
  changesEmpty: 'None from here yet.',
  automatic: 'Automatic raise',
  nobody: 'Deleted account',
  statuses: { pending: 'Under way', uncertain: 'Not confirmed', confirmed: 'Confirmed', refused: 'Not sent', failed: 'Not made', superseded: 'Replaced by another' },
  failures: {
    changed: 'the limit was another by then',
    too_low: 'it left less than the reserve',
    wrong_key: 'the credential was for another key',
    unread: 'the limit could not be read',
    interrupted: 'the server stopped before sending it',
    not_made: 'OpenRouter kept the old one',
    unconfirmed: 'it could never be confirmed',
    credential: 'OpenRouter did not accept the credential',
    conflict: 'it collided with another change',
    rate_limited: 'too many requests',
    invalid_request: 'OpenRouter did not accept the amount',
  },
  raise: 'Automatic raise',
  raiseHelp: 'Raises the production limit before it runs out, within the amounts and the time you authorise. It adds no credit. What it raises stays when the period renews. It stops by itself, and says so, at anything out of the expected.',
  raiseOff: 'Off',
  raiseOn: 'On until {date}. {raised} of {cap} raised this period.',
  raiseStopped: 'Stopped: {reason}',
  raiseImpossible: 'This server does not allow it. It is enabled in production with AI_LIMIT_AUTO_RAISE=on, on top of what changing the limit takes.',
  fields: { trigger: 'Raise when less than this is left (USD)', step: 'Raise by (USD)', cap: 'Cap per period (USD)', expires: 'Ends on' },
  fieldsHelp: {
    trigger: 'Above the reserve, so the raise comes before the last alert.',
    step: 'What each raise adds to the limit.',
    cap: 'The most all the raises of a period may add up to.',
    expires: 'Up to 90 days from today. After that it has to be authorised again.',
  },
  raiseInvalid: 'Check the amounts: at least one dollar each, and a cap that covers one raise.',
  raiseReview: 'You authorise raising the limit of {environment} by {step} each time less than {trigger} is left, up to {cap} per period, until {date}.',
  raiseWorst: 'This period it would reach {amount} at most.',
  authorize: 'Authorise',
  authorized: 'Automatic raise authorised.',
  stop: 'Turn off',
  stopped: 'Automatic raise turned off.',
  reasons: {
    not_allowed: 'this server does not allow it',
    expired: 'the authorisation ended',
    unread: 'the limit cannot be read',
    key_changed: 'the key changed',
    changed_by_hand: 'somebody changed the limit at OpenRouter',
    no_period: 'the limit does not renew',
    other_budget: 'another budget cuts first',
    last_failed: 'the last one could not be made',
    balance_unknown: 'the account balance is not known',
    balance_short: 'the account balance does not cover it',
    no_history: 'there is not enough history yet',
    spike: 'spending has spiked',
    period_cap: 'the cap of the period was reached',
    authorised_maximum: 'the authorised maximum was reached',
  },
  errors: {
    rate_limited: 'Too many attempts. Wait a while before trying again.',
    ai_limit_not_allowed: 'You are not among the people who may change the limit.',
    reauthenticate: 'Sign in again to change the limit.',
    ai_limits_not_configured: 'This server cannot change the limit.',
    ai_limit_busy: 'Another change is still under way. Wait for it to be confirmed.',
    ai_limit_changed: 'Somebody changed the limit meanwhile. Nothing was sent. Look at the current one and try again.',
    ai_limit_wrong_key: 'The credential of this server is for another key. Nothing was sent.',
    ai_limit_too_low: 'It would leave less than the reserve. Nothing was sent.',
    ai_limit_unread: 'The current limit could not be read at OpenRouter. Nothing was sent.',
    ai_limit_not_made: 'OpenRouter did not make the change. The limit is still the same.',
    ai_raise_blocked: 'It would not act as things are now: {reason}.',
  },
};

const ES: LimitCopy = {
  edit: 'Editar límite',
  readOnly: 'Solo lectura',
  readOnlyServer: 'Este servidor no tiene con qué cambiar límites, así que se cambia en OpenRouter. Se habilita con AI_LIMIT_MAX_USD, y OPENROUTER_LIMITS_KEY con OPENROUTER_KEY_HASH.',
  readOnlyPerson: 'Lo pueden cambiar las personas que figuran en AI_LIMIT_ADMINS.',
  readOnlyPeer: 'El límite de staging se cambia desde el Admin de staging. Acá solo se lee.',
  title: 'Límite de {environment} en OpenRouter',
  help: 'Cambia el tope real de la clave en OpenRouter. No agrega saldo ni toca otros presupuestos. El período se define en OpenRouter y queda como está.',
  current: 'Límite actual',
  period: 'Período',
  used: 'Usado en el período',
  left: 'Disponible ahora',
  reserve: 'Reserva',
  balance: 'Saldo de la cuenta',
  none: 'Sin límite',
  amount: 'Límite nuevo (USD)',
  maximum: 'Máximo autorizado: {amount}',
  next: 'Continuar',
  back: 'Volver',
  cancel: 'Cancelar',
  invalid: {
    format: 'Poné un importe mayor que cero, con hasta dos decimales.',
    maximum: 'Supera el máximo autorizado de {amount}.',
    same: 'Ese ya es el límite.',
    low: 'Quedarían {left} y la reserva es de {reserve}. Bajarlo tanto puede cortar el servicio.',
  },
  review: 'Vas a cambiar el límite de {environment}',
  after: 'Disponible después del cambio',
  otherBudget: 'Antes que esta clave corta {scope}, al que le quedan {left}. Subir este límite no alcanza.',
  balanceShort: 'La cuenta tiene {balance}. Con cualquier límite, no se puede gastar más que eso.',
  stillShort: 'Sigue por debajo de la reserva de {reserve}.',
  confirm: 'Cambiarlo en {environment}',
  sending: 'Cambiando…',
  made: 'OpenRouter confirmó el límite nuevo: {amount}.',
  uncertain: 'OpenRouter no confirmó el cambio. Se sigue leyendo hasta saberlo, sin mandarlo de nuevo.',
  open: 'El cambio de {from} a {to} todavía no está confirmado. OpenRouter se vuelve a leer cada minuto y nada se manda dos veces.',
  recent: 'Para cambiar el límite tenés que haber iniciado sesión en los últimos {n} minutos.',
  signIn: 'Volver a iniciar sesión',
  changes: 'Cambios del límite',
  changesHelp: 'Los que se hicieron desde acá. Los que se hacen en OpenRouter no quedan registrados.',
  changesEmpty: 'Ninguno desde acá todavía.',
  automatic: 'Ampliación automática',
  nobody: 'Cuenta borrada',
  statuses: { pending: 'En curso', uncertain: 'Sin confirmar', confirmed: 'Confirmado', refused: 'No se mandó', failed: 'No se hizo', superseded: 'Reemplazado por otro' },
  failures: {
    changed: 'el límite ya era otro',
    too_low: 'dejaba menos que la reserva',
    wrong_key: 'la credencial era de otra clave',
    unread: 'no se pudo leer el límite',
    interrupted: 'el servidor se detuvo antes de mandarlo',
    not_made: 'OpenRouter siguió con el anterior',
    unconfirmed: 'nunca se pudo confirmar',
    credential: 'OpenRouter no aceptó la credencial',
    conflict: 'chocó con otro cambio',
    rate_limited: 'demasiados pedidos',
    invalid_request: 'OpenRouter no aceptó el importe',
  },
  raise: 'Ampliación automática',
  raiseHelp: 'Sube el límite de producción antes de que se agote, con los importes y el plazo que autorices. No agrega saldo. Lo que sube queda así cuando el período se renueva. Ante algo fuera de lo previsto se frena sola y avisa.',
  raiseOff: 'Desactivada',
  raiseOn: 'Activa hasta el {date}. Van {raised} de {cap} en este período.',
  raiseStopped: 'Frenada: {reason}',
  raiseImpossible: 'Este servidor no la permite. Se habilita en producción con AI_LIMIT_AUTO_RAISE=on, además de lo que hace falta para cambiar el límite.',
  fields: { trigger: 'Ampliar cuando queden menos de (USD)', step: 'Subir de a (USD)', cap: 'Tope por período (USD)', expires: 'Vence el' },
  fieldsHelp: {
    trigger: 'Conviene por encima de la reserva, para que la ampliación llegue antes que la última alerta.',
    step: 'Lo que cada ampliación suma al límite.',
    cap: 'Lo máximo que pueden sumar todas las ampliaciones de un período.',
    expires: 'Hasta 90 días desde hoy. Después hay que volver a autorizarla.',
  },
  raiseInvalid: 'Revisá los importes: al menos un dólar cada uno, y un tope que alcance para una ampliación.',
  raiseReview: 'Autorizás a subir el límite de {environment} de a {step} cada vez que queden menos de {trigger}, hasta {cap} por período y hasta el {date}.',
  raiseWorst: 'En este período llegaría como máximo a {amount}.',
  authorize: 'Autorizar',
  authorized: 'Ampliación automática autorizada.',
  stop: 'Desactivar',
  stopped: 'Ampliación automática desactivada.',
  reasons: {
    not_allowed: 'este servidor no la permite',
    expired: 'venció la autorización',
    unread: 'no se puede leer el límite',
    key_changed: 'cambió la clave',
    changed_by_hand: 'alguien cambió el límite en OpenRouter',
    no_period: 'el límite no se renueva',
    other_budget: 'corta antes otro presupuesto',
    last_failed: 'la última no se pudo hacer',
    balance_unknown: 'no se conoce el saldo de la cuenta',
    balance_short: 'el saldo de la cuenta no alcanza',
    no_history: 'todavía no hay historia suficiente',
    spike: 'hay un pico de gasto',
    period_cap: 'se llegó al tope del período',
    authorised_maximum: 'se llegó al máximo autorizado',
  },
  errors: {
    rate_limited: 'Demasiados intentos. Esperá un rato antes de volver a probar.',
    ai_limit_not_allowed: 'No estás entre las personas que pueden cambiar el límite.',
    reauthenticate: 'Volvé a iniciar sesión para cambiar el límite.',
    ai_limits_not_configured: 'Este servidor no puede cambiar el límite.',
    ai_limit_busy: 'Hay otro cambio en curso. Esperá a que se confirme.',
    ai_limit_changed: 'Alguien cambió el límite mientras tanto. No se mandó nada. Mirá el actual y volvé a probar.',
    ai_limit_wrong_key: 'La credencial de este servidor es de otra clave. No se mandó nada.',
    ai_limit_too_low: 'Dejaría menos que la reserva. No se mandó nada.',
    ai_limit_unread: 'No se pudo leer el límite actual en OpenRouter. No se mandó nada.',
    ai_limit_not_made: 'OpenRouter no hizo el cambio. El límite sigue igual.',
    ai_raise_blocked: 'Como están las cosas no actuaría: {reason}.',
  },
};

const PT: LimitCopy = {
  edit: 'Editar limite',
  readOnly: 'Somente leitura',
  readOnlyServer: 'Este servidor não tem com que alterar limites, então o limite é alterado na OpenRouter. É habilitado com AI_LIMIT_MAX_USD, e OPENROUTER_LIMITS_KEY com OPENROUTER_KEY_HASH.',
  readOnlyPerson: 'Pode ser alterado pelas pessoas listadas em AI_LIMIT_ADMINS.',
  readOnlyPeer: 'O limite de staging é alterado no Admin de staging. Aqui ele só é lido.',
  title: 'Limite de {environment} na OpenRouter',
  help: 'Altera o teto real da chave na OpenRouter. Não adiciona saldo nem mexe em outros orçamentos. O período é definido na OpenRouter e continua como está.',
  current: 'Limite atual',
  period: 'Período',
  used: 'Usado no período',
  left: 'Disponível agora',
  reserve: 'Reserva',
  balance: 'Saldo da conta',
  none: 'Sem limite',
  amount: 'Novo limite (USD)',
  maximum: 'Máximo autorizado: {amount}',
  next: 'Continuar',
  back: 'Voltar',
  cancel: 'Cancelar',
  invalid: {
    format: 'Informe um valor maior que zero, com até duas casas decimais.',
    maximum: 'Passa do máximo autorizado de {amount}.',
    same: 'Esse já é o limite.',
    low: 'Sobrariam {left} e a reserva é de {reserve}. Baixar tanto pode interromper o serviço.',
  },
  review: 'Você vai alterar o limite de {environment}',
  after: 'Disponível depois da alteração',
  otherBudget: 'Antes desta chave, quem corta é {scope}, com {left} restantes. Aumentar este limite não basta.',
  balanceShort: 'A conta tem {balance}. Com qualquer limite, não dá para gastar mais do que isso.',
  stillShort: 'Continua abaixo da reserva de {reserve}.',
  confirm: 'Alterar em {environment}',
  sending: 'Alterando…',
  made: 'A OpenRouter confirmou o novo limite: {amount}.',
  uncertain: 'A OpenRouter não confirmou a alteração. A leitura continua até saber, sem enviar de novo.',
  open: 'A alteração de {from} para {to} ainda não foi confirmada. A OpenRouter é lida de novo a cada minuto e nada é enviado duas vezes.',
  recent: 'Para alterar o limite é preciso ter entrado nos últimos {n} minutos.',
  signIn: 'Entrar de novo',
  changes: 'Alterações do limite',
  changesHelp: 'As feitas por aqui. As feitas na OpenRouter não ficam registradas.',
  changesEmpty: 'Nenhuma por aqui ainda.',
  automatic: 'Aumento automático',
  nobody: 'Conta excluída',
  statuses: { pending: 'Em andamento', uncertain: 'Sem confirmação', confirmed: 'Confirmada', refused: 'Não enviada', failed: 'Não feita', superseded: 'Substituída por outra' },
  failures: {
    changed: 'o limite já era outro',
    too_low: 'deixava menos que a reserva',
    wrong_key: 'a credencial era de outra chave',
    unread: 'não foi possível ler o limite',
    interrupted: 'o servidor parou antes de enviar',
    not_made: 'a OpenRouter manteve o anterior',
    unconfirmed: 'nunca pôde ser confirmada',
    credential: 'a OpenRouter não aceitou a credencial',
    conflict: 'colidiu com outra alteração',
    rate_limited: 'pedidos demais',
    invalid_request: 'a OpenRouter não aceitou o valor',
  },
  raise: 'Aumento automático',
  raiseHelp: 'Aumenta o limite de produção antes que acabe, com os valores e o prazo que você autorizar. Não adiciona saldo. O que aumenta permanece quando o período renova. Diante de algo fora do previsto, para sozinho e avisa.',
  raiseOff: 'Desativado',
  raiseOn: 'Ativo até {date}. Já foram {raised} de {cap} neste período.',
  raiseStopped: 'Parado: {reason}',
  raiseImpossible: 'Este servidor não permite. É habilitado em produção com AI_LIMIT_AUTO_RAISE=on, além do necessário para alterar o limite.',
  fields: { trigger: 'Aumentar quando restar menos de (USD)', step: 'Aumentar em (USD)', cap: 'Teto por período (USD)', expires: 'Vence em' },
  fieldsHelp: {
    trigger: 'Convém acima da reserva, para o aumento vir antes do último alerta.',
    step: 'O que cada aumento soma ao limite.',
    cap: 'O máximo que todos os aumentos de um período podem somar.',
    expires: 'Até 90 dias a partir de hoje. Depois é preciso autorizar de novo.',
  },
  raiseInvalid: 'Confira os valores: pelo menos um dólar cada, e um teto que cubra um aumento.',
  raiseReview: 'Você autoriza aumentar o limite de {environment} em {step} sempre que restar menos de {trigger}, até {cap} por período e até {date}.',
  raiseWorst: 'Neste período chegaria no máximo a {amount}.',
  authorize: 'Autorizar',
  authorized: 'Aumento automático autorizado.',
  stop: 'Desativar',
  stopped: 'Aumento automático desativado.',
  reasons: {
    not_allowed: 'este servidor não permite',
    expired: 'a autorização venceu',
    unread: 'não é possível ler o limite',
    key_changed: 'a chave mudou',
    changed_by_hand: 'alguém alterou o limite na OpenRouter',
    no_period: 'o limite não renova',
    other_budget: 'outro orçamento corta antes',
    last_failed: 'o último não pôde ser feito',
    balance_unknown: 'o saldo da conta não é conhecido',
    balance_short: 'o saldo da conta não cobre',
    no_history: 'ainda não há histórico suficiente',
    spike: 'há um pico de gasto',
    period_cap: 'chegou ao teto do período',
    authorised_maximum: 'chegou ao máximo autorizado',
  },
  errors: {
    rate_limited: 'Tentativas demais. Espere um pouco antes de tentar de novo.',
    ai_limit_not_allowed: 'Você não está entre as pessoas que podem alterar o limite.',
    reauthenticate: 'Entre de novo para alterar o limite.',
    ai_limits_not_configured: 'Este servidor não pode alterar o limite.',
    ai_limit_busy: 'Há outra alteração em andamento. Espere a confirmação.',
    ai_limit_changed: 'Alguém alterou o limite nesse meio-tempo. Nada foi enviado. Veja o atual e tente de novo.',
    ai_limit_wrong_key: 'A credencial deste servidor é de outra chave. Nada foi enviado.',
    ai_limit_too_low: 'Deixaria menos que a reserva. Nada foi enviado.',
    ai_limit_unread: 'Não foi possível ler o limite atual na OpenRouter. Nada foi enviado.',
    ai_limit_not_made: 'A OpenRouter não fez a alteração. O limite continua igual.',
    ai_raise_blocked: 'Do jeito que está, não atuaria: {reason}.',
  },
};

export function limitCopy(locale: string): LimitCopy {
  if (locale.startsWith('es')) return ES;
  if (locale.startsWith('pt')) return PT;
  return EN;
}
