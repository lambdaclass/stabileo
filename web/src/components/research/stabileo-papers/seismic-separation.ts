import type { StabileoPaper } from './types';

export const seismicSeparation: StabileoPaper = {
  paperId: 'carrone-2026-seismic-separation',
  folder: 'tier-a/17-sharp-seismic-joint-separation',
  lean: 'SeismicJointSeparation',
  figure: { base: 'stabileo-papers/p17-separation', w: 1600, h: 728 },
  copy: {
    en: {
      headline: 'How far apart two buildings can sway under one design spectrum',
      summary: 'For two linear buildings shaken by the same ground, with every response bounded by one design spectrum, the paper finds exactly how far apart they can move, and where the SRSS separation rule of ASCE 7-22 §12.12.2 and EN 1998-1 §4.4.2.7 is exceeded.',
      idea: [
        'Neighboring buildings need a gap so they do not pound each other in an earthquake. ASCE 7-22 §12.12.2 and EN 1998-1 §4.4.2.7 size it by combining the two design displacements as the square root of the sum of their squares, SRSS, and Eurocode 8 lets it drop to 0.7 times SRSS when the floors line up. Since both buildings feel the same ground, one might hope the design spectrum itself keeps them from swinging fully out of step.',
        'The paper finds the exact worst case: the largest relative displacement of two linear oscillators over every ground motion whose response stays within the spectrum. For lightly damped buildings it depends on one number, the detuning, which compares their frequency difference with the damping. With only the two buildings constrained, the worst case has an exact formula in two regimes; for equal spectral values it is √2 times the limiting spectral-difference (DDC) rule and crosses SRSS exactly at detuning 1.',
        'Constraining every period in between lowers the worst case, but not enough. Interval-arithmetic certificates place the first SRSS crossing between detunings 1.20 and 1.24, a period difference of 12.0% to 12.4% of the mean period at 5% damping. Past it SRSS is exceeded, and the 0.7 times SRSS reduction fails even sooner, against a single steady tone.',
      ],
      findings: [
        { value: '√2 times DDC', text: 'The exact two-oscillator worst case for equal spectral values, 2δ/√(1 + δ²) in units of the spectral displacement, where δ is the detuning; it reaches SRSS at δ = 1.' },
        { value: '1.20 to 1.24', text: 'Certified bracket for the detuning at which the full-spectrum worst case first reaches SRSS, a period difference of about 12% at 5% damping.' },
        { value: '1.31 × SRSS', text: 'A certified 5%-damped ground motion that respects the EC8 or the ASCE 7-22 spectrum at every period separates buildings with periods of 1.2 s and 0.6 s by about 1.31 times SRSS, some 97.6% of the plain sum D1 + D2.' },
        { value: '61% to 73%', text: 'Share of 149 recorded ground motions from 21 earthquakes whose separation exceeds their own SRSS, across the five 2:1 period pairs at 5% damping; at the close pair of 1.0 s and 1.2 s, only 5 of 149 do.' },
      ],
      figureAlt: 'Two plots. Left: normalized peak separation against the dimensionless detuning, from 0 to 3.5, with horizontal lines for SRSS at √2 and for the Eurocode 8 rule at 0.7 times SRSS. The two-oscillator worst case reaches SRSS at detuning 1; the full-spectrum curve lies below it and reaches SRSS between 1.20 and 1.24; the single midpoint tone peaks at 1 and then falls, and the DDC curve runs at 1/√2 of the two-oscillator curve. Right: on a logarithmic scale against inverse detuning, how far each bound sits above the midpoint tone: the two-oscillator excess shrinks like the cube of the detuning, while the full-spectrum excess shrinks exponentially, squeezed between two exponential bounds.',
      figureCaption: 'The exact worst-case separation of two oscillators reaches the SRSS rule at detuning 1; constraining the whole spectrum lowers it, but it still reaches SRSS between 1.20 and 1.24 (left). At small detuning, the full-spectrum worst case approaches a single steady tone exponentially fast (right).',
      machine: [
        'The Lean 4 library SeismicJointSeparation holds 117 proved declarations (50 theorems and 67 lemmas) in 5 files, with 0 sorry.',
        'It covers the slow-envelope operator, the single-tone realization of the two-regime formula, the √2 identity with DDC, the closed-form midpoint bound and the explicit bump witness. The duality theorem, the compactness arguments and the interval certificates are proved by hand or checked in Python, and marked as such.',
      ],
      numerical: [
        'Four interval-arithmetic certificate packages with outward rounding, checked by a standalone verifier, pin the SRSS crossing and the periodic witnesses; a study of 149 recorded ground motions from 21 earthquakes over 45 period pairs shows how exceedances grow with detuning.',
      ],
      limits: 'Linear elastic single-degree-of-freedom oscillators. The closed forms hold in the slow-envelope limit of light damping, and the periodic witnesses are steady-state; yielding, higher modes, torsion, soil–structure interaction and the impact itself are left out. SRSS stays a code benchmark rather than a proven bound, while the plain sum D1 + D2 is always a safe deterministic bound.',
    },
    es: {
      headline: 'Cuánto pueden separarse dos edificios bajo un mismo espectro de diseño',
      summary: 'Para dos edificios lineales sacudidos por el mismo suelo, con todas las respuestas acotadas por un mismo espectro de diseño, el artículo encuentra exactamente cuánto pueden separarse y dónde se supera la regla de separación SRSS de ASCE 7-22 §12.12.2 y EN 1998-1 §4.4.2.7.',
      idea: [
        'Los edificios vecinos necesitan una junta para no golpearse en un terremoto. ASCE 7-22 §12.12.2 y EN 1998-1 §4.4.2.7 la dimensionan combinando los dos desplazamientos de diseño como la raíz cuadrada de la suma de sus cuadrados, SRSS, y el Eurocódigo 8 permite bajarla a 0,7 veces SRSS cuando los pisos coinciden. Como los dos edificios sienten el mismo suelo, uno podría esperar que el propio espectro de diseño les impida oscilar del todo a contramano.',
        'El artículo encuentra el peor caso exacto: el mayor desplazamiento relativo de dos osciladores lineales entre todos los movimientos del suelo cuya respuesta se mantiene dentro del espectro. Para edificios poco amortiguados depende de un solo número, la desintonía, que compara su diferencia de frecuencias con el amortiguamiento. Si solo se restringen los dos edificios, el peor caso tiene una fórmula exacta en dos regímenes; con valores espectrales iguales vale √2 veces la regla límite de diferencia espectral (DDC) y cruza la SRSS justo en desintonía 1.',
        'Restringir todos los períodos intermedios baja el peor caso, pero no alcanza. Certificados de aritmética de intervalos ubican el primer cruce de la SRSS entre desintonías 1,20 y 1,24, una diferencia de períodos de 12,0% a 12,4% del período medio con 5% de amortiguamiento. Más allá, la SRSS se supera, y la reducción a 0,7 veces SRSS falla todavía antes, frente a un único tono estacionario.',
      ],
      findings: [
        { value: '√2 veces DDC', text: 'El peor caso exacto de dos osciladores con valores espectrales iguales, 2δ/√(1 + δ²) en unidades del desplazamiento espectral, donde δ es la desintonía; alcanza la SRSS en δ = 1.' },
        { value: '1,20 a 1,24', text: 'Intervalo certificado para la desintonía en la que el peor caso con todo el espectro alcanza por primera vez la SRSS, una diferencia de períodos de cerca de 12% con 5% de amortiguamiento.' },
        { value: '1,31 × SRSS', text: 'Un movimiento del suelo certificado, con 5% de amortiguamiento, que respeta el espectro de EC8 o de ASCE 7-22 en todos los períodos separa edificios con períodos de 1,2 s y 0,6 s cerca de 1,31 veces SRSS, alrededor del 97,6% de la suma simple D1 + D2.' },
        { value: '61% a 73%', text: 'Proporción de 149 movimientos del suelo registrados de 21 terremotos cuya separación supera su propia SRSS, en los cinco pares de períodos 2:1 con 5% de amortiguamiento; en el par cercano de 1,0 s y 1,2 s, solo 5 de 149 la superan.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: separación pico normalizada contra la desintonía adimensional, de 0 a 3,5, con líneas horizontales para la SRSS en √2 y para la regla del Eurocódigo 8 en 0,7 veces SRSS. El peor caso de dos osciladores alcanza la SRSS en desintonía 1; la curva con todo el espectro queda por debajo y alcanza la SRSS entre 1,20 y 1,24; el tono único en el punto medio llega a un máximo de 1 y después baja, y la curva DDC corre a 1/√2 de la de dos osciladores. Derecha: en escala logarítmica contra la desintonía inversa, cuánto queda cada cota por encima del tono en el punto medio: el exceso de dos osciladores se achica como el cubo de la desintonía, mientras que el exceso con todo el espectro se achica exponencialmente, encerrado entre dos cotas exponenciales.',
      figureCaption: 'La separación exacta en el peor caso para dos osciladores alcanza la regla SRSS en desintonía 1; restringir todo el espectro la baja, pero igual alcanza la SRSS entre 1,20 y 1,24 (izquierda). Con desintonía chica, el peor caso con todo el espectro se acerca exponencialmente rápido a un único tono estacionario (derecha).',
      machine: [
        'La biblioteca de Lean 4 SeismicJointSeparation reúne 117 declaraciones demostradas (50 teoremas y 67 lemas) en 5 archivos, con 0 sorry.',
        'Cubre el operador de envolvente lenta, la realización con un solo tono de la fórmula de dos regímenes, la identidad √2 con DDC, la cota cerrada del punto medio y el testigo explícito con una protuberancia. El teorema de dualidad, los argumentos de compacidad y los certificados de intervalos se demuestran a mano o se verifican en Python, y están señalados como tales.',
      ],
      numerical: [
        'Cuatro paquetes de certificados con aritmética de intervalos y redondeo hacia afuera, comprobados por un verificador independiente, fijan el cruce de la SRSS y los testigos periódicos; un estudio de 149 movimientos del suelo registrados de 21 terremotos en 45 pares de períodos muestra cómo crecen las superaciones con la desintonía.',
      ],
      limits: 'Osciladores lineales elásticos de un grado de libertad. Las formas cerradas valen en el límite de envolvente lenta con poco amortiguamiento, y los testigos periódicos son de régimen estacionario; quedan afuera la fluencia, los modos superiores, la torsión, la interacción suelo–estructura y el impacto mismo. La SRSS sigue siendo una referencia de reglamento y no una cota demostrada, mientras que la suma simple D1 + D2 siempre es una cota determinista segura.',
    },
    pt: {
      headline: 'Quanto dois edifícios podem se afastar sob um mesmo espectro de projeto',
      summary: 'Para dois edifícios lineares sacudidos pelo mesmo solo, com todas as respostas limitadas por um mesmo espectro de projeto, o artigo encontra exatamente quanto eles podem se afastar e onde a regra de afastamento SRSS da ASCE 7-22 §12.12.2 e da EN 1998-1 §4.4.2.7 é superada.',
      idea: [
        'Edifícios vizinhos precisam de uma junta para não se chocarem num terremoto. A ASCE 7-22 §12.12.2 e a EN 1998-1 §4.4.2.7 a dimensionam combinando os dois deslocamentos de projeto como a raiz quadrada da soma dos seus quadrados, SRSS, e o Eurocódigo 8 permite reduzi-la a 0,7 vez a SRSS quando os pavimentos coincidem. Como os dois edifícios sentem o mesmo solo, seria de esperar que o próprio espectro de projeto os impedisse de oscilar totalmente fora de fase.',
        'O artigo encontra o pior caso exato: o maior deslocamento relativo de dois osciladores lineares entre todos os movimentos do solo cuja resposta fica dentro do espectro. Para edifícios pouco amortecidos ele depende de um único número, a dessintonia, que compara a diferença de frequências com o amortecimento. Se só os dois edifícios são restringidos, o pior caso tem uma fórmula exata em dois regimes; com valores espectrais iguais vale √2 vezes a regra limite de diferença espectral (DDC) e cruza a SRSS exatamente na dessintonia 1.',
        'Restringir todos os períodos intermediários reduz o pior caso, mas não o bastante. Certificados de aritmética intervalar situam o primeiro cruzamento da SRSS entre as dessintonias 1,20 e 1,24, uma diferença de períodos de 12,0% a 12,4% do período médio com 5% de amortecimento. Além disso a SRSS é superada, e a redução para 0,7 vez a SRSS falha ainda antes, diante de um único tom estacionário.',
      ],
      findings: [
        { value: '√2 vezes DDC', text: 'O pior caso exato de dois osciladores com valores espectrais iguais, 2δ/√(1 + δ²) em unidades do deslocamento espectral, onde δ é a dessintonia; ele atinge a SRSS em δ = 1.' },
        { value: '1,20 a 1,24', text: 'Intervalo certificado para a dessintonia em que o pior caso com todo o espectro atinge a SRSS pela primeira vez, uma diferença de períodos de cerca de 12% com 5% de amortecimento.' },
        { value: '1,31 × SRSS', text: 'Um movimento do solo certificado, com 5% de amortecimento, que respeita o espectro do EC8 ou da ASCE 7-22 em todos os períodos afasta edifícios com períodos de 1,2 s e 0,6 s em cerca de 1,31 vez a SRSS, por volta de 97,6% da soma simples D1 + D2.' },
        { value: '61% a 73%', text: 'Fração de 149 movimentos do solo registrados de 21 terremotos cujo afastamento supera a própria SRSS, nos cinco pares de períodos 2:1 com 5% de amortecimento; no par próximo de 1,0 s e 1,2 s, só 5 de 149 superam.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: afastamento de pico normalizado contra a dessintonia adimensional, de 0 a 3,5, com linhas horizontais para a SRSS em √2 e para a regra do Eurocódigo 8 em 0,7 vez a SRSS. O pior caso de dois osciladores atinge a SRSS na dessintonia 1; a curva com todo o espectro fica abaixo dela e atinge a SRSS entre 1,20 e 1,24; o tom único no ponto médio chega a um máximo de 1 e depois cai, e a curva DDC corre a 1/√2 da curva de dois osciladores. Direita: em escala logarítmica contra a dessintonia inversa, quanto cada cota fica acima do tom no ponto médio: o excesso de dois osciladores encolhe como o cubo da dessintonia, enquanto o excesso com todo o espectro encolhe exponencialmente, espremido entre duas cotas exponenciais.',
      figureCaption: 'O afastamento exato no pior caso para dois osciladores atinge a regra SRSS na dessintonia 1; restringir todo o espectro o reduz, mas ele ainda atinge a SRSS entre 1,20 e 1,24 (esquerda). Com dessintonia pequena, o pior caso com todo o espectro se aproxima exponencialmente rápido de um único tom estacionário (direita).',
      machine: [
        'A biblioteca em Lean 4 SeismicJointSeparation reúne 117 declarações provadas (50 teoremas e 67 lemas) em 5 arquivos, com 0 sorry.',
        'Ela cobre o operador de envoltória lenta, a realização por um único tom da fórmula de dois regimes, a identidade √2 com o DDC, a cota fechada do ponto médio e a testemunha explícita com uma protuberância. O teorema de dualidade, os argumentos de compacidade e os certificados intervalares são provados à mão ou verificados em Python, e marcados como tais.',
      ],
      numerical: [
        'Quatro pacotes de certificados com aritmética intervalar e arredondamento para fora, conferidos por um verificador independente, fixam o cruzamento da SRSS e as testemunhas periódicas; um estudo com 149 movimentos do solo registrados de 21 terremotos em 45 pares de períodos mostra como as superações crescem com a dessintonia.',
      ],
      limits: 'Osciladores lineares elásticos de um grau de liberdade. As formas fechadas valem no limite de envoltória lenta com pouco amortecimento, e as testemunhas periódicas são de regime permanente; ficam de fora o escoamento, os modos superiores, a torção, a interação solo–estrutura e o próprio impacto. A SRSS continua sendo uma referência normativa e não uma cota demonstrada, enquanto a soma simples D1 + D2 é sempre uma cota determinística segura.',
    },
  },
};
