import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.influence;

export const learnInfluenceLinesPage: StandingPage = {
  path: '/learn/influence-lines',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('influence-lines', [`${e.ordinate} kN·m/kN`, `${e.tandem} kN·m`], {
    en: {
      title: 'Influence lines and a moving load',
      description: 'Solved exercise: the influence line of the midspan moment of a 10 m beam and the envelope of a moving tandem in Stabileo, checked by hand.',
      lead: 'On a bridge or a crane beam the load moves, and the question is where it does the most harm. An influence line answers it for one section; the moving load does it for all of them.',
      statement: [
        'A simply supported beam of 10 m, IPN 300, steel A36.',
        'Draw the influence line of the bending moment at midspan.',
        'Then move a tandem of two axles of 110 kN, 1.2 m apart, along the beam and find the largest moment.',
      ],
      steps: [
        'In "Node", create (0, 0) and (10, 0). In "Member", create 1–2. In "Support", put "Pin." at node 1 and "Roller" at node 2.',
        'Open "Advanced", then "Influence line" under "Influence and moving loads".',
        'Choose "M moment" in the bar and click the beam near its middle. In the panel, press L/2 so the section is exactly at x = 5 m.',
        'Read ηmax: it is the moment at midspan when a load of 1 kN stands on the worst place, which is midspan itself.',
        'Go back and open "Moving load". Pick "Tandem (2×110 kN)": the program places the axles every 0.25 m and solves every position.',
        'Choose My in the results group. The diagram is the envelope: the largest moment that each section sees while the tandem crosses.',
      ],
      pictures: [
        { base: 'learn-influence-lines-line', alt: 'Stabileo showing the triangular influence line of the midspan moment, with its maximum of 2.5', caption: 'The influence line of the moment at midspan: a triangle with 2.5 at its peak.' },
        { base: 'learn-influence-lines-envelope', alt: 'Stabileo showing the envelope of bending moments of the tandem crossing the beam', caption: 'The envelope of the tandem. It is almost flat around midspan.' },
      ],
      rows: [
        ['Largest ordinate of the influence line', 'L/4 = 2.5 kN·m/kN'],
        ['Largest moment under the tandem', '220/10·(5 − 0.3)² = 485.98 kN·m'],
      ],
      hand: [
        'With a unit load at x, the moment at midspan is x/2 on the left half and (L − x)/2 on the right half: a triangle with L/4 at the center.',
        'Barré’s rule gives the exact maximum for two equal axles. It happens under one axle when midspan is halfway between that axle and the resultant: M = R/L·(L/2 − d/4)², with R = 220 kN and d = 1.2 m.',
        'The program finds 485 kN·m because it moves the tandem in steps of 0.25 m and does not stop exactly on the worst position. The difference is 0.2 %.',
      ],
      next: [
        'Choose "V shear" and click near the left support: the influence line jumps at the section you picked.',
        'Try "HL-93 Truck", with three axles, and find which position governs.',
        'Build the beam again with two members of 5 m and a roller in the middle, and draw the influence line of that reaction.',
      ],
    },
    es: {
      title: 'Líneas de influencia y un tren de cargas',
      description: 'Ejercicio resuelto: la línea de influencia del momento en el centro de una viga de 10 m y la envolvente de un tándem en Stabileo, a mano y en la app.',
      lead: 'En un puente o en una viga carril la carga se mueve, y la pregunta es dónde hace más daño. Una línea de influencia la responde para una sección; el tren de cargas, para todas.',
      statement: [
        'Una viga simplemente apoyada de 10 m, IPN 300, acero A36.',
        'Dibujar la línea de influencia del momento flector en el centro de la luz.',
        'Después mover por la viga un tándem de dos ejes de 110 kN, separados 1.2 m, y hallar el momento máximo.',
      ],
      steps: [
        'En "Nodo", creá (0, 0) y (10, 0). En "Barra", creá 1–2. En "Apoyo", poné "Artic." en el nodo 1 y "Móvil" en el nodo 2.',
        'Abrí "Avanzado", después "Línea de influencia" dentro de "Influencia y cargas móviles".',
        'Elegí "M momento" en la barra de opciones y hacé clic en la viga cerca del centro. En el panel, tocá L/2 para que la sección quede exactamente en x = 5 m.',
        'Leé ηmax: es el momento en el centro cuando una carga de 1 kN está en el peor lugar, que es el centro mismo.',
        'Volvé y abrí "Tren de carga". Elegí "Tándem (2×110 kN)": el programa ubica los ejes cada 0.25 m y resuelve cada posición.',
        'Elegí My en el grupo de resultados. El diagrama es la envolvente: el momento más grande que ve cada sección mientras cruza el tándem.',
      ],
      pictures: [
        { base: 'learn-influence-lines-line', alt: 'Stabileo mostrando la línea de influencia triangular del momento en el centro, con su máximo de 2.5', caption: 'La línea de influencia del momento en el centro: un triángulo con 2.5 en el pico.' },
        { base: 'learn-influence-lines-envelope', alt: 'Stabileo mostrando la envolvente de momentos del tándem que cruza la viga', caption: 'La envolvente del tándem. Es casi plana cerca del centro.' },
      ],
      rows: [
        ['Ordenada máxima de la línea de influencia', 'L/4 = 2.5 kN·m/kN'],
        ['Momento máximo con el tándem', '220/10·(5 − 0.3)² = 485.98 kN·m'],
      ],
      hand: [
        'Con una carga unitaria en x, el momento en el centro es x/2 en la mitad izquierda y (L − x)/2 en la derecha: un triángulo con L/4 en el medio.',
        'La regla de Barré da el máximo exacto para dos ejes iguales. Ocurre bajo un eje cuando el centro de la luz queda a mitad de camino entre ese eje y la resultante: M = R/L·(L/2 − d/4)², con R = 220 kN y d = 1.2 m.',
        'El programa encuentra 485 kN·m porque mueve el tándem en pasos de 0.25 m y no se detiene exactamente en la peor posición. La diferencia es de 0.2 %.',
      ],
      next: [
        'Elegí "V corte" y hacé clic cerca del apoyo izquierdo: la línea de influencia salta en la sección que elegiste.',
        'Probá con "Camión HL-93", de tres ejes, y buscá qué posición gobierna.',
        'Armá la viga otra vez con dos barras de 5 m y un apoyo móvil en el medio, y dibujá la línea de influencia de esa reacción.',
      ],
    },
    pt: {
      title: 'Linhas de influência e uma carga móvel',
      description: 'Exercício resolvido: a linha de influência do momento no meio de uma viga de 10 m e a envoltória de um tandem no Stabileo, conferidas à mão.',
      lead: 'Em uma ponte ou em uma viga de rolamento a carga se move, e a pergunta é onde ela causa o maior efeito. Uma linha de influência responde para uma seção; o trem de carga, para todas.',
      statement: [
        'Uma viga biapoiada de 10 m, IPN 300, aço A36.',
        'Desenhar a linha de influência do momento fletor no meio do vão.',
        'Depois mover pela viga um tandem de dois eixos de 110 kN, afastados 1.2 m, e determinar o momento máximo.',
      ],
      steps: [
        'Em "Nó", crie (0, 0) e (10, 0). Em "Barra", crie 1–2. Em "Apoio", coloque "Art." no nó 1 e "Móvel" no nó 2.',
        'Abra "Avançado", depois "Linha de influência" em "Influência e cargas móveis".',
        'Escolha "M momento" na barra de opções e clique na viga perto do meio. No painel, clique em L/2 para que a seção fique exatamente em x = 5 m.',
        'Leia ηmax: é o momento no meio do vão quando uma carga de 1 kN está no pior lugar, que é o próprio meio.',
        'Volte e abra "Trem de carga". Escolha "Tandem (2×110 kN)": o programa posiciona os eixos a cada 0.25 m e resolve cada posição.',
        'Escolha My no grupo de resultados. O diagrama é a envoltória: o maior momento que cada seção vê enquanto o tandem atravessa.',
      ],
      pictures: [
        { base: 'learn-influence-lines-line', alt: 'Stabileo mostrando a linha de influência triangular do momento no meio do vão, com o máximo de 2.5', caption: 'A linha de influência do momento no meio do vão: um triângulo com 2.5 no pico.' },
        { base: 'learn-influence-lines-envelope', alt: 'Stabileo mostrando a envoltória de momentos do tandem que atravessa a viga', caption: 'A envoltória do tandem. É quase plana perto do meio do vão.' },
      ],
      rows: [
        ['Ordenada máxima da linha de influência', 'L/4 = 2.5 kN·m/kN'],
        ['Momento máximo com o tandem', '220/10·(5 − 0.3)² = 485.98 kN·m'],
      ],
      hand: [
        'Com uma carga unitária em x, o momento no meio é x/2 na metade esquerda e (L − x)/2 na direita: um triângulo com L/4 no centro.',
        'A regra de Barré dá o máximo exato para dois eixos iguais. Ele ocorre sob um eixo quando o meio do vão fica a meio caminho entre esse eixo e a resultante: M = R/L·(L/2 − d/4)², com R = 220 kN e d = 1.2 m.',
        'O programa encontra 485 kN·m porque move o tandem em passos de 0.25 m e não para exatamente na pior posição. A diferença é de 0.2 %.',
      ],
      next: [
        'Escolha "V cortante" e clique perto do apoio esquerdo: a linha de influência salta na seção que você escolheu.',
        'Experimente "Caminhão HL-93", de três eixos, e descubra qual posição governa.',
        'Monte a viga de novo com duas barras de 5 m e um apoio móvel no meio, e desenhe a linha de influência dessa reação.',
      ],
    },
  }),
};
