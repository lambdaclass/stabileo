import type { StabileoPaper } from './types';

export const frictionPendulum: StabileoPaper = {
  paperId: 'carrone-2026-friction-pendulum',
  folder: 'tier-a/07-friction-pendulum-arias',
  lean: 'FrictionIsolator',
  figure: { base: 'stabileo-papers/p07-friction-pendulum', w: 1600, h: 735 },
  copy: {
    en: {
      headline: 'The factor of two that equivalent damping misses',
      summary: 'The paper finds the least ground-motion energy that drives a friction-pendulum isolator to its displacement limit: one push is best when friction is high, more and more back-and-forth swings win as friction drops, and the usual equivalent-damping estimate comes out at about half the true value.',
      idea: [
        'Picture a building resting on friction-pendulum isolators: it slides on a curved dish, friction absorbs energy and gravity pulls it back to the center. Designers size the dish and the gap around the building for a target displacement D. The paper asks for the least ground-motion energy, measured as Arias intensity, that can drive the isolator from rest to that displacement, among all possible shakings of any shape and length.',
        'Everything depends on one number, μ = μf·R/D: the friction coefficient times the dish radius, divided by the target displacement. Above μ = 0.37315 the cheapest way is a single push in one direction. Below it, swinging back and forth becomes cheaper, and as μ falls the best number of reversals climbs one at a time, 1, 2, 3 and on without end, through sudden switches.',
        'Design methods often replace dry friction with an equivalent viscous damping matched at full displacement, after Den Hartog. For weak friction the exact minimum approaches 16μ/π, twice the 8μ/π that this equivalent-linear model gives: friction resists with full force from the first millimeter, while viscous damping barely resists the small early swings. On six example isolator designs, the equivalent-linear estimate falls short of the exact minimum by a factor of 1.90 to 1.97.',
      ],
      findings: [
        { value: 'μ = 0.37315', text: 'Above this normalized friction, a single push in one direction is the cheapest way to reach the displacement; exactly at it, a push and a motion with one reversal cost the same.' },
        { value: '2×', text: 'As friction goes to 0, the exact minimum approaches 16μ/π, exactly twice the equivalent-linear (Den Hartog) prediction of 8μ/π.' },
        { value: '1.90× to 1.97×', text: 'How much more Arias intensity six example isolator designs, from a nuclear plant to an LNG tank, need than equivalent linearization predicts.' },
        { value: 'Infinite cascade', text: 'As friction falls, the best number of reversals passes through every whole number, switching suddenly at μ = 0.3732, 0.2106, 0.1475 and so on toward 0.' },
      ],
      figureAlt: 'Two plots against the normalized friction μ, from 0 to 0.5. Left: the minimum Arias intensity divided by μ. The exact curve, with a small kink at each switching point, approaches a horizontal line at 16/π = 5.093 as friction goes to 0, inside a shaded band of proved bounds for low friction; the one-push curve matches it above μ = 0.37315 and climbs off the top of the plot at low friction. A dotted line marks a universal lower bound of 4, and a dash-dotted line at 8/π ≈ 2.55 marks the equivalent-linear prediction, with a double arrow showing the factor of two. Right: the size of the first swing of the optimal motion. It is 0 above μ = 0.37315, where one push is best, jumps there to 0.453, and then follows a sawtooth of branches with 1, 2, 3 and 4 reversals, always above a shaded sticking zone where the swing would be smaller than μ.',
      figureCaption: 'For weak friction the exact minimum approaches twice the equivalent-linear prediction (left); the optimal motion switches suddenly from one push to more and more reversals as friction falls (right).',
      machine: [
        'The Lean 4 library FrictionIsolator holds 135 proved declarations (41 theorems and 94 lemmas) in 5 files, with 0 sorry.',
        'Lean checks the single-swing costs, the existence and uniqueness of the first switch between one push and one reversal, the weak-friction limit 16μ/π and the factor of two; the rest of the cascade and the extension to every possible shaking are proved by hand in the paper.',
      ],
      numerical: [
        'A Python suite with 65-digit interval arithmetic certifies the first 10 switching points, and an independent RK4 integration of the optimal waveforms, with up to 49 reversals, matches the exact energies to within 3.4 × 10⁻¹⁴.',
      ],
      limits: 'Constant dry Coulomb friction on a single spherical surface with small-angle geometry, shaking in one horizontal direction with no vertical component, and no limit on duration. For low friction the worst case is a long, perfectly tuned resonant buildup, so these minimums are exact floors for auditing design methods, not predictions for a real earthquake.',
    },
    es: {
      headline: 'El factor de dos que el amortiguamiento equivalente no ve',
      summary: 'El artículo encuentra la menor energía del movimiento del suelo que lleva un aislador de péndulo friccional hasta su desplazamiento límite: con fricción alta conviene un solo empujón, a medida que la fricción baja ganan cada vez más idas y vueltas, y la estimación habitual con amortiguamiento equivalente da cerca de la mitad del valor real.',
      idea: [
        'Imaginá un edificio apoyado sobre aisladores de péndulo friccional: desliza sobre un plato curvo, la fricción disipa energía y la gravedad lo devuelve al centro. Los proyectistas dimensionan el plato y la junta alrededor del edificio para un desplazamiento objetivo D. El artículo busca la menor energía del movimiento del suelo, medida como intensidad de Arias, capaz de llevar el aislador desde el reposo hasta ese desplazamiento, entre todas las sacudidas posibles de cualquier forma y duración.',
        'Todo depende de un solo número, μ = μf·R/D: el coeficiente de fricción por el radio del plato, dividido por el desplazamiento objetivo. Por encima de μ = 0,37315, lo más barato es un solo empujón en un sentido. Por debajo, ir y volver pasa a ser más barato, y a medida que μ baja el mejor número de inversiones sube de a uno, 1, 2, 3 y así sin fin, con saltos bruscos.',
        'Los métodos de diseño suelen reemplazar la fricción seca por un amortiguamiento viscoso equivalente ajustado al desplazamiento máximo, siguiendo a Den Hartog. Con fricción débil, el mínimo exacto se acerca a 16μ/π, el doble de los 8μ/π que da ese modelo lineal equivalente: la fricción resiste con toda su fuerza desde el primer milímetro, mientras que el amortiguamiento viscoso apenas frena las primeras oscilaciones chicas. En seis diseños de aisladores de ejemplo, la estimación lineal equivalente se queda corta respecto del mínimo exacto por un factor de 1,90 a 1,97.',
      ],
      findings: [
        { value: 'μ = 0,37315', text: 'Por encima de esta fricción normalizada, un solo empujón en un sentido es la forma más barata de llegar al desplazamiento; justo en ese valor, un empujón y un movimiento con una inversión cuestan lo mismo.' },
        { value: '2×', text: 'Cuando la fricción tiende a 0, el mínimo exacto se acerca a 16μ/π, exactamente el doble de la predicción lineal equivalente (Den Hartog) de 8μ/π.' },
        { value: '1,90× a 1,97×', text: 'Cuánta más intensidad de Arias necesitan seis diseños de aisladores de ejemplo, de una central nuclear a un tanque de GNL, que lo que predice la linealización equivalente.' },
        { value: 'Cascada infinita', text: 'A medida que baja la fricción, el mejor número de inversiones pasa por todos los enteros, con saltos bruscos en μ = 0,3732, 0,2106, 0,1475 y así siguiendo hacia 0.' },
      ],
      figureAlt: 'Dos gráficos contra la fricción normalizada μ, de 0 a 0,5. Izquierda: la intensidad de Arias mínima dividida por μ. La curva exacta, con un pequeño quiebre en cada punto de salto, se acerca a una línea horizontal en 16/π = 5,093 cuando la fricción tiende a 0, dentro de una banda sombreada de cotas demostradas para fricción baja; la curva de un solo empujón coincide con ella por encima de μ = 0,37315 y se sale por arriba del gráfico con fricción baja. Una línea punteada marca una cota inferior universal de 4, y una línea de trazo y punto en 8/π ≈ 2,55 marca la predicción lineal equivalente, con una flecha doble que muestra el factor de dos. Derecha: el tamaño de la primera oscilación del movimiento óptimo. Vale 0 por encima de μ = 0,37315, donde conviene un solo empujón, salta ahí a 0,453 y después sigue un diente de sierra de ramas con 1, 2, 3 y 4 inversiones, siempre por encima de una zona sombreada de adherencia donde la oscilación sería menor que μ.',
      figureCaption: 'Con fricción débil, el mínimo exacto se acerca al doble de la predicción lineal equivalente (izquierda); el movimiento óptimo cambia de golpe de un solo empujón a cada vez más inversiones a medida que baja la fricción (derecha).',
      machine: [
        'La biblioteca de Lean 4 FrictionIsolator reúne 135 declaraciones demostradas (41 teoremas y 94 lemas) en 5 archivos, con 0 sorry.',
        'Lean verifica los costos de una sola oscilación, la existencia y unicidad del primer salto entre un empujón y una inversión, el límite de fricción débil 16μ/π y el factor de dos; el resto de la cascada y la extensión a toda sacudida posible se demuestran a mano en el artículo.',
      ],
      numerical: [
        'Un conjunto de scripts de Python con aritmética de intervalos de 65 dígitos certifica los primeros 10 puntos de salto, y una integración RK4 independiente de las señales óptimas, con hasta 49 inversiones, coincide con las energías exactas con un error menor que 3,4 × 10⁻¹⁴.',
      ],
      limits: 'Fricción de Coulomb seca y constante sobre una sola superficie esférica con geometría de ángulos chicos, sacudida en una dirección horizontal sin componente vertical y sin límite de duración. Con fricción baja, el peor caso es una amplificación resonante larga y perfectamente sincronizada, así que estos mínimos son pisos exactos para auditar métodos de diseño, no predicciones para un terremoto real.',
    },
    pt: {
      headline: 'O fator de dois que o amortecimento equivalente não enxerga',
      summary: 'O artigo encontra a menor energia do movimento do solo que leva um isolador de pêndulo de atrito até o deslocamento limite: com atrito alto, um único empurrão é o melhor, à medida que o atrito cai vencem cada vez mais idas e vindas, e a estimativa usual com amortecimento equivalente dá cerca da metade do valor real.',
      idea: [
        'Imagine um edifício apoiado sobre isoladores de pêndulo de atrito: ele desliza sobre um prato curvo, o atrito dissipa energia e a gravidade o traz de volta ao centro. Os projetistas dimensionam o prato e a folga ao redor do edifício para um deslocamento alvo D. O artigo procura a menor energia do movimento do solo, medida como intensidade de Arias, capaz de levar o isolador do repouso até esse deslocamento, entre todas as excitações possíveis de qualquer forma e duração.',
        'Tudo depende de um único número, μ = μf·R/D: o coeficiente de atrito vezes o raio do prato, dividido pelo deslocamento alvo. Acima de μ = 0,37315, o caminho mais barato é um único empurrão num sentido. Abaixo dele, ir e voltar passa a ser mais barato, e à medida que μ cai o melhor número de reversões sobe de um em um, 1, 2, 3 e assim por diante sem fim, com saltos bruscos.',
        'Os métodos de projeto costumam trocar o atrito seco por um amortecimento viscoso equivalente ajustado no deslocamento máximo, seguindo Den Hartog. Com atrito fraco, o mínimo exato se aproxima de 16μ/π, o dobro dos 8μ/π que esse modelo linear equivalente fornece: o atrito resiste com força total desde o primeiro milímetro, enquanto o amortecimento viscoso mal freia as primeiras oscilações pequenas. Em seis projetos de isoladores de exemplo, a estimativa linear equivalente fica abaixo do mínimo exato por um fator de 1,90 a 1,97.',
      ],
      findings: [
        { value: 'μ = 0,37315', text: 'Acima desse atrito normalizado, um único empurrão num sentido é a forma mais barata de chegar ao deslocamento; exatamente nesse valor, um empurrão e um movimento com uma reversão custam o mesmo.' },
        { value: '2×', text: 'Quando o atrito tende a 0, o mínimo exato se aproxima de 16μ/π, exatamente o dobro da previsão linear equivalente (Den Hartog) de 8μ/π.' },
        { value: '1,90× a 1,97×', text: 'Quanto mais intensidade de Arias seis projetos de isoladores de exemplo, de uma usina nuclear a um tanque de GNL, precisam do que a linearização equivalente prevê.' },
        { value: 'Cascata infinita', text: 'À medida que o atrito cai, o melhor número de reversões passa por todos os inteiros, com saltos bruscos em μ = 0,3732, 0,2106, 0,1475 e assim por diante em direção a 0.' },
      ],
      figureAlt: 'Dois gráficos contra o atrito normalizado μ, de 0 a 0,5. Esquerda: a intensidade de Arias mínima dividida por μ. A curva exata, com uma pequena quebra em cada ponto de salto, se aproxima de uma linha horizontal em 16/π = 5,093 quando o atrito tende a 0, dentro de uma faixa sombreada de limites provados para atrito baixo; a curva de um único empurrão coincide com ela acima de μ = 0,37315 e sai pelo topo do gráfico com atrito baixo. Uma linha pontilhada marca um limite inferior universal de 4, e uma linha de traço e ponto em 8/π ≈ 2,55 marca a previsão linear equivalente, com uma seta dupla mostrando o fator de dois. Direita: o tamanho da primeira oscilação do movimento ótimo. Vale 0 acima de μ = 0,37315, onde um único empurrão é o melhor, salta ali para 0,453 e depois segue um dente de serra de ramos com 1, 2, 3 e 4 reversões, sempre acima de uma zona sombreada de aderência onde a oscilação seria menor que μ.',
      figureCaption: 'Com atrito fraco, o mínimo exato se aproxima do dobro da previsão linear equivalente (esquerda); o movimento ótimo muda de repente de um único empurrão para cada vez mais reversões à medida que o atrito cai (direita).',
      machine: [
        'A biblioteca em Lean 4 FrictionIsolator reúne 135 declarações provadas (41 teoremas e 94 lemas) em 5 arquivos, com 0 sorry.',
        'O Lean verifica os custos de uma única oscilação, a existência e a unicidade do primeiro salto entre um empurrão e uma reversão, o limite de atrito fraco 16μ/π e o fator de dois; o resto da cascata e a extensão para toda excitação possível são provados à mão no artigo.',
      ],
      numerical: [
        'Um conjunto de scripts em Python com aritmética de intervalos de 65 dígitos certifica os primeiros 10 pontos de salto, e uma integração RK4 independente dos sinais ótimos, com até 49 reversões, coincide com as energias exatas com erro menor que 3,4 × 10⁻¹⁴.',
      ],
      limits: 'Atrito de Coulomb seco e constante sobre uma única superfície esférica com geometria de pequenos ângulos, excitação numa direção horizontal sem componente vertical e sem limite de duração. Com atrito baixo, o pior caso é uma amplificação ressonante longa e perfeitamente sincronizada, então esses mínimos são pisos exatos para auditar métodos de projeto, não previsões para um terremoto real.',
    },
  },
};
