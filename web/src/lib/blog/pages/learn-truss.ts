import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.truss;

export const learnTrussPage: StandingPage = {
  path: '/learn/truss',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('truss', [`${e.r} kN`, `+${e.bottom} kN`, `-${e.top} kN`, `-${e.endDiagonal} kN`, `+${e.innerDiagonal} kN`, `+${e.hanger} kN`], {
    en: {
      title: 'A plane truss: tension, compression and zero-force members',
      description: 'Solved exercise: a 12 m plane truss in Stabileo, with the force in every member checked by the method of joints and the method of sections.',
      lead: 'Truss members carry only axial force. You build a 12 m truss, find which members are in tension and which in compression, and check them with the two classic hand methods.',
      statement: [
        'A truss of four bays of 3 m and a height of 3 m, on a pin and a roller at the ends of the bottom chord.',
        'All the members are angles L 80x80x8 of F-24 steel, hinged at both ends.',
        'Three loads of 20 kN downward at the three inner joints of the bottom chord.',
        'Find the reactions and the axial force in the chords, the diagonals and the verticals.',
      ],
      steps: [
        'In "Node", create the bottom chord, (0, 0), (3, 0), (6, 0), (9, 0) and (12, 0), and then the top chord, (3, 3), (6, 3) and (9, 3). They are nodes 1 to 8.',
        'In the "Members" tab, set the type to "Truss" before each "+ Member". Create the chords 1–2, 2–3, 3–4, 4–5, 6–7 and 7–8; the end diagonals 1–6 and 5–8; the verticals 2–6, 3–7 and 4–8; and the inner diagonals 3–6 and 3–8.',
        'Choose "Sections" and the "Change section" button of the IPN 300. Pick family L and size L 80x80x8. The 13 members take it, with F-24, the usual steel of these angles.',
        'In "Support", put "Pin." at node 1 and "Roller" at node 5.',
        'In "Load", choose "Point" and the vertical force, type -20 and click nodes 2, 3 and 4.',
        'Press "Solve" and choose N. Read the forces in "Internal Forces": positive is tension.',
      ],
      pictures: [
        { base: 'learn-truss-axial', alt: 'Stabileo showing the axial force in each member of the truss and the internal forces table', caption: 'Axial force in each member. Compression has a negative sign.' },
      ],
      rows: [
        ['Reactions', '3·20/2 = 30 kN'],
        ['Bottom chord (members 1 to 4)', '30·3/3 = 30 kN'],
        ['Top chord (members 5 and 6)', '(30·6 − 20·3)/3 = 40 kN'],
        ['End diagonals (members 7 and 8)', '30·√2 = 42.43 kN'],
        ['Inner diagonals (members 12 and 13)', '(30 − 20)·√2 = 14.14 kN'],
        ['Verticals at nodes 2 and 4 (members 9 and 11)', '20 kN'],
      ],
      hand: [
        'Joint 1: the vertical component of the end diagonal balances the reaction, so N = 30·√2 in compression, and its horizontal component pulls the bottom chord with 30 kN.',
        'Section through the second bay: moments about node 3 give the top chord, and vertical equilibrium gives the inner diagonal.',
        'Joint 7 has two aligned chords and one vertical with no load, so the middle vertical (member 10) carries nothing. The program prints 0, sometimes with a minus sign that comes from rounding.',
      ],
      next: [
        'Open "Advanced", then "Trusses" under "Learn step by step". The method of joints and the method of sections are solved on your own model, with the equations of each step.',
        'Turn the inner diagonals around, from 2 to 7 and from 4 to 7, and see how tension becomes compression.',
        'Move the three loads to the top chord. Which members change?',
      ],
    },
    es: {
      title: 'Un reticulado plano: tracción, compresión y barras nulas',
      description: 'Ejercicio resuelto: un reticulado plano de 12 m en Stabileo, con el esfuerzo de cada barra verificado por el método de los nudos y el de las secciones.',
      lead: 'Las barras de un reticulado trabajan solo a esfuerzo axil. Armás un reticulado de 12 m, encontrás cuáles están traccionadas y cuáles comprimidas, y las verificás con los dos métodos clásicos a mano.',
      statement: [
        'Un reticulado de cuatro módulos de 3 m y 3 m de altura, con apoyo fijo y móvil en los extremos del cordón inferior.',
        'Todas las barras son ángulos L 80x80x8 de acero F-24, articulados en los dos extremos.',
        'Tres cargas de 20 kN hacia abajo en los tres nodos interiores del cordón inferior.',
        'Hallar las reacciones y el esfuerzo axil en los cordones, las diagonales y los montantes.',
      ],
      steps: [
        'En "Nodo", creá el cordón inferior, (0, 0), (3, 0), (6, 0), (9, 0) y (12, 0), y después el superior, (3, 3), (6, 3) y (9, 3). Son los nodos 1 a 8.',
        'En la pestaña "Barras", poné el tipo "Reticulado" antes de cada "+ Barra". Creá los cordones 1–2, 2–3, 3–4, 4–5, 6–7 y 7–8; las diagonales extremas 1–6 y 5–8; los montantes 2–6, 3–7 y 4–8; y las diagonales interiores 3–6 y 3–8.',
        'Elegí "Secciones" y el botón "Cambiar sección" del IPN 300. Elegí la familia L y el tamaño L 80x80x8. Las 13 barras lo toman, con F-24, el acero habitual de estos ángulos.',
        'En "Apoyo", poné "Artic." en el nodo 1 y "Móvil" en el nodo 5.',
        'En "Carga", elegí "Puntual" y la fuerza vertical, escribí -20 y hacé clic en los nodos 2, 3 y 4.',
        'Tocá "Calcular" y elegí N. Leé los esfuerzos en "Esfuerzos internos": positivo es tracción.',
      ],
      pictures: [
        { base: 'learn-truss-axial', alt: 'Stabileo mostrando el esfuerzo axil en cada barra del reticulado y la tabla de esfuerzos internos', caption: 'Esfuerzo axil en cada barra. La compresión lleva signo negativo.' },
      ],
      rows: [
        ['Reacciones', '3·20/2 = 30 kN'],
        ['Cordón inferior (barras 1 a 4)', '30·3/3 = 30 kN'],
        ['Cordón superior (barras 5 y 6)', '(30·6 − 20·3)/3 = 40 kN'],
        ['Diagonales extremas (barras 7 y 8)', '30·√2 = 42.43 kN'],
        ['Diagonales interiores (barras 12 y 13)', '(30 − 20)·√2 = 14.14 kN'],
        ['Montantes en los nodos 2 y 4 (barras 9 y 11)', '20 kN'],
      ],
      hand: [
        'Nudo 1: la componente vertical de la diagonal extrema equilibra la reacción, así que N = 30·√2 de compresión, y su componente horizontal tracciona el cordón inferior con 30 kN.',
        'Corte por el segundo módulo: los momentos respecto del nodo 3 dan el cordón superior y el equilibrio vertical da la diagonal interior.',
        'En el nodo 7 hay dos cordones alineados y un montante sin carga, así que el montante central (barra 10) no trabaja. El programa muestra 0, a veces con un signo menos que viene del redondeo.',
      ],
      next: [
        'Abrí "Avanzado", después "Reticulados" dentro de "Aprender paso a paso". El método de los nudos y el de las secciones se resuelven sobre tu propio modelo, con las ecuaciones de cada paso.',
        'Invertí las diagonales interiores, del 2 al 7 y del 4 al 7, y mirá cómo la tracción pasa a compresión.',
        'Pasá las tres cargas al cordón superior. ¿Qué barras cambian?',
      ],
    },
    pt: {
      title: 'Uma treliça plana: tração, compressão e barras nulas',
      description: 'Exercício resolvido: uma treliça plana de 12 m no Stabileo, com o esforço de cada barra conferido pelo método dos nós e pelo das seções.',
      lead: 'As barras de uma treliça trabalham só com esforço normal. Você monta uma treliça de 12 m, descobre quais estão tracionadas e quais comprimidas, e as confere com os dois métodos clássicos à mão.',
      statement: [
        'Uma treliça de quatro módulos de 3 m e 3 m de altura, com apoio fixo e móvel nas extremidades do banzo inferior.',
        'Todas as barras são cantoneiras L 80x80x8 de aço F-24, articuladas nas duas extremidades.',
        'Três cargas de 20 kN para baixo nos três nós internos do banzo inferior.',
        'Determinar as reações e o esforço normal nos banzos, nas diagonais e nos montantes.',
      ],
      steps: [
        'Em "Nó", crie o banzo inferior, (0, 0), (3, 0), (6, 0), (9, 0) e (12, 0), e depois o superior, (3, 3), (6, 3) e (9, 3). São os nós 1 a 8.',
        'Na aba "Barras", escolha o tipo "Treliça" antes de cada "+ Barra". Crie os banzos 1–2, 2–3, 3–4, 4–5, 6–7 e 7–8; as diagonais extremas 1–6 e 5–8; os montantes 2–6, 3–7 e 4–8; e as diagonais internas 3–6 e 3–8.',
        'Escolha "Seções" e o botão "Alterar seção" do IPN 300. Escolha a família L e o tamanho L 80x80x8. As 13 barras a recebem, com F-24, o aço habitual dessas cantoneiras.',
        'Em "Apoio", coloque "Art." no nó 1 e "Móvel" no nó 5.',
        'Em "Carga", escolha "Concentrada" e a força vertical, digite -20 e clique nos nós 2, 3 e 4.',
        'Clique em "Calcular" e escolha N. Leia os esforços em "Esforços internos": positivo é tração.',
      ],
      pictures: [
        { base: 'learn-truss-axial', alt: 'Stabileo mostrando o esforço normal em cada barra da treliça e a tabela de esforços internos', caption: 'Esforço normal em cada barra. A compressão tem sinal negativo.' },
      ],
      rows: [
        ['Reações', '3·20/2 = 30 kN'],
        ['Banzo inferior (barras 1 a 4)', '30·3/3 = 30 kN'],
        ['Banzo superior (barras 5 e 6)', '(30·6 − 20·3)/3 = 40 kN'],
        ['Diagonais extremas (barras 7 e 8)', '30·√2 = 42.43 kN'],
        ['Diagonais internas (barras 12 e 13)', '(30 − 20)·√2 = 14.14 kN'],
        ['Montantes nos nós 2 e 4 (barras 9 e 11)', '20 kN'],
      ],
      hand: [
        'Nó 1: a componente vertical da diagonal extrema equilibra a reação, então N = 30·√2 de compressão, e sua componente horizontal traciona o banzo inferior com 30 kN.',
        'Corte pelo segundo módulo: os momentos em relação ao nó 3 dão o banzo superior e o equilíbrio vertical dá a diagonal interna.',
        'No nó 7 há dois banzos alinhados e um montante sem carga, então o montante central (barra 10) não trabalha. O programa mostra 0, às vezes com um sinal de menos que vem do arredondamento.',
      ],
      next: [
        'Abra "Avançado", depois "Treliças" em "Aprender passo a passo". O método dos nós e o das seções são resolvidos sobre o seu próprio modelo, com as equações de cada passo.',
        'Inverta as diagonais internas, do 2 ao 7 e do 4 ao 7, e veja como a tração vira compressão.',
        'Passe as três cargas para o banzo superior. Quais barras mudam?',
      ],
    },
  }),
};
