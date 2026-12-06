import type { StabileoPaper } from './types';

export const firstYieldCollapse: StabileoPaper = {
  paperId: 'carrone-2026-first-yield-collapse',
  folder: 'tier-a/01-first-yield-collapse-clock',
  lean: 'FirstYieldCollapseClock',
  figure: { base: 'research/stabileo-p01-ratchet', w: 1600, h: 719 },
  copy: {
    en: {
      headline: 'First yield sets the collapse clock',
      summary: 'When gravity already pushes a frame sideways, weak random shaking brings collapse on the same exponential timescale as the first yield: ductility after yield adds only a modest factor, unless hardening beats gravity.',
      idea: [
        'Picture a frame carrying heavy gravity loads. When it sways, gravity pushes the tilted frame further sideways: the P-Δ effect. Engineers usually count the ductility after yield, the area under a pushover curve, as a reserve of safety before collapse.',
        'This paper asks how long such a frame survives weak random shaking that goes on for a long time. Once the frame yields, gravity holds it in a slightly tilted resting position. From there the next push toward collapse is easier than the first, and the push back is harder, so the shaking works like a ratchet, one small burst at a time.',
        'That is why the first yield sets the clock. A single uninterrupted push to collapse costs much more, but random shaking never needs one. The reserve comes back, suddenly, only when the frame hardens after yield faster than gravity softens it.',
      ],
      findings: [
        { value: 'One clock', text: 'The mean times to first yield, to entering the runaway zone and to collapse share one exponential rate, S = c(1 − θ)·Fy·qy, as long as hardening stays below the gravity stiffness ratio (α < θ).' },
        { value: '≥ 5×', text: 'Any deterministic path to collapse costs strictly more: at least five times more at θ = 0.2 without hardening.' },
        { value: 'α = θ', text: 'When kinematic hardening reaches the gravity stiffness ratio, the rate jumps: a phase transition with its own scaling.' },
        { value: '2 stories', text: 'For two-story dual frames, a single redistribution number decides which of two collapse mechanisms occurs.' },
      ],
      figureAlt: 'Two plots. Left: restoring force against displacement for a frame softened by gravity, showing how one yield excursion shifts its resting position to the side. Right: a simulated response to random shaking in which the resting position steps up, like a ratchet, until the frame reaches collapse.',
      figureCaption: 'After the frame yields, gravity holds it in a tilted resting position (left). Under random shaking that position climbs toward collapse in steps, like a ratchet (right).',
      machine: [
        'The Lean 4 library FirstYieldCollapseClock checks 21 theorems on the algebra and the witnesses behind the two-story dual-frame results, with 0 sorry.',
        'The analytic and stochastic parts, such as the Freidlin–Wentzell estimates, are proved by hand in the manuscript and marked as such.',
      ],
      numerical: [
        'A supplement with numerical convergence checks and Python verification scripts, including backward Kolmogorov quadrature, comes with the paper.',
      ],
      limits: 'The main theorem is proved for a single oscillator under weak white noise. Under Ornstein–Uhlenbeck forcing it is proved for the overdamped oscillator; in the general underdamped case the matching collapse upper bound is still open, and the multi-story results are partial.',
    },
    es: {
      headline: 'La primera fluencia marca el reloj del colapso',
      summary: 'Cuando la gravedad ya empuja un pórtico hacia un costado, una sacudida aleatoria débil lo lleva al colapso en la misma escala de tiempo exponencial que la primera fluencia: la ductilidad posterior a la fluencia solo suma un factor modesto, salvo que el endurecimiento le gane a la gravedad.',
      idea: [
        'Imaginá un pórtico con mucha carga gravitatoria. Cuando se desplaza, la gravedad empuja la estructura inclinada todavía más hacia el costado: el efecto P-Δ. Los ingenieros suelen contar la ductilidad posterior a la fluencia, el área bajo la curva pushover, como una reserva de seguridad antes del colapso.',
        'Este artículo pregunta cuánto sobrevive ese pórtico a una sacudida aleatoria débil que dura mucho tiempo. Una vez que fluye, la gravedad lo retiene en una posición de reposo levemente inclinada. Desde ahí, el próximo empujón hacia el colapso cuesta menos que el primero y el empujón de vuelta cuesta más, así que la sacudida funciona como un trinquete, de a una pequeña ráfaga por vez.',
        'Por eso la primera fluencia marca el reloj. Un único empujón ininterrumpido hasta el colapso cuesta mucho más, pero la sacudida aleatoria nunca lo necesita. La reserva vuelve, de golpe, solo cuando el pórtico se endurece después de fluir más rápido de lo que la gravedad lo ablanda.',
      ],
      findings: [
        { value: 'Un solo reloj', text: 'Los tiempos medios hasta la primera fluencia, hasta entrar en la zona de desborde y hasta el colapso comparten una misma tasa exponencial, S = c(1 − θ)·Fy·qy, mientras el endurecimiento quede por debajo del cociente de rigidez gravitatoria (α < θ).' },
        { value: '≥ 5×', text: 'Cualquier camino determinista hacia el colapso cuesta estrictamente más: al menos cinco veces más con θ = 0,2 y sin endurecimiento.' },
        { value: 'α = θ', text: 'Cuando el endurecimiento cinemático alcanza el cociente de rigidez gravitatoria, la tasa salta: una transición de fase con su propia ley de escala.' },
        { value: '2 pisos', text: 'En pórticos duales de dos pisos, un único número de redistribución decide cuál de dos mecanismos de colapso ocurre.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: fuerza restitutiva contra desplazamiento en un pórtico ablandado por la gravedad, que muestra cómo una incursión en fluencia corre hacia el costado su posición de reposo. Derecha: una respuesta simulada a una sacudida aleatoria en la que la posición de reposo sube por escalones, como un trinquete, hasta que el pórtico llega al colapso.',
      figureCaption: 'Después de fluir, la gravedad retiene el pórtico en una posición de reposo inclinada (izquierda). Bajo una sacudida aleatoria, esa posición sube hacia el colapso por escalones, como un trinquete (derecha).',
      machine: [
        'La biblioteca de Lean 4 FirstYieldCollapseClock verifica 21 teoremas sobre el álgebra y los testigos de los resultados para pórticos duales de dos pisos, con 0 sorry.',
        'Las partes analíticas y estocásticas, como las estimaciones de Freidlin–Wentzell, se demuestran a mano en el manuscrito y están señaladas como tales.',
      ],
      numerical: [
        'El artículo trae un suplemento con controles numéricos de convergencia y scripts de verificación en Python, que incluyen cuadratura de Kolmogorov hacia atrás.',
      ],
      limits: 'El teorema principal está demostrado para un oscilador simple bajo ruido blanco débil. Con forzamiento de Ornstein–Uhlenbeck está demostrado para el oscilador sobreamortiguado; en el caso subamortiguado general la cota superior de colapso correspondiente sigue abierta, y los resultados para varios pisos son parciales.',
    },
    pt: {
      headline: 'O primeiro escoamento marca o relógio do colapso',
      summary: 'Quando a gravidade já empurra um pórtico para o lado, uma vibração aleatória fraca o leva ao colapso na mesma escala de tempo exponencial do primeiro escoamento: a ductilidade após o escoamento só acrescenta um fator modesto, a menos que o endurecimento vença a gravidade.',
      idea: [
        'Imagine um pórtico com muita carga gravitacional. Quando ele se desloca, a gravidade empurra a estrutura inclinada ainda mais para o lado: o efeito P-Δ. Os engenheiros costumam contar a ductilidade após o escoamento, a área sob a curva pushover, como uma reserva de segurança antes do colapso.',
        'Este artigo pergunta quanto tempo esse pórtico sobrevive a uma vibração aleatória fraca que dura muito tempo. Depois que escoa, a gravidade o mantém numa posição de repouso levemente inclinada. A partir daí, o próximo empurrão rumo ao colapso custa menos que o primeiro e o empurrão de volta custa mais, então a vibração funciona como uma catraca, uma pequena rajada de cada vez.',
        'Por isso o primeiro escoamento marca o relógio. Um único empurrão ininterrupto até o colapso custa muito mais, mas a vibração aleatória nunca precisa dele. A reserva volta, de repente, só quando o pórtico endurece após o escoamento mais depressa do que a gravidade o amolece.',
      ],
      findings: [
        { value: 'Um só relógio', text: 'Os tempos médios até o primeiro escoamento, até entrar na zona de fuga e até o colapso compartilham uma mesma taxa exponencial, S = c(1 − θ)·Fy·qy, enquanto o endurecimento ficar abaixo da razão de rigidez gravitacional (α < θ).' },
        { value: '≥ 5×', text: 'Qualquer caminho determinístico até o colapso custa estritamente mais: pelo menos cinco vezes mais com θ = 0,2 e sem endurecimento.' },
        { value: 'α = θ', text: 'Quando o endurecimento cinemático atinge a razão de rigidez gravitacional, a taxa salta: uma transição de fase com sua própria lei de escala.' },
        { value: '2 andares', text: 'Em pórticos duais de dois andares, um único número de redistribuição decide qual de dois mecanismos de colapso ocorre.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: força restauradora contra deslocamento num pórtico amolecido pela gravidade, mostrando como uma incursão em escoamento desloca para o lado sua posição de repouso. Direita: uma resposta simulada a uma vibração aleatória em que a posição de repouso sobe em degraus, como uma catraca, até o pórtico chegar ao colapso.',
      figureCaption: 'Depois do escoamento, a gravidade mantém o pórtico numa posição de repouso inclinada (esquerda). Sob vibração aleatória, essa posição sobe rumo ao colapso em degraus, como uma catraca (direita).',
      machine: [
        'A biblioteca em Lean 4 FirstYieldCollapseClock verifica 21 teoremas sobre a álgebra e as testemunhas dos resultados para pórticos duais de dois andares, com 0 sorry.',
        'As partes analíticas e estocásticas, como as estimativas de Freidlin–Wentzell, são provadas à mão no manuscrito e marcadas como tais.',
      ],
      numerical: [
        'O artigo traz um suplemento com verificações numéricas de convergência e scripts de verificação em Python, incluindo quadratura de Kolmogorov regressiva.',
      ],
      limits: 'O teorema principal é provado para um oscilador simples sob ruído branco fraco. Com forçamento de Ornstein–Uhlenbeck é provado para o oscilador superamortecido; no caso subamortecido geral, o limite superior de colapso correspondente continua em aberto, e os resultados para vários andares são parciais.',
    },
  },
};
