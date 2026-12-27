import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.settlement;

export const learnSettlementTemperaturePage: StandingPage = {
  path: '/learn/settlement-temperature',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('settlement-temperature', [`${e.m} kN·m`, `${e.rEnd} kN`, `-${e.rMiddle} kN`, `-${e.n} kN`], {
    en: {
      title: 'Forces without loads: support settlement and temperature',
      description: 'Solved exercise: what a 10 mm support settlement and a 30 °C temperature rise do to a two-span steel beam in Stabileo, checked by hand.',
      lead: 'An indeterminate structure can be stressed with no load on it. You settle one support, heat the beam and see where the forces come from.',
      statement: [
        'A two-span beam, 6 m + 6 m, IPN 300, steel A36. Both ends are pinned, so the beam cannot lengthen; the middle support is a roller.',
        'The middle support settles 10 mm.',
        'The whole beam warms up by 30 °C (coefficient of expansion 1.2·10⁻⁵ per °C).',
        'Find the bending moment, the reactions and the axial force.',
      ],
      steps: [
        'In "Node", create (0, 0), (6, 0) and (12, 0). In "Member", create 1–2 and 2–3.',
        'In "Support", put "Pin." at nodes 1 and 3 and "Roller" at node 2.',
        'In the "Supports" tab, find the row of node 2 and type -0.01 in its dz field: 10 mm downward, in meters.',
        'In "Load", choose "Thermal", type 30 in ΔTg and click both members.',
        'Press "Solve", choose My and read "Reactions" and "Internal Forces".',
      ],
      pictures: [
        { base: 'learn-settlement-temperature-moment', alt: 'Stabileo showing the bending moment caused by the settlement of the middle support, with the internal forces table', caption: 'The settlement bends the beam; the temperature compresses it. Neither needs a load.' },
      ],
      rows: [
        ['Moment at the middle support', '3·EI·δ/L² = 16.33 kN·m'],
        ['Reaction at each end', '16.33/6 = 2.72 kN'],
        ['Reaction at the middle support', '−2·2.72 = −5.44 kN'],
        ['Axial force', '−E·A·α·ΔT = −496.8 kN'],
      ],
      hand: [
        'By symmetry the beam keeps a horizontal tangent over the middle support, so each span works as a beam fixed there and pinned at the end, pushed down by δ = 0.01 m: M = 3·EI·δ/L², with EI = 19 600 kN·m².',
        'The middle support pulls down, which is why its reaction is negative. A real support that can only push would lose contact.',
        'The two pins prevent a lengthening of α·ΔT·L, so the beam is compressed with E·A·α·ΔT. It does not depend on the length: 72 MPa for any steel beam restrained this way.',
      ],
      next: [
        'Change node 3 to "Roller": the axial force disappears and the end moves 4.3 mm. That is what an expansion joint does.',
        'Type a value in ∇T instead of ΔTg to heat one face more than the other: now the temperature bends the beam.',
        'Delete the middle support and the thermal loads, and settle node 3 instead: a single span follows the settlement without any force.',
      ],
    },
    es: {
      title: 'Esfuerzos sin cargas: descenso de apoyo y temperatura',
      description: 'Ejercicio resuelto: qué le hacen un descenso de apoyo de 10 mm y un aumento de 30 °C a una viga de dos tramos en Stabileo, verificado a mano.',
      lead: 'Una estructura hiperestática puede tener esfuerzos sin ninguna carga encima. Hacés descender un apoyo, calentás la viga y ves de dónde salen los esfuerzos.',
      statement: [
        'Una viga de dos tramos, 6 m + 6 m, IPN 300, acero A36. Los dos extremos son fijos, así que la viga no puede alargarse; el apoyo central es móvil.',
        'El apoyo central desciende 10 mm.',
        'Toda la viga se calienta 30 °C (coeficiente de dilatación 1.2·10⁻⁵ por °C).',
        'Hallar el momento flector, las reacciones y el esfuerzo axil.',
      ],
      steps: [
        'En "Nodo", creá (0, 0), (6, 0) y (12, 0). En "Barra", creá 1–2 y 2–3.',
        'En "Apoyo", poné "Artic." en los nodos 1 y 3 y "Móvil" en el nodo 2.',
        'En la pestaña "Apoyos", buscá la fila del nodo 2 y escribí -0.01 en su campo dz: 10 mm hacia abajo, en metros.',
        'En "Carga", elegí "Térmica", escribí 30 en ΔTg y hacé clic en las dos barras.',
        'Tocá "Calcular", elegí My y leé "Reacciones" y "Esfuerzos internos".',
      ],
      pictures: [
        { base: 'learn-settlement-temperature-moment', alt: 'Stabileo mostrando el momento flector causado por el descenso del apoyo central, con la tabla de esfuerzos internos', caption: 'El descenso flexiona la viga; la temperatura la comprime. Ninguno necesita una carga.' },
      ],
      rows: [
        ['Momento en el apoyo central', '3·EI·δ/L² = 16.33 kN·m'],
        ['Reacción en cada extremo', '16.33/6 = 2.72 kN'],
        ['Reacción en el apoyo central', '−2·2.72 = −5.44 kN'],
        ['Esfuerzo axil', '−E·A·α·ΔT = −496.8 kN'],
      ],
      hand: [
        'Por simetría la viga conserva la tangente horizontal sobre el apoyo central, así que cada tramo trabaja como una viga empotrada ahí y articulada en el extremo, empujada hacia abajo δ = 0.01 m: M = 3·EI·δ/L², con EI = 19 600 kN·m².',
        'El apoyo central tira hacia abajo, por eso su reacción es negativa. Un apoyo real que solo puede empujar perdería el contacto.',
        'Los dos apoyos fijos impiden un alargamiento de α·ΔT·L, así que la viga queda comprimida con E·A·α·ΔT. No depende del largo: son 72 MPa en cualquier viga de acero impedida así.',
      ],
      next: [
        'Cambiá el nodo 3 a "Móvil": el esfuerzo axil desaparece y el extremo se corre 4.3 mm. Eso es lo que hace una junta de dilatación.',
        'Escribí un valor en ∇T en lugar de ΔTg para calentar una cara más que la otra: ahora la temperatura flexiona la viga.',
        'Borrá el apoyo central y las cargas térmicas, y hacé descender el nodo 3: un solo tramo acompaña el descenso sin ningún esfuerzo.',
      ],
    },
    pt: {
      title: 'Esforços sem cargas: recalque de apoio e temperatura',
      description: 'Exercício resolvido: o que um recalque de 10 mm e um aumento de 30 °C fazem com uma viga de dois vãos no Stabileo, conferido à mão.',
      lead: 'Uma estrutura hiperestática pode ter esforços sem nenhuma carga em cima. Você recalca um apoio, aquece a viga e vê de onde saem os esforços.',
      statement: [
        'Uma viga de dois vãos, 6 m + 6 m, IPN 300, aço A36. As duas extremidades são fixas, então a viga não pode se alongar; o apoio central é móvel.',
        'O apoio central recalca 10 mm.',
        'Toda a viga se aquece 30 °C (coeficiente de dilatação 1.2·10⁻⁵ por °C).',
        'Determinar o momento fletor, as reações e o esforço normal.',
      ],
      steps: [
        'Em "Nó", crie (0, 0), (6, 0) e (12, 0). Em "Barra", crie 1–2 e 2–3.',
        'Em "Apoio", coloque "Art." nos nós 1 e 3 e "Móvel" no nó 2.',
        'Na aba "Apoios", procure a linha do nó 2 e digite -0.01 no campo dz: 10 mm para baixo, em metros.',
        'Em "Carga", escolha "Térmica", digite 30 em ΔTg e clique nas duas barras.',
        'Clique em "Calcular", escolha My e leia "Reações" e "Esforços internos".',
      ],
      pictures: [
        { base: 'learn-settlement-temperature-moment', alt: 'Stabileo mostrando o momento fletor causado pelo recalque do apoio central, com a tabela de esforços internos', caption: 'O recalque flexiona a viga; a temperatura a comprime. Nenhum dos dois precisa de uma carga.' },
      ],
      rows: [
        ['Momento no apoio central', '3·EI·δ/L² = 16.33 kN·m'],
        ['Reação em cada extremidade', '16.33/6 = 2.72 kN'],
        ['Reação no apoio central', '−2·2.72 = −5.44 kN'],
        ['Esforço normal', '−E·A·α·ΔT = −496.8 kN'],
      ],
      hand: [
        'Por simetria a viga conserva a tangente horizontal sobre o apoio central, então cada vão trabalha como uma viga engastada ali e articulada na extremidade, empurrada para baixo δ = 0.01 m: M = 3·EI·δ/L², com EI = 19 600 kN·m².',
        'O apoio central puxa para baixo, por isso sua reação é negativa. Um apoio real que só pode empurrar perderia o contato.',
        'Os dois apoios fixos impedem um alongamento de α·ΔT·L, então a viga fica comprimida com E·A·α·ΔT. Não depende do comprimento: são 72 MPa em qualquer viga de aço impedida assim.',
      ],
      next: [
        'Mude o nó 3 para "Móvel": o esforço normal desaparece e a extremidade se desloca 4.3 mm. É o que faz uma junta de dilatação.',
        'Digite um valor em ∇T em vez de ΔTg para aquecer uma face mais que a outra: agora a temperatura flexiona a viga.',
        'Apague o apoio central e as cargas térmicas, e recalque o nó 3: um único vão acompanha o recalque sem nenhum esforço.',
      ],
    },
  }),
};
