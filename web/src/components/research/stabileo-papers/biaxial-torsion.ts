import type { StabileoPaper } from './types';

export const biaxialTorsion: StabileoPaper = {
  paperId: 'carrone-2026-biaxial-torsion',
  folder: 'tier-b/18-3d-biaxial-torsion',
  lean: 'BiaxialTorsion',
  figure: { base: 'stabileo-papers/p18-biaxial', w: 1600, h: 720 },
  copy: {
    en: {
      headline: 'Two-way shaking and floor torsion: an early working draft',
      summary: 'An early working preprint, not yet through our internal blind audit: machine-checked lower bounds on the earthquake energy needed to push idealized buildings that yield in two directions at once or twist in plan, with numerical checks on 52 recorded pairs of ground motions.',
      idea: [
        'Earthquakes shake a building in both horizontal directions at the same time. For equivalent lateral force and modal response-spectrum analysis, ASCE 7-22 and Eurocode 8 combine the two directions with the 100%–30% rule; for response-history analysis both ask for the two components applied together.',
        'This working note derives lower bounds on the ground-motion energy needed to reach a given state in idealized models: a story whose yield surface is a circle, so its strength is the same in every direction, and a rigid floor whose center of stiffness is offset, so it twists as it sways. A 2 × 2 compliance matrix, fed by both ground-motion components, bounds the energy, and when the two directions are coupled the bound exceeds both single-direction checks.',
        'Along the way it measures simple geometric gaps. Checking each direction on its own, as if the yield surface were a square, overstates the elastic energy to first yield along the diagonal by a factor of 2, and an octagon built from the 30% rule still pokes outside the circle. Torsion can lower the guaranteed energy for drift at the floor edge sharply.',
      ],
      findings: [
        { value: '2×', text: 'For a story with a circular yield surface, treating the two directions independently overstates the elastic energy to first yield along the diagonal by exactly a factor of 2.' },
        { value: 'α* ≈ 0.41421', text: 'An octagon of the form |fx| + α|fy| ≤ Fy fits inside the circular yield surface only if α ≥ √2 − 1 ≈ 0.41421; at α = 0.30 its vertex lies outside, with squared force 200/169 ≈ 1.1834 times the yield value.' },
        { value: '−68.496%', text: 'For a rigid floor with stiffness eccentricity 0.30 of the stiffness radius in both directions, and an edge one stiffness radius from the center of stiffness, torsion lowers the certified lower bound for the edge displacement by 68.496% compared with the symmetric, non-twisting bound; part of that drop comes from switching away from the symmetric certificate.' },
        { value: '0 of 936', text: 'Numerical checks on 52 recorded orthogonal station pairs from 12 earthquakes found 0 violations across 936 scalar comparisons of the bounds.' },
      ],
      figureAlt: 'Three panels. Left: the circular yield surface of a story compared with a square that treats the two directions independently and with two octagons; the corner of the square lies far outside the circle. Middle: how much more energy two equal ground-motion components supply than a full component paired with a 30% one, rising from about 1.835 to 2.367 as the two directions become more coupled. Right: a histogram of the energy ratio between the weaker and the stronger component across 52 recorded station pairs, with median 0.810.',
      figureCaption: 'A square that checks each direction separately overstates diagonal capacity, and a 30% octagon still pokes outside the circle (left). In all 52 recorded pairs the weaker component carries more than 0.09 of the stronger one’s Arias intensity; the median is 0.810 (right).',
      machine: [
        'The Lean 4 library BiaxialTorsion holds 49 proved declarations (36 theorems and 13 lemmas), with 0 sorry.',
        'Every analytical inequality in the paper is formalized in Lean 4.',
      ],
      numerical: [
        'Incremental dynamic analysis with 4-substep RK4 on 52 recorded orthogonal horizontal station pairs from 12 historical earthquakes of magnitude 6.2 to 8.3, comparing separate one-direction, component-attenuated (1, ±0.3) and fully simultaneous histories.',
      ],
      limits: 'This is an early working preprint: it has not been through our internal blind audit yet, so read its results as a draft. The models are idealized: a lumped story with an assumed circular yield surface and associative flow, and an elastic rigid-diaphragm floor with stiffness-proportional damping. Real columns also depend on axial load, biaxial moment–curvature interaction and section orientation, and these are lower bounds for the models, not design values.',
    },
    es: {
      headline: 'Sacudida en dos direcciones y torsión de planta: un borrador de trabajo temprano',
      summary: 'Un preprint de trabajo temprano, que todavía no pasó por nuestra auditoría ciega interna: cotas inferiores verificadas por máquina de la energía sísmica necesaria para llevar edificios idealizados que fluyen en dos direcciones a la vez o giran en planta, con controles numéricos en 52 pares registrados de movimientos del suelo.',
      idea: [
        'Los terremotos sacuden un edificio en las dos direcciones horizontales al mismo tiempo. Para el análisis de fuerzas laterales equivalentes y el análisis modal espectral, ASCE 7-22 y el Eurocódigo 8 combinan las dos direcciones con la regla del 100%–30%; para el análisis en el tiempo, ambos piden aplicar las dos componentes juntas.',
        'Esta nota de trabajo deduce cotas inferiores de la energía del movimiento del suelo necesaria para alcanzar un estado dado en modelos idealizados: un piso cuya superficie de fluencia es un círculo, así que su resistencia es la misma en cualquier dirección, y una losa rígida cuyo centro de rigidez está desplazado, así que gira mientras se mueve. Una matriz de flexibilidad de 2 × 2, alimentada por las dos componentes del movimiento, acota la energía, y cuando las dos direcciones están acopladas la cota supera a los dos controles en una sola dirección.',
        'En el camino mide brechas geométricas simples. Verificar cada dirección por separado, como si la superficie de fluencia fuera un cuadrado, sobrestima en un factor de 2 la energía elástica hasta la primera fluencia en la diagonal, y un octógono construido con la regla del 30% todavía sobresale del círculo. La torsión puede bajar mucho la energía garantizada para la deriva en el borde de la losa.',
      ],
      findings: [
        { value: '2×', text: 'En un piso con superficie de fluencia circular, tratar las dos direcciones como independientes sobrestima en exactamente un factor de 2 la energía elástica hasta la primera fluencia en la diagonal.' },
        { value: 'α* ≈ 0,41421', text: 'Un octógono de la forma |fx| + α|fy| ≤ Fy entra dentro de la superficie de fluencia circular solo si α ≥ √2 − 1 ≈ 0,41421; con α = 0,30 su vértice queda afuera, con una fuerza al cuadrado de 200/169 ≈ 1,1834 veces el valor de fluencia.' },
        { value: '−68,496 %', text: 'En una losa rígida con excentricidad de rigidez de 0,30 del radio de rigidez en las dos direcciones, y un borde a un radio de rigidez del centro de rigidez, la torsión baja un 68,496% la cota inferior certificada para el desplazamiento de ese borde, frente a la cota simétrica sin giro; parte de esa caída viene de abandonar el certificado simétrico.' },
        { value: '0 de 936', text: 'Los controles numéricos en 52 pares ortogonales registrados en estaciones, de 12 terremotos, no encontraron violaciones (0) en 936 comparaciones escalares de las cotas.' },
      ],
      figureAlt: 'Tres paneles. Izquierda: la superficie de fluencia circular de un piso comparada con un cuadrado que trata las dos direcciones como independientes y con dos octógonos; la esquina del cuadrado queda muy afuera del círculo. Centro: cuánta más energía aportan dos componentes iguales del movimiento que una componente completa junto con una del 30%, que sube de alrededor de 1,835 a 2,367 a medida que las dos direcciones se acoplan más. Derecha: un histograma del cociente de energía entre la componente más débil y la más fuerte en 52 pares registrados en estaciones, con mediana 0,810.',
      figureCaption: 'Un cuadrado que verifica cada dirección por separado sobrestima la capacidad en la diagonal, y un octógono del 30% todavía sobresale del círculo (izquierda). En los 52 pares registrados, la componente más débil lleva más de 0,09 de la intensidad de Arias de la más fuerte; la mediana es 0,810 (derecha).',
      machine: [
        'La biblioteca de Lean 4 BiaxialTorsion reúne 49 declaraciones demostradas (36 teoremas y 13 lemas), con 0 sorry.',
        'Cada desigualdad analítica del artículo está formalizada en Lean 4.',
      ],
      numerical: [
        'Análisis dinámico incremental con RK4 de 4 subpasos en 52 pares ortogonales horizontales registrados en estaciones, de 12 terremotos históricos de magnitud 6,2 a 8,3, comparando historias separadas en una dirección, con componente atenuada (1, ±0,3) y totalmente simultáneas.',
      ],
      limits: 'Es un preprint de trabajo temprano: todavía no pasó por nuestra auditoría ciega interna, así que sus resultados deben leerse como un borrador. Los modelos son idealizados: un piso concentrado con una superficie de fluencia circular supuesta y flujo asociado, y una losa de diafragma rígido elástica con amortiguamiento proporcional a la rigidez. Las columnas reales dependen además de la carga axial, de la interacción biaxial momento–curvatura y de la orientación de la sección, y estas son cotas inferiores para los modelos, no valores de diseño.',
    },
    pt: {
      headline: 'Vibração em duas direções e torção do pavimento: um rascunho de trabalho inicial',
      summary: 'Um preprint de trabalho inicial, que ainda não passou pela nossa auditoria cega interna: limites inferiores verificados por máquina da energia sísmica necessária para levar edifícios idealizados que escoam em duas direções ao mesmo tempo ou giram em planta, com verificações numéricas em 52 pares registrados de movimentos do solo.',
      idea: [
        'Os terremotos sacodem um edifício nas duas direções horizontais ao mesmo tempo. Para a análise de forças laterais equivalentes e a análise modal por espectro de resposta, a ASCE 7-22 e o Eurocódigo 8 combinam as duas direções com a regra dos 100%–30%; para a análise no tempo, ambos pedem aplicar as duas componentes juntas.',
        'Esta nota de trabalho deduz limites inferiores da energia do movimento do solo necessária para atingir um estado dado em modelos idealizados: um andar cuja superfície de escoamento é um círculo, de modo que sua resistência é a mesma em qualquer direção, e um pavimento rígido cujo centro de rigidez está deslocado, de modo que ele gira enquanto se move. Uma matriz de flexibilidade de 2 × 2, alimentada pelas duas componentes do movimento, limita a energia, e quando as duas direções estão acopladas o limite supera as duas verificações numa única direção.',
        'No caminho, ele mede lacunas geométricas simples. Verificar cada direção separadamente, como se a superfície de escoamento fosse um quadrado, superestima por um fator de 2 a energia elástica até o primeiro escoamento na diagonal, e um octógono construído com a regra dos 30% ainda sai do círculo. A torção pode baixar muito a energia garantida para o deslocamento na borda do pavimento.',
      ],
      findings: [
        { value: '2×', text: 'Num andar com superfície de escoamento circular, tratar as duas direções como independentes superestima por exatamente um fator de 2 a energia elástica até o primeiro escoamento na diagonal.' },
        { value: 'α* ≈ 0,41421', text: 'Um octógono da forma |fx| + α|fy| ≤ Fy cabe dentro da superfície de escoamento circular só se α ≥ √2 − 1 ≈ 0,41421; com α = 0,30 seu vértice fica de fora, com força ao quadrado de 200/169 ≈ 1,1834 vezes o valor de escoamento.' },
        { value: '−68,496 %', text: 'Num pavimento rígido com excentricidade de rigidez de 0,30 do raio de rigidez nas duas direções, e uma borda a um raio de rigidez do centro de rigidez, a torção reduz em 68,496% o limite inferior certificado para o deslocamento dessa borda, em comparação com o limite simétrico sem giro; parte dessa queda vem de abandonar o certificado simétrico.' },
        { value: '0 de 936', text: 'As verificações numéricas em 52 pares ortogonais registrados em estações, de 12 terremotos, não encontraram violações (0) em 936 comparações escalares dos limites.' },
      ],
      figureAlt: 'Três painéis. Esquerda: a superfície de escoamento circular de um andar comparada com um quadrado que trata as duas direções como independentes e com dois octógonos; o canto do quadrado fica bem fora do círculo. Centro: quanto mais energia duas componentes iguais do movimento fornecem do que uma componente completa junto com uma de 30%, subindo de cerca de 1,835 para 2,367 à medida que as duas direções ficam mais acopladas. Direita: um histograma da razão de energia entre a componente mais fraca e a mais forte em 52 pares registrados em estações, com mediana 0,810.',
      figureCaption: 'Um quadrado que verifica cada direção separadamente superestima a capacidade na diagonal, e um octógono de 30% ainda sai do círculo (esquerda). Nos 52 pares registrados, a componente mais fraca carrega mais de 0,09 da intensidade de Arias da mais forte; a mediana é 0,810 (direita).',
      machine: [
        'A biblioteca em Lean 4 BiaxialTorsion reúne 49 declarações provadas (36 teoremas e 13 lemas), com 0 sorry.',
        'Cada desigualdade analítica do artigo está formalizada em Lean 4.',
      ],
      numerical: [
        'Análise dinâmica incremental com RK4 de 4 subpassos em 52 pares ortogonais horizontais registrados em estações, de 12 terremotos históricos de magnitude 6,2 a 8,3, comparando históricos separados numa direção, com componente atenuada (1, ±0,3) e totalmente simultâneos.',
      ],
      limits: 'É um preprint de trabalho inicial: ainda não passou pela nossa auditoria cega interna, então seus resultados devem ser lidos como um rascunho. Os modelos são idealizados: um andar concentrado com uma superfície de escoamento circular suposta e fluxo associado, e um pavimento de diafragma rígido elástico com amortecimento proporcional à rigidez. Pilares reais dependem também da carga axial, da interação biaxial momento–curvatura e da orientação da seção, e estes são limites inferiores para os modelos, não valores de projeto.',
    },
  },
};
