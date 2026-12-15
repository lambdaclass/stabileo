import type { StabileoPaper } from './types';

export const worstCaseSeismicEnergy: StabileoPaper = {
  paperId: 'carrone-2026-worst-case-seismic-energy',
  folder: 'tier-b/05-universal-seismic-energy',
  lean: null,
  figure: { base: 'stabileo-papers/p05-powerlaw', w: 1600, h: 605 },
  copy: {
    en: {
      headline: 'When equivalent linearization gets earthquake energy wrong, and in which direction',
      summary: 'Replacing a nonlinear damper by an equivalent linear one misjudges the least earthquake energy needed for failure by an exact factor 2/(α + 1): on the safe side for friction and sub-linear fluid dampers, exact only for linear viscous damping, and on the unsafe side for super-linear drag.',
      idea: [
        'Engineers often replace friction, fluid dampers, rocking or yielding by an equivalent linear viscous oscillator whose damping matches one steady cycle at the failure amplitude. A separate tradition, critical excitation, asks for the least ground-motion energy, measured by Arias intensity, that can drive a structure to failure.',
        'For a linear viscous oscillator the two approaches agree. This paper shows that the agreement is the exception. When damping is weak, the worst-case energy depends on how damping acts along the whole climb from rest to failure, not only at the failure amplitude where linearization freezes it.',
        'For dampers whose force grows like the velocity to a power α, that single idea gives a closed formula: the true worst-case energy is 2/(α + 1) times the linearized estimate. Friction (α = 0) and sub-linear fluid dampers dissipate relatively more at small amplitudes, so the estimate is on the safe side; quadratic drag (α = 2) dissipates mostly near the end, so the estimate is unsafe.',
      ],
      findings: [
        { value: '2×', text: 'For Coulomb friction (α = 0) the true worst-case energy is twice the equivalent-linear estimate, so the estimate is conservative; it is also conservative for sub-linear seismic fluid dampers, with α between 0.3 and 0.5.' },
        { value: '1×', text: 'Equivalent linearization is exact only for linear viscous damping, α = 1.' },
        { value: '0.67×', text: 'For quadratic drag (α = 2) the true energy is only 2/3 of the estimate: equivalent linearization is unconservative for super-linear dampers.' },
        { value: '2.75×', text: 'Extended to rocking blocks with impacts, the same idea gives a 2.75 times weak-loss energy reserve over linearization frozen on one orbit, in the slender limit.' },
      ],
      figureAlt: 'Two plots. Left: the ratio between the true worst-case energy and the equivalent-linear estimate against the damper velocity exponent α from 0 to 3, following the curve 2/(α + 1), with the region above 1 shaded as conservative, the region below 1 shaded as unconservative, and numerical reference points on the curve. Right: dimensionless failure energy against α for 149 historical records from 21 earthquakes, showing the catalog minimum, the 10th percentile, the weak-loss law and the constant equivalent-linear comparator.',
      figureCaption: 'The exact law 2/(α + 1): equivalent linearization is on the safe side for α below 1 and on the unsafe side above it (left). Recorded ground motions also depart from the linearized prediction (right).',
      machine: [
        'This paper has no Lean 4 library: its theorems are proved by hand in the manuscript, and every headline claim is tagged as a theorem, a formal asymptotic prediction, a numerical replay or a catalog audit.',
      ],
      numerical: [
        'Adjoint and RK4 numerical controls at finite damping check the weak-dissipation law along the curve.',
        'A catalog audit on 149 historical accelerograms from 21 earthquakes, with a 2.005 times drop in the catalog-minimum energy across α from 0 to 2 and a 149/149 discrete Fourier uplift consistency check.',
      ],
      limits: 'The breakdown law is a theorem in the weak-dissipation limit for single oscillators with velocity-power dampers. Colored-noise effects are a formal asymptotic prediction, multi-degree-of-freedom friction and bilinear ratcheting are numerical replays, and the +12.7% self-centering advantage at the catalog minimum flips if the 1999 Chi-Chi record is excluded.',
    },
    es: {
      headline: 'Cuándo la linealización equivalente se equivoca con la energía sísmica, y en qué sentido',
      summary: 'Reemplazar un amortiguador no lineal por uno lineal equivalente juzga mal la mínima energía sísmica necesaria para la falla en un factor exacto 2/(α + 1): del lado seguro para la fricción y los amortiguadores fluidos sublineales, exacto solo para el amortiguamiento viscoso lineal, y del lado inseguro para el arrastre superlineal.',
      idea: [
        'Los ingenieros suelen reemplazar la fricción, los amortiguadores fluidos, el cabeceo o la fluencia por un oscilador viscoso lineal equivalente cuyo amortiguamiento iguala un ciclo estacionario en la amplitud de falla. Otra tradición, la de la excitación crítica, busca la mínima energía del movimiento del suelo, medida con la intensidad de Arias, capaz de llevar una estructura a la falla.',
        'En un oscilador viscoso lineal los dos enfoques coinciden. Este artículo muestra que esa coincidencia es la excepción. Cuando el amortiguamiento es débil, la energía del peor caso depende de cómo actúa el amortiguamiento durante toda la subida desde el reposo hasta la falla, no solo en la amplitud de falla donde la linealización lo congela.',
        'Para amortiguadores cuya fuerza crece como la velocidad elevada a una potencia α, esa sola idea da una fórmula cerrada: la verdadera energía del peor caso es 2/(α + 1) veces la estimación linealizada. La fricción (α = 0) y los amortiguadores fluidos sublineales disipan relativamente más en amplitudes chicas, así que la estimación queda del lado seguro; el arrastre cuadrático (α = 2) disipa sobre todo cerca del final, así que la estimación es insegura.',
      ],
      findings: [
        { value: '2×', text: 'Con fricción de Coulomb (α = 0), la verdadera energía del peor caso es el doble de la estimación lineal equivalente, así que la estimación es conservadora; también lo es para amortiguadores fluidos sísmicos sublineales, con α entre 0,3 y 0,5.' },
        { value: '1×', text: 'La linealización equivalente es exacta solo para el amortiguamiento viscoso lineal, α = 1.' },
        { value: '0,67×', text: 'Con arrastre cuadrático (α = 2), la verdadera energía es solo 2/3 de la estimación: la linealización equivalente no es conservadora para amortiguadores superlineales.' },
        { value: '2,75×', text: 'Extendida a bloques que cabecean con impactos, la misma idea da una reserva de energía de 2,75 veces, con pérdidas débiles, frente a la linealización congelada en una órbita, en el límite esbelto.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: el cociente entre la verdadera energía del peor caso y la estimación lineal equivalente contra el exponente de velocidad del amortiguador α de 0 a 3, que sigue la curva 2/(α + 1), con la región por encima de 1 sombreada como conservadora, la región por debajo de 1 sombreada como no conservadora, y puntos numéricos de referencia sobre la curva. Derecha: energía de falla adimensional contra α para 149 registros históricos de 21 terremotos, con el mínimo del catálogo, el percentil 10, la ley de pérdidas débiles y el comparador lineal equivalente constante.',
      figureCaption: 'La ley exacta 2/(α + 1): la linealización equivalente queda del lado seguro con α por debajo de 1 y del lado inseguro por encima (izquierda). Los registros sísmicos reales también se apartan de la predicción linealizada (derecha).',
      machine: [
        'Este artículo no tiene biblioteca de Lean 4: sus teoremas se demuestran a mano en el manuscrito, y cada resultado principal está etiquetado como teorema, predicción asintótica formal, repetición numérica o auditoría de catálogo.',
      ],
      numerical: [
        'Controles numéricos adjuntos y RK4 con amortiguamiento finito verifican la ley de disipación débil a lo largo de la curva.',
        'Una auditoría de catálogo con 149 acelerogramas históricos de 21 terremotos, con una caída de 2,005 veces en la energía mínima del catálogo para α de 0 a 2 y un control de consistencia de levantamiento con la transformada discreta de Fourier en 149/149 registros.',
      ],
      limits: 'La ley de quiebre es un teorema en el límite de disipación débil para osciladores simples con amortiguadores de potencia de la velocidad. Los efectos de ruido coloreado son una predicción asintótica formal, la fricción con varios grados de libertad y el trinquete bilineal son repeticiones numéricas, y la ventaja autocentrante de +12,7% en el mínimo del catálogo se invierte si se excluye el registro de Chi-Chi de 1999.',
    },
    pt: {
      headline: 'Quando a linearização equivalente erra a energia sísmica, e em que sentido',
      summary: 'Substituir um amortecedor não linear por um linear equivalente julga mal a menor energia sísmica necessária para a falha por um fator exato 2/(α + 1): do lado seguro para o atrito e os amortecedores fluidos sublineares, exato apenas para o amortecimento viscoso linear, e do lado inseguro para o arrasto superlinear.',
      idea: [
        'Os engenheiros costumam substituir o atrito, os amortecedores fluidos, o balanço ou o escoamento por um oscilador viscoso linear equivalente cujo amortecimento iguala um ciclo estacionário na amplitude de falha. Outra tradição, a da excitação crítica, procura a menor energia do movimento do solo, medida pela intensidade de Arias, capaz de levar uma estrutura à falha.',
        'Num oscilador viscoso linear as duas abordagens coincidem. Este artigo mostra que essa coincidência é a exceção. Quando o amortecimento é fraco, a energia do pior caso depende de como o amortecimento age durante toda a subida do repouso até a falha, e não só na amplitude de falha onde a linearização o congela.',
        'Para amortecedores cuja força cresce como a velocidade elevada a uma potência α, essa única ideia dá uma fórmula fechada: a verdadeira energia do pior caso é 2/(α + 1) vezes a estimativa linearizada. O atrito (α = 0) e os amortecedores fluidos sublineares dissipam relativamente mais em amplitudes pequenas, então a estimativa fica do lado seguro; o arrasto quadrático (α = 2) dissipa sobretudo perto do fim, então a estimativa é insegura.',
      ],
      findings: [
        { value: '2×', text: 'Com atrito de Coulomb (α = 0), a verdadeira energia do pior caso é o dobro da estimativa linear equivalente, então a estimativa é conservadora; ela também é conservadora para amortecedores fluidos sísmicos sublineares, com α entre 0,3 e 0,5.' },
        { value: '1×', text: 'A linearização equivalente é exata apenas para o amortecimento viscoso linear, α = 1.' },
        { value: '0,67×', text: 'Com arrasto quadrático (α = 2), a verdadeira energia é só 2/3 da estimativa: a linearização equivalente não é conservadora para amortecedores superlineares.' },
        { value: '2,75×', text: 'Estendida a blocos que balançam com impactos, a mesma ideia dá uma reserva de energia de 2,75 vezes, com perdas fracas, frente à linearização congelada numa órbita, no limite esbelto.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: a razão entre a verdadeira energia do pior caso e a estimativa linear equivalente contra o expoente de velocidade do amortecedor α de 0 a 3, seguindo a curva 2/(α + 1), com a região acima de 1 sombreada como conservadora, a região abaixo de 1 sombreada como não conservadora, e pontos numéricos de referência sobre a curva. Direita: energia de falha adimensional contra α para 149 registros históricos de 21 terremotos, com o mínimo do catálogo, o percentil 10, a lei de perdas fracas e o comparador linear equivalente constante.',
      figureCaption: 'A lei exata 2/(α + 1): a linearização equivalente fica do lado seguro com α abaixo de 1 e do lado inseguro acima (esquerda). Os registros sísmicos reais também se afastam da previsão linearizada (direita).',
      machine: [
        'Este artigo não tem biblioteca em Lean 4: seus teoremas são provados à mão no manuscrito, e cada resultado principal está marcado como teorema, previsão assintótica formal, reprodução numérica ou auditoria de catálogo.',
      ],
      numerical: [
        'Controles numéricos adjuntos e RK4 com amortecimento finito verificam a lei de dissipação fraca ao longo da curva.',
        'Uma auditoria de catálogo com 149 acelerogramas históricos de 21 terremotos, com uma queda de 2,005 vezes na energia mínima do catálogo para α de 0 a 2 e uma verificação de consistência de levantamento com a transformada discreta de Fourier em 149/149 registros.',
      ],
      limits: 'A lei de quebra é um teorema no limite de dissipação fraca para osciladores simples com amortecedores de potência da velocidade. Os efeitos de ruído colorido são uma previsão assintótica formal, o atrito com vários graus de liberdade e a catraca bilinear são reproduções numéricas, e a vantagem autocentrante de +12,7% no mínimo do catálogo se inverte se o registro de Chi-Chi de 1999 for excluído.',
    },
  },
};
