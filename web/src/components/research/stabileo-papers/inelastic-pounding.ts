import type { StabileoPaper } from './types';

export const inelasticPounding: StabileoPaper = {
  paperId: 'carrone-2026-inelastic-pounding',
  folder: 'tier-a/19-nonlinear-seismic-pounding',
  lean: 'NonlinearPounding',
  figure: { base: 'stabileo-papers/p19-pounding', w: 1600, h: 961 },
  copy: {
    en: {
      headline: 'Why buildings with the same period can still pound',
      summary: 'Two identical buildings side by side sway together, but when one yields and the other does not, they can move apart far more than the usual SRSS separation rule predicts.',
      idea: [
        'Codes ask for a gap between neighboring buildings so they do not hit each other in an earthquake. A common rule combines the two peak displacements as the square root of the sum of their squares, SRSS. Two identical linear buildings never pound at all: they move in lockstep.',
        'This paper shows that yielding breaks that cancellation. If one building yields while its neighbor stays elastic, even with the same elastic period, the yielded one drifts and stays shifted while the other swings back, and the gap between them can open well beyond SRSS.',
        'Five exact theorems explain the mechanisms. Simulations with four hysteretic models under 149 recorded ground motions, and an independent check in OpenSeesPy, show how often it happens.',
      ],
      findings: [
        { value: '55.7% to 63.1%', text: 'Records on which the SRSS of the achieved peaks is exceeded for the elastic-perfectly plastic, modified Clough and self-centering models, with one building elastic and the other designed for a strength reduction factor of 6, both with a 1.0 s period.' },
        { value: '0 violations', text: 'A universal play-operator bound held in all 2,384 record–configuration pairs, and in all 1,043 of a second study.' },
        { value: 'Below SRSS', text: 'The equivalent-linear DDC estimate always lies below SRSS, so wherever SRSS is exceeded, DDC is exceeded too.' },
        { value: '1,341', text: 'OpenSeesPy 3.8.0 shear-chain histories confirm the trend in multi-story models.' },
      ],
      figureAlt: 'Four panels. Top: displacement histories of an elastic building and its neighbor under a 2011 Christchurch record; a yielding neighbor drifts and stays shifted while the elastic one swings back, and a self-centering neighbor swings out of phase, so the separation peaks at 1.37 times SRSS in both cases. Bottom: two-lobe pulses screened against the ASCE 7-22 spectrum, and the separation they cause.',
      figureCaption: 'Under a 2011 Christchurch record, the elastic building swings back while a yielding neighbor stays shifted (top left), or a self-centering neighbor swings out of phase (top right); either way their separation goes past the SRSS rule.',
      machine: [
        'The Lean 4 library NonlinearPounding holds 62 proved declarations (43 theorems and 19 lemmas), with 0 sorry.',
        'The paper states which of its statements are formalized in Lean and which are proved by hand.',
      ],
      numerical: [
        '149 recorded ground motions from 21 earthquakes and four hysteretic models, with 0 violations of the proved bounds in 2,384 and 1,043 record–configuration pairs.',
        'Independent OpenSeesPy 3.8.0 checks: single-oscillator parity on 12 records, and 1,341 shear-chain histories forming 894 paired comparisons.',
      ],
      limits: 'Planar single-oscillator and shear-chain models under uniform ground motion. They measure the separation demand before any impact, and leave out torsion, soil–structure interaction and the impact itself.',
    },
    es: {
      headline: 'Por qué edificios con el mismo período igual pueden chocar',
      summary: 'Dos edificios idénticos uno al lado del otro oscilan juntos, pero cuando uno fluye y el otro no, pueden separarse mucho más de lo que predice la regla habitual de separación SRSS.',
      idea: [
        'Los reglamentos piden una junta entre edificios vecinos para que no se golpeen en un terremoto. Una regla habitual combina los dos desplazamientos máximos como la raíz cuadrada de la suma de sus cuadrados, SRSS. Dos edificios lineales idénticos nunca chocan: se mueven al unísono.',
        'Este artículo muestra que la fluencia rompe esa cancelación. Si un edificio fluye y su vecino sigue elástico, aun con el mismo período elástico, el que fluyó se corre y queda desplazado mientras el otro vuelve, y la distancia entre ambos puede abrirse bastante más allá de SRSS.',
        'Cinco teoremas exactos explican los mecanismos. Simulaciones con cuatro modelos histeréticos bajo 149 registros sísmicos, y una verificación independiente en OpenSeesPy, muestran con qué frecuencia ocurre.',
      ],
      findings: [
        { value: '55,7% a 63,1%', text: 'Registros en los que se supera el SRSS de los picos alcanzados con los modelos elastoplástico perfecto, Clough modificado y autocentrante, con un edificio elástico y el otro diseñado para un factor de reducción de resistencia de 6, ambos con período de 1,0 s.' },
        { value: '0 violaciones', text: 'Una cota universal del operador de juego se cumplió en los 2.384 pares registro–configuración, y en los 1.043 de un segundo estudio.' },
        { value: 'Por debajo de SRSS', text: 'La estimación lineal equivalente DDC siempre queda por debajo de SRSS, así que donde se supera SRSS también se supera DDC.' },
        { value: '1.341', text: 'Historias de cadenas de corte en OpenSeesPy 3.8.0 confirman la tendencia en modelos de varios pisos.' },
      ],
      figureAlt: 'Cuatro paneles. Arriba: historias de desplazamiento de un edificio elástico y su vecino bajo un registro de Christchurch de 2011; un vecino que fluye se corre y queda desplazado mientras el elástico vuelve, y un vecino autocentrante oscila en contrafase, de modo que la separación llega a 1,37 veces SRSS en ambos casos. Abajo: pulsos de dos lóbulos filtrados contra el espectro de ASCE 7-22 y la separación que provocan.',
      figureCaption: 'Bajo un registro de Christchurch de 2011, el edificio elástico vuelve mientras un vecino que fluye queda desplazado (arriba a la izquierda), o un vecino autocentrante oscila en contrafase (arriba a la derecha); en ambos casos la separación supera la regla SRSS.',
      machine: [
        'La biblioteca de Lean 4 NonlinearPounding reúne 62 declaraciones demostradas (43 teoremas y 19 lemas), con 0 sorry.',
        'El artículo indica cuáles de sus enunciados están formalizados en Lean y cuáles se demuestran a mano.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos y cuatro modelos histeréticos, con 0 violaciones de las cotas demostradas en 2.384 y 1.043 pares registro–configuración.',
        'Verificaciones independientes en OpenSeesPy 3.8.0: coincidencia de osciladores simples en 12 registros, y 1.341 historias de cadenas de corte que forman 894 comparaciones apareadas.',
      ],
      limits: 'Modelos planos de oscilador simple y de cadena de corte bajo movimiento uniforme del suelo. Miden la demanda de separación antes de cualquier impacto, y dejan afuera la torsión, la interacción suelo–estructura y el impacto mismo.',
    },
    pt: {
      headline: 'Por que edifícios com o mesmo período ainda podem colidir',
      summary: 'Dois edifícios idênticos lado a lado oscilam juntos, mas quando um escoa e o outro não, eles podem se afastar muito mais do que prevê a regra usual de separação SRSS.',
      idea: [
        'As normas pedem uma junta entre edifícios vizinhos para que não se choquem num terremoto. Uma regra usual combina os dois deslocamentos máximos como a raiz quadrada da soma de seus quadrados, SRSS. Dois edifícios lineares idênticos nunca colidem: movem-se em sincronia.',
        'Este artigo mostra que o escoamento quebra esse cancelamento. Se um edifício escoa e o vizinho continua elástico, mesmo com o mesmo período elástico, o que escoou se desloca e fica deslocado enquanto o outro volta, e a distância entre eles pode se abrir bem além do SRSS.',
        'Cinco teoremas exatos explicam os mecanismos. Simulações com quatro modelos histeréticos sob 149 registros sísmicos, e uma verificação independente no OpenSeesPy, mostram com que frequência isso acontece.',
      ],
      findings: [
        { value: '55,7% a 63,1%', text: 'Registros em que o SRSS dos picos alcançados é superado com os modelos elastoplástico perfeito, Clough modificado e autocentrante, com um edifício elástico e o outro dimensionado para um fator de redução de resistência de 6, ambos com período de 1,0 s.' },
        { value: '0 violações', text: 'Um limite universal do operador de folga valeu em todos os 2.384 pares registro–configuração, e em todos os 1.043 de um segundo estudo.' },
        { value: 'Abaixo do SRSS', text: 'A estimativa linear equivalente DDC sempre fica abaixo do SRSS, então onde o SRSS é superado o DDC também é.' },
        { value: '1.341', text: 'Históricos de cadeias de cisalhamento no OpenSeesPy 3.8.0 confirmam a tendência em modelos de vários andares.' },
      ],
      figureAlt: 'Quatro painéis. Em cima: históricos de deslocamento de um edifício elástico e do vizinho sob um registro de Christchurch de 2011; um vizinho que escoa se desloca e fica deslocado enquanto o elástico volta, e um vizinho autocentrante oscila em oposição de fase, de modo que a separação chega a 1,37 vez o SRSS nos dois casos. Embaixo: pulsos de dois lóbulos filtrados contra o espectro da ASCE 7-22 e a separação que provocam.',
      figureCaption: 'Sob um registro de Christchurch de 2011, o edifício elástico volta enquanto um vizinho que escoa fica deslocado (em cima, à esquerda), ou um vizinho autocentrante oscila em oposição de fase (em cima, à direita); nos dois casos a separação passa da regra SRSS.',
      machine: [
        'A biblioteca em Lean 4 NonlinearPounding reúne 62 declarações provadas (43 teoremas e 19 lemas), com 0 sorry.',
        'O artigo indica quais de seus enunciados estão formalizados em Lean e quais são provados à mão.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos e quatro modelos histeréticos, com 0 violações dos limites provados em 2.384 e 1.043 pares registro–configuração.',
        'Verificações independentes no OpenSeesPy 3.8.0: coincidência de osciladores simples em 12 registros, e 1.341 históricos de cadeias de cisalhamento formando 894 comparações pareadas.',
      ],
      limits: 'Modelos planos de oscilador simples e de cadeia de cisalhamento sob movimento uniforme do solo. Medem a demanda de separação antes de qualquer impacto, e deixam de fora a torção, a interação solo–estrutura e o próprio impacto.',
    },
  },
};
