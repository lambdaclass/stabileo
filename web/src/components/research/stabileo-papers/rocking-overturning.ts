import type { StabileoPaper } from './types';

export const rockingOverturning: StabileoPaper = {
  paperId: 'carrone-2026-rocking-overturning',
  folder: 'tier-a/06-rocking-overturning',
  lean: 'RockingOverturning',
  figure: { base: 'stabileo-papers/p06-rocking', w: 1600, h: 770 },
  copy: {
    en: {
      headline: 'When rocking back and forth beats one big push',
      summary: 'For a rigid block rocking on its base, the paper finds the least earthquake energy that can overturn it: a single push is optimal while each impact keeps at most half of the rocking speed, and above that threshold repeated impacts can pump the block over with much less.',
      idea: [
        'Unanchored piers, parapets, stone columns and equipment racks often rock on their corners during an earthquake instead of bending. Each time the block slams back and pivots onto the other corner it loses speed; the restitution coefficient r is the fraction of its rotation speed that survives the impact. The paper asks for the least ground-motion energy, measured as Arias intensity, that can tip such a block over, among all possible shakings of any shape and length.',
        'With one push and no impacts, the minimum is exactly 2 in normalized units, reached by an exponentially decaying pulse; the best rectangular and half-sine pulses need 22.8% and 26.5% more. Rocking back and forth can only help if impacts waste little energy, and the paper proves a sharp threshold: for r up to 1/2 no shaking beats the single push, while for every r above 1/2 a single impact already does.',
        'Slender blocks lose very little at each impact, so r is close to 1, and well-timed shaking can pump them over in many small steps. As r approaches 1 the minimum shrinks in proportion to 1 − r with an exact constant, 5.50302. For rectangular blocks this makes the minimum Arias intensity fall with the fourth power of the slenderness angle: on a model of a 12 m tall bridge pier, a 57-impact waveform overturns it with at least 3.91 times less Arias intensity than the best single push.',
      ],
      findings: [
        { value: 'Exactly 2', text: 'The least normalized Arias intensity that overturns the block whenever the restitution r is at most 1/2. No shaking does better, however many impacts it uses.' },
        { value: '1 impact', text: 'For every restitution above 1/2, one impact already beats the single-push minimum: the threshold at r = 1/2 is sharp.' },
        { value: '12.96619 gα⁴/p', text: 'The minimum Arias intensity of a slender rectangular block, with α its slenderness angle and p its rocking frequency parameter, as α goes to 0 in the linearized model. A single push needs πgα²/p, which only falls with the square of α.' },
        { value: '≥ 7.24×', text: 'How much less Arias intensity a 124-impact waveform needs than the best single push on a monolithic block with the proportions of a Parthenon column, in the linearized model.' },
      ],
      figureAlt: 'Two plots. Left: normalized minimum Arias intensity against the restitution coefficient r, from 0.25 to 1. The curve is flat at 2 up to r = 1/2, marked by a vertical dashed line, then falls toward 0 as r approaches 1, inside a shaded band between a certified lower bound and a certified upper bound; a curve for constant-amplitude square waves lies above the band, and an inset sketches a block rocking on its corner. Right: the same minimum divided by 1 − r, for r from 0.6 to 1, converging to a horizontal line labelled 5.5030, with points from simulations of the full nonlinear equations a little above it.',
      figureCaption: 'The least normalized Arias intensity stays at 2 up to the threshold r = 1/2 and drops above it, between certified bounds (left); as r approaches 1 it shrinks like 1 − r times the constant 5.50302 (right).',
      machine: [
        'The Lean 4 library RockingOverturning holds 116 proved declarations (35 theorems and 81 lemmas) in 6 files, with 0 sorry.',
        'Lean checks the single-push minimum, the threshold at r = 1/2 for every finite chain of impacts, and the weak-loss limit; the value 5.50302 of its constant comes from high-precision quadrature, and the extension to histories with infinitely many swings is proved by hand in the paper.',
      ],
      numerical: [
        'Python scripts with 60- to 80-digit outward-rounded interval arithmetic certify every bound in the paper’s tables, an independent RK4 integration re-checks each witness waveform, and numerical shooting on the full nonlinear rocking equations compares chains of up to 372 impacts.',
      ],
      limits: 'The theorems cover the linearized pure-rocking model of a slender rigid block on a rigid base: no sliding, bouncing or vertical shaking, and shaking of any shape and length. Above r = 1/2 the exact minimum is bracketed between certified bounds, not known in closed form, and near r = 1 the worst case uses more than 100 synchronized impacts, which real earthquakes rarely deliver. Simulations of the full nonlinear equations stay within 0.90% of the linear model at α = 0.10 rad, but no nonlinear theorem is proved.',
    },
    es: {
      headline: 'Cuando cabecear de un lado a otro le gana a un solo empujón',
      summary: 'Para un bloque rígido que cabecea sobre su base, el artículo encuentra la menor energía sísmica capaz de volcarlo: un solo empujón es óptimo mientras cada impacto conserve como mucho la mitad de la velocidad de giro, y por encima de ese umbral los impactos repetidos pueden volcarlo con mucho menos.',
      idea: [
        'Pensá en pilas de puente, parapetos, columnas de piedra o racks de equipos sin anclar: en un terremoto suelen cabecear sobre sus esquinas en vez de flexionarse. Cada vez que el bloque vuelve a golpear y pivota sobre la otra esquina pierde velocidad; el coeficiente de restitución r es la fracción de su velocidad de giro que sobrevive al impacto. El artículo busca la menor energía del movimiento del suelo, medida como intensidad de Arias, capaz de volcar un bloque así, entre todas las sacudidas posibles de cualquier forma y duración.',
        'Con un solo empujón y sin impactos, el mínimo vale exactamente 2 en unidades normalizadas y lo alcanza un pulso que decae exponencialmente; los mejores pulsos rectangular y de medio seno necesitan 22,8% y 26,5% más. Cabecear de un lado a otro solo puede ayudar si los impactos desperdician poca energía, y el artículo demuestra un umbral nítido: para r hasta 1/2 ninguna sacudida mejora el empujón único, mientras que para todo r mayor que 1/2 ya lo mejora un único impacto.',
        'Los bloques esbeltos pierden muy poco en cada impacto, así que r queda cerca de 1, y una sacudida bien sincronizada puede volcarlos en muchos pasos chicos. Cuando r se acerca a 1, el mínimo se achica en proporción a 1 − r con una constante exacta, 5,50302. Para bloques rectangulares, esto hace que la intensidad de Arias mínima caiga con la cuarta potencia del ángulo de esbeltez: en el modelo de una pila de puente de 12 m de alto, una señal de 57 impactos la vuelca con al menos 3,91 veces menos intensidad de Arias que el mejor empujón único.',
      ],
      findings: [
        { value: 'Exactamente 2', text: 'La menor intensidad de Arias normalizada que vuelca el bloque cuando la restitución r es como mucho 1/2. Ninguna sacudida lo mejora, use los impactos que use.' },
        { value: '1 impacto', text: 'Para toda restitución mayor que 1/2, un solo impacto ya mejora el mínimo del empujón único: el umbral en r = 1/2 es nítido.' },
        { value: '12,96619 gα⁴/p', text: 'La intensidad de Arias mínima de un bloque rectangular esbelto, con α su ángulo de esbeltez y p su parámetro de frecuencia de cabeceo, cuando α tiende a 0 en el modelo linealizado. Un solo empujón necesita πgα²/p, que solo cae con el cuadrado de α.' },
        { value: '≥ 7,24×', text: 'Cuánta menos intensidad de Arias necesita una señal de 124 impactos que el mejor empujón único en un bloque monolítico con las proporciones de una columna del Partenón, en el modelo linealizado.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: intensidad de Arias mínima normalizada contra el coeficiente de restitución r, de 0,25 a 1. La curva queda plana en 2 hasta r = 1/2, marcado con una línea vertical de trazos, y después cae hacia 0 a medida que r se acerca a 1, dentro de una banda sombreada entre una cota inferior y una cota superior certificadas; la curva de ondas cuadradas de amplitud constante queda por encima de la banda, y un recuadro dibuja un bloque que cabecea sobre su esquina. Derecha: el mismo mínimo dividido por 1 − r, para r de 0,6 a 1, que converge a una línea horizontal marcada 5,5030, con puntos de simulaciones de las ecuaciones no lineales completas un poco por encima.',
      figureCaption: 'La intensidad de Arias mínima normalizada se queda en 2 hasta el umbral r = 1/2 y cae por encima, entre cotas certificadas (izquierda); cuando r se acerca a 1 se achica como 1 − r por la constante 5,50302 (derecha).',
      machine: [
        'La biblioteca de Lean 4 RockingOverturning reúne 116 declaraciones demostradas (35 teoremas y 81 lemas) en 6 archivos, con 0 sorry.',
        'Lean verifica el mínimo con un solo empujón, el umbral en r = 1/2 para toda cadena finita de impactos y el límite de pérdidas débiles; el valor 5,50302 de su constante sale de una cuadratura de alta precisión, y la extensión a historias con infinitas oscilaciones se demuestra a mano en el artículo.',
      ],
      numerical: [
        'Scripts de Python con aritmética de intervalos de 60 a 80 dígitos y redondeo hacia afuera certifican cada cota de las tablas del artículo, una integración RK4 independiente vuelve a comprobar cada señal testigo y un método de disparo numérico sobre las ecuaciones no lineales completas de cabeceo compara cadenas de hasta 372 impactos.',
      ],
      limits: 'Los teoremas cubren el modelo linealizado de cabeceo puro de un bloque rígido esbelto sobre una base rígida: sin deslizamiento, rebote ni sacudida vertical, y con sacudidas de cualquier forma y duración. Por encima de r = 1/2 el mínimo exacto queda acotado entre cotas certificadas, sin fórmula cerrada, y cerca de r = 1 el peor caso usa más de 100 impactos sincronizados, algo que los terremotos reales rara vez producen. Las simulaciones de las ecuaciones no lineales completas quedan a menos de 0,90% del modelo lineal con α = 0,10 rad, pero no hay un teorema no lineal demostrado.',
    },
    pt: {
      headline: 'Quando balançar de um lado para o outro vence um único empurrão',
      summary: 'Para um bloco rígido que balança sobre a base, o artigo encontra a menor energia sísmica capaz de tombá-lo: um único empurrão é ótimo enquanto cada impacto conserva no máximo metade da velocidade de rotação, e acima desse limiar impactos repetidos podem tombá-lo com muito menos.',
      idea: [
        'Pense em pilares de ponte, parapeitos, colunas de pedra ou racks de equipamentos sem ancoragem: num terremoto eles costumam balançar sobre os cantos em vez de fletir. Cada vez que o bloco volta a bater e gira sobre o outro canto, perde velocidade; o coeficiente de restituição r é a fração da velocidade de rotação que sobrevive ao impacto. O artigo procura a menor energia do movimento do solo, medida como intensidade de Arias, capaz de tombar um bloco assim, entre todas as excitações possíveis de qualquer forma e duração.',
        'Com um único empurrão e sem impactos, o mínimo vale exatamente 2 em unidades normalizadas e é atingido por um pulso que decai exponencialmente; os melhores pulsos retangular e de meio seno precisam de 22,8% e 26,5% a mais. Balançar de um lado para o outro só ajuda se os impactos desperdiçam pouca energia, e o artigo prova um limiar nítido: para r até 1/2 nenhuma excitação supera o empurrão único, enquanto para todo r acima de 1/2 um único impacto já supera.',
        'Blocos esbeltos perdem muito pouco a cada impacto, então r fica perto de 1, e uma excitação bem sincronizada pode tombá-los em muitos passos pequenos. Quando r se aproxima de 1, o mínimo diminui em proporção a 1 − r com uma constante exata, 5,50302. Para blocos retangulares, isso faz a intensidade de Arias mínima cair com a quarta potência do ângulo de esbeltez: no modelo de um pilar de ponte de 12 m de altura, um sinal de 57 impactos o tomba com pelo menos 3,91 vezes menos intensidade de Arias que o melhor empurrão único.',
      ],
      findings: [
        { value: 'Exatamente 2', text: 'A menor intensidade de Arias normalizada que tomba o bloco quando a restituição r é no máximo 1/2. Nenhuma excitação faz melhor, por mais impactos que use.' },
        { value: '1 impacto', text: 'Para toda restituição acima de 1/2, um único impacto já supera o mínimo do empurrão único: o limiar em r = 1/2 é nítido.' },
        { value: '12,96619 gα⁴/p', text: 'A intensidade de Arias mínima de um bloco retangular esbelto, com α o ângulo de esbeltez e p o parâmetro de frequência de balanço, quando α tende a 0 no modelo linearizado. Um único empurrão precisa de πgα²/p, que só cai com o quadrado de α.' },
        { value: '≥ 7,24×', text: 'Quanto menos intensidade de Arias um sinal de 124 impactos precisa que o melhor empurrão único num bloco monolítico com as proporções de uma coluna do Partenon, no modelo linearizado.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: intensidade de Arias mínima normalizada contra o coeficiente de restituição r, de 0,25 a 1. A curva fica plana em 2 até r = 1/2, marcado por uma linha vertical tracejada, e depois cai em direção a 0 à medida que r se aproxima de 1, dentro de uma faixa sombreada entre um limite inferior e um limite superior certificados; a curva de ondas quadradas de amplitude constante fica acima da faixa, e um detalhe desenha um bloco balançando sobre o canto. Direita: o mesmo mínimo dividido por 1 − r, para r de 0,6 a 1, convergindo para uma linha horizontal marcada 5,5030, com pontos de simulações das equações não lineares completas um pouco acima dela.',
      figureCaption: 'A intensidade de Arias mínima normalizada fica em 2 até o limiar r = 1/2 e cai acima dele, entre limites certificados (esquerda); quando r se aproxima de 1, ela diminui como 1 − r vezes a constante 5,50302 (direita).',
      machine: [
        'A biblioteca em Lean 4 RockingOverturning reúne 116 declarações provadas (35 teoremas e 81 lemas) em 6 arquivos, com 0 sorry.',
        'O Lean verifica o mínimo com um único empurrão, o limiar em r = 1/2 para toda cadeia finita de impactos e o limite de perdas fracas; o valor 5,50302 da sua constante vem de uma quadratura de alta precisão, e a extensão para histórias com infinitas oscilações é provada à mão no artigo.',
      ],
      numerical: [
        'Scripts em Python com aritmética de intervalos de 60 a 80 dígitos e arredondamento para fora certificam cada limite das tabelas do artigo, uma integração RK4 independente reconfere cada sinal testemunha e um método de tiro numérico sobre as equações não lineares completas de balanço compara cadeias de até 372 impactos.',
      ],
      limits: 'Os teoremas cobrem o modelo linearizado de balanço puro de um bloco rígido esbelto sobre base rígida: sem deslizamento, quique ou excitação vertical, e com excitações de qualquer forma e duração. Acima de r = 1/2 o mínimo exato fica entre limites certificados, sem fórmula fechada, e perto de r = 1 o pior caso usa mais de 100 impactos sincronizados, algo que terremotos reais raramente produzem. As simulações das equações não lineares completas ficam a menos de 0,90% do modelo linear com α = 0,10 rad, mas nenhum teorema não linear é provado.',
    },
  },
};
