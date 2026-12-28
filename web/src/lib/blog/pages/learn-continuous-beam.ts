import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.continuousBeam;

export const learnContinuousBeamPage: StandingPage = {
  path: '/learn/continuous-beam',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('continuous-beam', [`${e.mDead} kN·m`, `${e.mLive} kN·m`, `${e.mCombined} kN·m`, `${e.vCombined} kN`], {
    en: {
      title: 'A continuous beam with load cases, combinations and envelope',
      description: 'Solved exercise: a two-span beam in Stabileo with dead and live load cases, code combinations and the bending moment envelope, checked by hand.',
      lead: 'Real structures are designed for combinations of loads. Here you separate dead and live load into cases, let the program combine them and read the envelope and the combination that governs.',
      statement: [
        'A beam of two equal spans of 6 m, pinned at the left and on rollers at the other two supports. Section IPN 300, steel A36.',
        'Dead load D = 10 kN/m and live load L = 15 kN/m, both over the two spans.',
        'Find the moment at the middle support for D, for L and for 1.2D + 1.6L, and the largest shear.',
      ],
      steps: [
        'Create the nodes (0, 0), (6, 0) and (12, 0) in "Node", and the members 1–2 and 2–3 in "Member", as in the first exercise.',
        'In "Support", put "Pin." at node 1 and "Roller" at nodes 2 and 3.',
        'Choose "Load" and the "Loads" tab. Unfold "Combinations" and turn on "Include load cases and combinations". The load bar now shows the active case: D, L, W or E.',
        'With case D active, choose "Distributed", press Z, type -10 in qI and qJ and click both members.',
        'Change the active case to L, type -15 in qI and qJ and click both members again. The table lists four loads, each with its case.',
        'Press "Solve" and choose My. Use the list in the results panel to go from "Dead load" to "Live load" and to 1.2D + 1.6L, and read "Internal Forces" in each one.',
        'Open "Advanced", then "Load cases and envelopes" under "Influence and moving loads", and press "Show the envelope". The table "Governing combination of each member" names the combination behind each maximum.',
      ],
      pictures: [
        { base: 'learn-continuous-beam-envelope', alt: 'Stabileo showing the moment envelope of the two-span beam and the governing combination of each member', caption: 'The envelope of the four combinations: 1.2D + 1.6L governs both members.' },
      ],
      rows: [
        ['Moment at the middle support, D', '10·6²/8 = 45 kN·m'],
        ['Moment at the middle support, L', '15·6²/8 = 67.5 kN·m'],
        ['Moment at the middle support, 1.2D + 1.6L', '1.2·45 + 1.6·67.5 = 162 kN·m'],
        ['Largest shear, 1.2D + 1.6L', '5/8·36·6 = 135 kN'],
      ],
      hand: [
        'Two equal spans under the same uniform load behave, by symmetry, like two beams fixed at the middle support and pinned at the other end. The moment at the fixed end is q·L²/8 and the shear there is 5·q·L/8.',
        'The combined load is 1.2·10 + 1.6·15 = 36 kN/m. The analysis is linear, so combining the loads first or the moments afterwards gives the same 162 kN·m.',
      ],
      next: [
        'Delete the live load from the second span: the moment at the middle support goes down and the one in the loaded span goes up. That is why codes ask for live load patterns.',
        'Open "Continuous beams" under "Learn step by step" to see the three-moment equation solved with the numbers of your model.',
        'Add a third span of 4 m and find which support governs.',
      ],
    },
    es: {
      title: 'Viga continua con estados de carga, combinaciones y envolvente',
      description: 'Ejercicio resuelto: una viga de dos tramos en Stabileo con cargas permanentes y sobrecarga, combinaciones y envolvente de momentos, verificada a mano.',
      lead: 'Las estructuras reales se dimensionan para combinaciones de cargas. Acá separás la carga permanente y la sobrecarga en casos, dejás que el programa las combine y leés la envolvente y la combinación que gobierna.',
      statement: [
        'Una viga de dos tramos iguales de 6 m, con apoyo fijo a la izquierda y apoyos móviles en los otros dos. Sección IPN 300, acero A36.',
        'Carga permanente D = 10 kN/m y sobrecarga L = 15 kN/m, las dos en ambos tramos.',
        'Hallar el momento en el apoyo central para D, para L y para 1.2D + 1.6L, y el corte máximo.',
      ],
      steps: [
        'Creá los nodos (0, 0), (6, 0) y (12, 0) en "Nodo", y las barras 1–2 y 2–3 en "Barra", como en el primer ejercicio.',
        'En "Apoyo", poné "Artic." en el nodo 1 y "Móvil" en los nodos 2 y 3.',
        'Elegí "Carga" y la pestaña "Cargas". Desplegá "Combinaciones" y activá "Incluir casos y combinaciones de carga". La barra de cargas muestra ahora el caso activo: D, L, W o E.',
        'Con el caso D activo, elegí "Distribuida", tocá Z, escribí -10 en qI y qJ y hacé clic en las dos barras.',
        'Cambiá el caso activo a L, escribí -15 en qI y qJ y hacé clic otra vez en las dos barras. La tabla lista cuatro cargas, cada una con su caso.',
        'Tocá "Calcular" y elegí My. Con la lista del panel de resultados pasá de "Cargas permanentes" a "Sobrecarga de uso" y a 1.2D + 1.6L, y leé "Esfuerzos internos" en cada una.',
        'Abrí "Avanzado", después "Estados de carga y envolventes" dentro de "Influencia y cargas móviles", y tocá "Ver la envolvente". La tabla "Combinación que gobierna cada barra" dice qué combinación da cada máximo.',
      ],
      pictures: [
        { base: 'learn-continuous-beam-envelope', alt: 'Stabileo mostrando la envolvente de momentos de la viga de dos tramos y la combinación que gobierna cada barra', caption: 'La envolvente de las cuatro combinaciones: 1.2D + 1.6L gobierna las dos barras.' },
      ],
      rows: [
        ['Momento en el apoyo central, D', '10·6²/8 = 45 kN·m'],
        ['Momento en el apoyo central, L', '15·6²/8 = 67.5 kN·m'],
        ['Momento en el apoyo central, 1.2D + 1.6L', '1.2·45 + 1.6·67.5 = 162 kN·m'],
        ['Corte máximo, 1.2D + 1.6L', '5/8·36·6 = 135 kN'],
      ],
      hand: [
        'Dos tramos iguales con la misma carga uniforme se comportan, por simetría, como dos vigas empotradas en el apoyo central y articuladas en el otro extremo. El momento en el empotramiento es q·L²/8 y el corte ahí es 5·q·L/8.',
        'La carga combinada es 1.2·10 + 1.6·15 = 36 kN/m. El análisis es lineal, así que da lo mismo combinar primero las cargas o después los momentos: 162 kN·m.',
      ],
      next: [
        'Borrá la sobrecarga del segundo tramo: el momento en el apoyo central baja y el del tramo cargado sube. Por eso los reglamentos piden alternar la sobrecarga.',
        'Abrí "Vigas continuas" dentro de "Aprender paso a paso" para ver la ecuación de los tres momentos resuelta con los números de tu modelo.',
        'Agregá un tercer tramo de 4 m y buscá qué apoyo gobierna.',
      ],
    },
    pt: {
      title: 'Viga contínua com casos de carga, combinações e envoltória',
      description: 'Exercício resolvido: uma viga de dois vãos no Stabileo com carga permanente e sobrecarga, combinações e envoltória de momentos, conferida à mão.',
      lead: 'As estruturas reais são dimensionadas para combinações de cargas. Aqui você separa a carga permanente e a sobrecarga em casos, deixa o programa combiná-las e lê a envoltória e a combinação que governa.',
      statement: [
        'Uma viga de dois vãos iguais de 6 m, com apoio fixo à esquerda e apoios móveis nos outros dois. Seção IPN 300, aço A36.',
        'Carga permanente D = 10 kN/m e sobrecarga L = 15 kN/m, ambas nos dois vãos.',
        'Determinar o momento no apoio central para D, para L e para 1.2D + 1.6L, e o cortante máximo.',
      ],
      steps: [
        'Crie os nós (0, 0), (6, 0) e (12, 0) em "Nó", e as barras 1–2 e 2–3 em "Barra", como no primeiro exercício.',
        'Em "Apoio", coloque "Art." no nó 1 e "Móvel" nos nós 2 e 3.',
        'Escolha "Carga" e a aba "Cargas". Abra "Combinações" e ative "Incluir casos e combinações de carga". A barra de cargas mostra agora o caso ativo: D, L, W ou E.',
        'Com o caso D ativo, escolha "Distribuída", clique em Z, digite -10 em qI e qJ e clique nas duas barras.',
        'Mude o caso ativo para L, digite -15 em qI e qJ e clique outra vez nas duas barras. A tabela lista quatro cargas, cada uma com seu caso.',
        'Clique em "Calcular" e escolha My. Com a lista do painel de resultados, passe de "Cargas permanentes" a "Sobrecarga de uso" e a 1.2D + 1.6L, e leia "Esforços internos" em cada uma.',
        'Abra "Avançado", depois "Casos de carga e envoltórias" em "Influência e cargas móveis", e clique em "Ver a envoltória". A tabela "Combinação que governa cada barra" diz qual combinação dá cada máximo.',
      ],
      pictures: [
        { base: 'learn-continuous-beam-envelope', alt: 'Stabileo mostrando a envoltória de momentos da viga de dois vãos e a combinação que governa cada barra', caption: 'A envoltória das quatro combinações: 1.2D + 1.6L governa as duas barras.' },
      ],
      rows: [
        ['Momento no apoio central, D', '10·6²/8 = 45 kN·m'],
        ['Momento no apoio central, L', '15·6²/8 = 67.5 kN·m'],
        ['Momento no apoio central, 1.2D + 1.6L', '1.2·45 + 1.6·67.5 = 162 kN·m'],
        ['Cortante máximo, 1.2D + 1.6L', '5/8·36·6 = 135 kN'],
      ],
      hand: [
        'Dois vãos iguais com a mesma carga uniforme se comportam, por simetria, como duas vigas engastadas no apoio central e articuladas na outra extremidade. O momento no engaste é q·L²/8 e o cortante ali é 5·q·L/8.',
        'A carga combinada é 1.2·10 + 1.6·15 = 36 kN/m. A análise é linear, então dá no mesmo combinar primeiro as cargas ou depois os momentos: 162 kN·m.',
      ],
      next: [
        'Apague a sobrecarga do segundo vão: o momento no apoio central diminui e o do vão carregado aumenta. Por isso as normas pedem alternar a sobrecarga.',
        'Abra "Vigas contínuas" em "Aprender passo a passo" para ver a equação dos três momentos resolvida com os números do seu modelo.',
        'Acrescente um terceiro vão de 4 m e descubra qual apoio governa.',
      ],
    },
  }),
};
