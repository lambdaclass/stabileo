import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.portal;

export const learnPortalFramePage: StandingPage = {
  path: '/learn/portal-frame',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('portal-frame', [`${e.my1} kN·m`, `${e.my4.toFixed(2)} kN·m`, `${e.rz1} / ${e.rz4} kN`, `${e.rx1} / ${e.rx4} kN`, `λcr = ${e.lambda} · B₂ = ${e.b2}`], {
    en: {
      title: 'A portal frame with side load, P-Delta and buckling',
      description: 'Solved exercise: a fixed-base portal frame in Stabileo under gravity and side load, compared with Kleinlogel’s formulas, with P-Delta and buckling.',
      lead: 'A frame resists side load through bending of its columns and beam. You solve one with fixed bases, compare the moments with published formulas and ask whether second-order effects matter.',
      statement: [
        'A portal frame with a span of 6 m and a height of 4 m, fixed at both bases.',
        'Beam and columns IPN 300, steel A36.',
        '15 kN/m downward on the beam and a horizontal force of 20 kN at the top of the left column.',
        'Find the base reactions, the critical load factor and the second-order amplification.',
      ],
      steps: [
        'In "Node", create (0, 0), (0, 4), (6, 4) and (6, 0). In "Member", create 1–2, 2–3 and 4–3.',
        'In "Support", choose "Fixed" and click nodes 1 and 4.',
        'In "Load", choose "Distributed", press Z, type -15 in qI and qJ and click the beam.',
        'Choose "Point" and the horizontal force (Fx), type 20 and click node 2.',
        'Press "Solve", choose My and read the "Reactions" tab.',
        'Open "Advanced", then "Structural analysis". "Pcr (Euler)" gives the factor λcr by which all the loads would have to grow for the frame to buckle.',
        'Go back and open "P-Δ (2nd order)": B₂ is how much the side displacement grows when equilibrium is written on the deformed frame.',
      ],
      pictures: [
        { base: 'learn-portal-frame-moment', alt: 'Stabileo showing the bending moment diagram of the portal frame and the base reactions', caption: 'Bending moments with both loads. The right column takes most of the side load.' },
      ],
      rows: [
        ['Moment at the left base', '24 − 16.875 = 7.13 kN·m'],
        ['Moment at the right base', '24 + 16.875 = 40.88 kN·m'],
        ['Vertical reactions, left / right', '45 ∓ 32/6 = 39.67 / 50.33 kN'],
        ['Horizontal reactions, left / right', '10 ∓ 12.66 = 2.66 / 22.66 kN'],
        ['Critical factor and amplification', 'B₂ = 1/(1 − 1/172) = 1.006'],
      ],
      hand: [
        'Kleinlogel’s formulas use k = (I beam / I column)·(h / L) = 4/6. Under the distributed load, the base moment is q·L²/(12·(k + 2)) = 16.875 kN·m and the corner moment is twice that. Under the side force, the base moment is P·h/2·(3k + 1)/(6k + 1) = 24 kN·m and the corner moment is 16 kN·m.',
        'The two loads add at the right base and subtract at the left one. The vertical reactions share the 90 kN of gravity and a couple of 2·16/6 = 5.33 kN; the horizontal ones come from the moments of each column divided by its height.',
        'The formulas ignore the shortening of the members and the program does not. That is the difference of 0.2 kN·m at the bases.',
        'With λcr = 172 the frame is very far from buckling and second-order effects add 0.6 %. Many codes let you leave them out when λcr is above 10.',
      ],
      next: [
        'Change both "Fixed" supports to "Pin.": the moments at the corners grow and λcr drops to a fraction of its value.',
        'Multiply the gravity load by 20 and compare the linear and the P-Δ results.',
        'Open "Plastic collapse" to see in which order the plastic hinges form.',
      ],
    },
    es: {
      title: 'Un pórtico con carga lateral, P-Delta y pandeo',
      description: 'Ejercicio resuelto: un pórtico empotrado en Stabileo con carga vertical y lateral, comparado con las fórmulas de Kleinlogel, con P-Delta y pandeo.',
      lead: 'Un pórtico resiste la carga lateral con la flexión de sus columnas y su viga. Resolvés uno empotrado en la base, comparás los momentos con fórmulas publicadas y analizás si importan los efectos de segundo orden.',
      statement: [
        'Un pórtico de 6 m de luz y 4 m de altura, empotrado en las dos bases.',
        'Viga y columnas IPN 300, acero A36.',
        '15 kN/m hacia abajo en la viga y una fuerza horizontal de 20 kN en la cabeza de la columna izquierda.',
        'Hallar las reacciones en las bases, el factor de carga crítica y la amplificación de segundo orden.',
      ],
      steps: [
        'En "Nodo", creá (0, 0), (0, 4), (6, 4) y (6, 0). En "Barra", creá 1–2, 2–3 y 4–3.',
        'En "Apoyo", elegí "Empot." y hacé clic en los nodos 1 y 4.',
        'En "Carga", elegí "Distribuida", tocá Z, escribí -15 en qI y qJ y hacé clic en la viga.',
        'Elegí "Puntual" y la fuerza horizontal (Fx), escribí 20 y hacé clic en el nodo 2.',
        'Tocá "Calcular", elegí My y leé la pestaña "Reacciones".',
        'Abrí "Avanzado", después "Análisis de la estructura". "Pcr (Euler)" da el factor λcr por el que tendrían que crecer todas las cargas para que el pórtico pandee.',
        'Volvé y abrí "P-Δ (2.º orden)": B₂ es cuánto crece el desplazamiento lateral cuando el equilibrio se plantea en el pórtico deformado.',
      ],
      pictures: [
        { base: 'learn-portal-frame-moment', alt: 'Stabileo mostrando el diagrama de momentos del pórtico y las reacciones en las bases', caption: 'Momentos flectores con las dos cargas. La columna derecha toma la mayor parte de la carga lateral.' },
      ],
      rows: [
        ['Momento en la base izquierda', '24 − 16.875 = 7.13 kN·m'],
        ['Momento en la base derecha', '24 + 16.875 = 40.88 kN·m'],
        ['Reacciones verticales, izquierda / derecha', '45 ∓ 32/6 = 39.67 / 50.33 kN'],
        ['Reacciones horizontales, izquierda / derecha', '10 ∓ 12.66 = 2.66 / 22.66 kN'],
        ['Factor crítico y amplificación', 'B₂ = 1/(1 − 1/172) = 1.006'],
      ],
      hand: [
        'Las fórmulas de Kleinlogel usan k = (I viga / I columna)·(h / L) = 4/6. Con la carga distribuida, el momento en la base es q·L²/(12·(k + 2)) = 16.875 kN·m y en la esquina es el doble. Con la fuerza lateral, el momento en la base es P·h/2·(3k + 1)/(6k + 1) = 24 kN·m y en la esquina, 16 kN·m.',
        'Las dos cargas se suman en la base derecha y se restan en la izquierda. Las reacciones verticales se reparten los 90 kN de la viga más una cupla de 2·16/6 = 5.33 kN; las horizontales salen de los momentos de cada columna divididos por su altura.',
        'Las fórmulas desprecian el acortamiento de las barras y el programa no. De ahí viene la diferencia de 0.2 kN·m en las bases.',
        'Con λcr = 172 el pórtico está muy lejos de pandear y los efectos de segundo orden suman un 0.6 %. Muchos reglamentos permiten no considerarlos cuando λcr pasa de 10.',
      ],
      next: [
        'Cambiá los dos apoyos "Empot." por "Artic.": los momentos en las esquinas crecen y λcr baja a una fracción de su valor.',
        'Multiplicá la carga vertical por 20 y compará el resultado lineal con el de P-Δ.',
        'Abrí "Colapso plástico" para ver en qué orden se forman las rótulas plásticas.',
      ],
    },
    pt: {
      title: 'Um pórtico com carga lateral, P-Delta e flambagem',
      description: 'Exercício resolvido: um pórtico engastado no Stabileo com carga vertical e lateral, comparado com as fórmulas de Kleinlogel, com P-Delta e flambagem.',
      lead: 'Um pórtico resiste à carga lateral com a flexão dos pilares e da viga. Você resolve um engastado na base, compara os momentos com fórmulas publicadas e avalia se os efeitos de segunda ordem importam.',
      statement: [
        'Um pórtico de 6 m de vão e 4 m de altura, engastado nas duas bases.',
        'Viga e pilares IPN 300, aço A36.',
        '15 kN/m para baixo na viga e uma força horizontal de 20 kN no topo do pilar esquerdo.',
        'Determinar as reações nas bases, o fator de carga crítica e a amplificação de segunda ordem.',
      ],
      steps: [
        'Em "Nó", crie (0, 0), (0, 4), (6, 4) e (6, 0). Em "Barra", crie 1–2, 2–3 e 4–3.',
        'Em "Apoio", escolha "Engaste" e clique nos nós 1 e 4.',
        'Em "Carga", escolha "Distribuída", clique em Z, digite -15 em qI e qJ e clique na viga.',
        'Escolha "Concentrada" e a força horizontal (Fx), digite 20 e clique no nó 2.',
        'Clique em "Calcular", escolha My e leia a aba "Reações".',
        'Abra "Avançado", depois "Análise da estrutura". "Pcr (Euler)" dá o fator λcr pelo qual todas as cargas teriam de crescer para o pórtico flambar.',
        'Volte e abra "P-Δ (2ª ordem)": B₂ é quanto cresce o deslocamento lateral quando o equilíbrio é escrito no pórtico deformado.',
      ],
      pictures: [
        { base: 'learn-portal-frame-moment', alt: 'Stabileo mostrando o diagrama de momentos do pórtico e as reações nas bases', caption: 'Momentos fletores com as duas cargas. O pilar direito recebe a maior parte da carga lateral.' },
      ],
      rows: [
        ['Momento na base esquerda', '24 − 16.875 = 7.13 kN·m'],
        ['Momento na base direita', '24 + 16.875 = 40.88 kN·m'],
        ['Reações verticais, esquerda / direita', '45 ∓ 32/6 = 39.67 / 50.33 kN'],
        ['Reações horizontais, esquerda / direita', '10 ∓ 12.66 = 2.66 / 22.66 kN'],
        ['Fator crítico e amplificação', 'B₂ = 1/(1 − 1/172) = 1.006'],
      ],
      hand: [
        'As fórmulas de Kleinlogel usam k = (I viga / I pilar)·(h / L) = 4/6. Com a carga distribuída, o momento na base é q·L²/(12·(k + 2)) = 16.875 kN·m e no canto é o dobro. Com a força lateral, o momento na base é P·h/2·(3k + 1)/(6k + 1) = 24 kN·m e no canto, 16 kN·m.',
        'As duas cargas se somam na base direita e se subtraem na esquerda. As reações verticais dividem os 90 kN da viga mais um binário de 2·16/6 = 5.33 kN; as horizontais saem dos momentos de cada pilar divididos pela altura.',
        'As fórmulas desprezam o encurtamento das barras e o programa não. Daí vem a diferença de 0.2 kN·m nas bases.',
        'Com λcr = 172 o pórtico está muito longe de flambar e os efeitos de segunda ordem somam 0.6 %. Muitas normas permitem desprezá-los quando λcr passa de 10.',
      ],
      next: [
        'Troque os dois apoios "Engaste" por "Art.": os momentos nos cantos crescem e λcr cai para uma fração do valor.',
        'Multiplique a carga vertical por 20 e compare o resultado linear com o de P-Δ.',
        'Abra "Colapso plástico" para ver em que ordem se formam as rótulas plásticas.',
      ],
    },
  }),
};
