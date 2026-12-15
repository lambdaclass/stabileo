import type { StabileoPaper } from './types';

export const rareGapBuckling: StabileoPaper = {
  paperId: 'carrone-2026-rare-gap-buckling',
  folder: 'tier-a/14-rare-gap-buckling',
  lean: 'RareGapBuckling',
  figure: { base: 'stabileo-papers/p14-gumbel', w: 1600, h: 702 },
  copy: {
    en: {
      headline: 'Where a beam on scattered supports buckles',
      summary: 'A long beam resting on pads with random gaps buckles at a load set by its single longest gap, once each gap is corrected for how flexible its neighbors are. The raw longest gap can be the wrong place to look: in one benchmark, about 12.7% of the time.',
      idea: [
        'Think of a buried pipeline where erosion has washed out the soil in places, a rail on intermittent supports, or a column braced at irregular points. Pushed along its axis, such a member buckles first in one unsupported span. The natural guess is the longest span.',
        'The paper models a clamped beam on many equal pads separated by random, exponentially distributed gaps. It proves that the buckling load is set by the largest effective length: each gap plus a correction for how much the supports on either side let its ends rotate. A gap flanked by wide gaps is more flexible at its ends, so it can buckle before a slightly longer gap flanked by short ones.',
        'Because the winner is the extreme of many random lengths, the buckling length follows a Gumbel extreme-value law, shifted by the neighbors’ compliance. The proof runs through 4×4 symplectic transfer matrices and a matrix Riccati recursion.',
      ],
      findings: [
        { value: 'Effective length', text: 'The buckling load is set by the largest compliance-corrected bay length, L_i = G_i + B(C_i⁻ + C_i⁺), with an error that vanishes as the number of bays grows.' },
        { value: '+1.113', text: 'In the soft-pad benchmark the compliance shift of the Gumbel law is 2 log M_C = +1.113. Including it cuts the Kolmogorov–Smirnov distance to finite-element Monte Carlo samples by factors of 9.9, 8.6 and 6.8.' },
        { value: '≈ 12.7%', text: 'Limiting probability, in the soft-pad benchmark, that the first buckling mode does not form in the raw longest gap. When that happens, the longest gap carries essentially none of the mode.' },
        { value: '98.46%', text: 'In a 1,000-bay finite-element example, a bay 0.3537 shorter than the longest one, sitting between two wide gaps, carries 98.46% of the buckling mode; the longest bay carries a negligible share.' },
      ],
      figureAlt: 'Two plots of cumulative probability against the centered effective buckling length. In both, finite-element Monte Carlo samples follow the Gumbel curve shifted by the supports’ compliance, while the naive Gumbel curve for the longest raw gap sits to the left. Left: soft pads, with three member sizes. Right: strong pads.',
      figureCaption: 'Finite-element samples follow the Gumbel law shifted by the neighbors’ compliance, not the naive law for the longest raw gap: the shift is +1.113 for soft pads (left) and +1.098 for strong pads (right).',
      machine: [
        'The Lean 4 library RareGapBuckling holds 58 proved declarations (52 theorems and 6 lemmas), with 0 sorry.',
        'The analytic and probabilistic parts, such as the marked Poisson process and the extreme-value limits, are proved by hand in the manuscript and marked as such.',
      ],
      numerical: [
        'Eighteen groups of symbolic identity checks, single-bay root-finding and continuous Hermite finite-element studies in two parameter regimes, with up to 1,000 bays per member.',
        'With strong pads, the bay where the finite-element buckling mode forms agrees with the predicted bay in 99.2% of 500 samples.',
      ],
      limits: 'The model is a linear beam on a bilateral elastic foundation, with equal pads and exponentially distributed gaps. It predicts the first linear buckling load and where it forms, not the post-buckling behavior or failure, and it has no field validation.',
    },
    es: {
      headline: 'Dónde pandea una viga sobre apoyos dispersos',
      summary: 'Una viga larga apoyada sobre almohadillas con huecos al azar pandea con una carga que fija su hueco más largo, una vez que cada hueco se corrige según cuán flexibles son sus vecinos. El hueco crudo más largo puede ser el lugar equivocado donde mirar: en uno de los casos de prueba, cerca del 12,7% de las veces.',
      idea: [
        'Pensá en una cañería enterrada donde la erosión se llevó el suelo en algunos tramos, un riel sobre apoyos intermitentes o una columna arriostrada en puntos irregulares. Comprimido a lo largo de su eje, un elemento así pandea primero en un solo tramo sin apoyo. Lo natural es apostar por el tramo más largo.',
        'El artículo modela una viga empotrada sobre muchas almohadillas iguales separadas por huecos al azar con distribución exponencial. Demuestra que la carga de pandeo la fija la mayor longitud efectiva: cada hueco más una corrección según cuánto dejan rotar sus extremos los apoyos de cada lado. Un hueco flanqueado por huecos anchos es más flexible en sus extremos, así que puede pandear antes que un hueco algo más largo flanqueado por huecos cortos.',
        'Como el ganador es el extremo de muchas longitudes al azar, la longitud de pandeo sigue una ley de valores extremos de Gumbel, corrida por la flexibilidad de los vecinos. La demostración usa matrices de transferencia simplécticas de 4×4 y una recursión matricial de Riccati.',
      ],
      findings: [
        { value: 'Longitud efectiva', text: 'La carga de pandeo la fija la mayor longitud de tramo corregida por flexibilidad, L_i = G_i + B(C_i⁻ + C_i⁺), con un error que se anula a medida que crece la cantidad de tramos.' },
        { value: '+1,113', text: 'En el caso de almohadillas blandas, el corrimiento de la ley de Gumbel por flexibilidad es 2 log M_C = +1,113. Incluirlo reduce la distancia de Kolmogorov–Smirnov a las muestras Monte Carlo de elementos finitos en factores de 9,9, 8,6 y 6,8.' },
        { value: '≈ 12,7%', text: 'Probabilidad límite, en el caso de almohadillas blandas, de que el primer modo de pandeo no se forme en el hueco crudo más largo. Cuando pasa, el hueco más largo no lleva prácticamente nada del modo.' },
        { value: '98,46%', text: 'En un ejemplo de elementos finitos con 1.000 tramos, un tramo 0,3537 más corto que el más largo, ubicado entre dos huecos anchos, lleva el 98,46% del modo de pandeo; el tramo más largo lleva una parte despreciable.' },
      ],
      figureAlt: 'Dos gráficos de probabilidad acumulada contra la longitud efectiva de pandeo centrada. En ambos, las muestras Monte Carlo de elementos finitos siguen la curva de Gumbel corrida por la flexibilidad de los apoyos, mientras la curva de Gumbel ingenua para el hueco crudo más largo queda a la izquierda. Izquierda: almohadillas blandas, con tres tamaños de elemento. Derecha: almohadillas rígidas.',
      figureCaption: 'Las muestras de elementos finitos siguen la ley de Gumbel corrida por la flexibilidad de los vecinos, no la ley ingenua del hueco crudo más largo: el corrimiento es +1,113 con almohadillas blandas (izquierda) y +1,098 con almohadillas rígidas (derecha).',
      machine: [
        'La biblioteca de Lean 4 RareGapBuckling reúne 58 declaraciones demostradas (52 teoremas y 6 lemas), con 0 sorry.',
        'Las partes analíticas y probabilísticas, como el proceso de Poisson marcado y los límites de valores extremos, se demuestran a mano en el manuscrito y están señaladas como tales.',
      ],
      numerical: [
        'Dieciocho grupos de controles simbólicos de identidades, búsqueda de raíces para un solo tramo y estudios continuos con elementos finitos de Hermite en dos regímenes de parámetros, con hasta 1.000 tramos por elemento.',
        'Con almohadillas rígidas, el tramo donde se forma el modo de pandeo de elementos finitos coincide con el tramo predicho en el 99,2% de 500 muestras.',
      ],
      limits: 'El modelo es una viga lineal sobre una fundación elástica bilateral, con almohadillas iguales y huecos con distribución exponencial. Predice la primera carga de pandeo lineal y dónde se forma, no el comportamiento poscrítico ni la falla, y no tiene validación de campo.',
    },
    pt: {
      headline: 'Onde flamba uma viga sobre apoios espaçados',
      summary: 'Uma viga longa apoiada sobre sapatas com vãos aleatórios flamba com uma carga definida pelo seu vão mais longo, depois que cada vão é corrigido conforme a flexibilidade dos vizinhos. O vão bruto mais longo pode ser o lugar errado para olhar: num dos casos de teste, em cerca de 12,7% das vezes.',
      idea: [
        'Pense num duto enterrado em que a erosão levou o solo em alguns trechos, num trilho sobre apoios intermitentes ou num pilar contraventado em pontos irregulares. Comprimido ao longo do eixo, um elemento assim flamba primeiro num único trecho sem apoio. O palpite natural é o trecho mais longo.',
        'O artigo modela uma viga engastada sobre muitas sapatas iguais separadas por vãos aleatórios com distribuição exponencial. Prova que a carga de flambagem é definida pelo maior comprimento efetivo: cada vão mais uma correção conforme quanto os apoios de cada lado deixam suas extremidades girar. Um vão ladeado por vãos largos é mais flexível nas extremidades, então pode flambar antes de um vão um pouco mais longo ladeado por vãos curtos.',
        'Como o vencedor é o extremo de muitos comprimentos aleatórios, o comprimento de flambagem segue uma lei de valores extremos de Gumbel, deslocada pela flexibilidade dos vizinhos. A prova usa matrizes de transferência simpléticas de 4×4 e uma recursão matricial de Riccati.',
      ],
      findings: [
        { value: 'Comprimento efetivo', text: 'A carga de flambagem é definida pelo maior comprimento de vão corrigido pela flexibilidade, L_i = G_i + B(C_i⁻ + C_i⁺), com um erro que se anula à medida que cresce o número de vãos.' },
        { value: '+1,113', text: 'No caso de sapatas macias, o deslocamento da lei de Gumbel pela flexibilidade é 2 log M_C = +1,113. Incluí-lo reduz a distância de Kolmogorov–Smirnov às amostras Monte Carlo de elementos finitos por fatores de 9,9, 8,6 e 6,8.' },
        { value: '≈ 12,7%', text: 'Probabilidade limite, no caso de sapatas macias, de o primeiro modo de flambagem não se formar no vão bruto mais longo. Quando isso acontece, o vão mais longo não carrega praticamente nada do modo.' },
        { value: '98,46%', text: 'Num exemplo de elementos finitos com 1.000 vãos, um vão 0,3537 mais curto que o mais longo, situado entre dois vãos largos, carrega 98,46% do modo de flambagem; o vão mais longo carrega uma parcela desprezível.' },
      ],
      figureAlt: 'Dois gráficos de probabilidade acumulada contra o comprimento efetivo de flambagem centrado. Nos dois, as amostras Monte Carlo de elementos finitos seguem a curva de Gumbel deslocada pela flexibilidade dos apoios, enquanto a curva de Gumbel ingênua para o vão bruto mais longo fica à esquerda. Esquerda: sapatas macias, com três tamanhos de elemento. Direita: sapatas rígidas.',
      figureCaption: 'As amostras de elementos finitos seguem a lei de Gumbel deslocada pela flexibilidade dos vizinhos, não a lei ingênua do vão bruto mais longo: o deslocamento é +1,113 com sapatas macias (esquerda) e +1,098 com sapatas rígidas (direita).',
      machine: [
        'A biblioteca em Lean 4 RareGapBuckling reúne 58 declarações provadas (52 teoremas e 6 lemas), com 0 sorry.',
        'As partes analíticas e probabilísticas, como o processo de Poisson marcado e os limites de valores extremos, são provadas à mão no manuscrito e marcadas como tais.',
      ],
      numerical: [
        'Dezoito grupos de verificações simbólicas de identidades, busca de raízes para um único vão e estudos contínuos com elementos finitos de Hermite em dois regimes de parâmetros, com até 1.000 vãos por elemento.',
        'Com sapatas rígidas, o vão onde se forma o modo de flambagem de elementos finitos coincide com o vão previsto em 99,2% de 500 amostras.',
      ],
      limits: 'O modelo é uma viga linear sobre uma fundação elástica bilateral, com sapatas iguais e vãos com distribuição exponencial. Prevê a primeira carga de flambagem linear e onde ela se forma, não o comportamento pós-crítico nem a falha, e não tem validação de campo.',
    },
  },
};
