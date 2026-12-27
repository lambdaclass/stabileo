import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.simpleBeam;

export const learnSimpleBeamPage: StandingPage = {
  path: '/learn/simple-beam',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('simple-beam', [`${e.r1} kN`, `${e.r3} kN`, `${e.mLoad} kN·m`, `${e.uzLoad} mm`], {
    en: {
      title: 'A simply supported beam with a distributed and a point load',
      description: 'Solved exercise: a 6 m steel beam in Stabileo, step by step, with reactions, bending moment and deflection to compare with the hand formulas.',
      lead: 'The first model of every program: a beam on two supports. You draw it, load it, solve it and read reactions, bending moment and deflection, and you check the four numbers by hand.',
      statement: [
        'A steel beam of 6 m, pinned at the left end and on a roller at the right end.',
        'Section IPN 300, steel A36 (E = 200 000 MPa): both are already in the empty project.',
        'A distributed load of 10 kN/m over the whole span and a point load of 20 kN at 2 m from the left support, both downward.',
        'Find the reactions, the bending moment under the point load and the deflection there.',
      ],
      steps: [
        'Choose "Node". In the "Nodes" tab, type x and z of each node and press "+ Node" after each one: (0, 0), (2, 0) and (6, 0). There is a node at 2 m so the point load has somewhere to go.',
        'Choose "Member". In the "Members" tab, create one from node 1 to node 2 and another from 2 to 3 with "+ Member".',
        'Choose "Support". With "Pin." active, click node 1. With "Roller" active, click node 3.',
        'Choose "Load" and "Distributed". Press the Z button, so the load is vertical, type -10 in qI and in qJ, and click both members.',
        'Choose "Point" and the vertical force (Fz), type -20 and click node 2. Loads go up when positive, so gravity is negative.',
        'Press "Solve". The results group offers the deformed shape and the N, My and Vz diagrams: choose My.',
        'Read the numbers in the "Displacements", "Reactions" and "Internal Forces" tabs of the results panel.',
      ],
      pictures: [
        { base: 'learn-simple-beam-model', alt: 'Stabileo in Basic 2D: the beam with its two supports, the distributed load and the point load, and the loads table', caption: 'The finished model, with its three loads in the table.' },
        { base: 'learn-simple-beam-moment', alt: 'Stabileo showing the bending moment diagram of the beam and its reactions', caption: 'The bending moment, drawn on the tension side, and the reactions.' },
      ],
      rows: [
        ['Reaction at node 1', '10·6/2 + 20·4/6 = 43.33 kN'],
        ['Reaction at node 3', '10·6/2 + 20·2/6 = 36.67 kN'],
        ['Moment at node 2', '10·2·4/2 + 20·2·4/6 = 66.67 kN·m'],
        ['Deflection at node 2 (downward)', '7.48 + 3.63 = 11.11 mm'],
      ],
      hand: [
        'Reactions and moments come from equilibrium alone, so they must match to the last digit. If they do not, the model is different from the statement: look at the loads first.',
        'The deflection adds two table cases with EI = 19 600 kN·m²: q·x·(L³ − 2·L·x² + x³)/(24·EI) for the distributed load and P·a²·b²/(3·EI·L) for the point load.',
        'It differs by 0.15 %. Section tables print Iy = 9 800 cm⁴ for an IPN 300; Stabileo integrates the outline of the profile and gets 9 786 cm⁴. With that value the formula gives the same 11.13 mm.',
      ],
      next: [
        'Open "Advanced", then "Section analysis" under "Members, sections and stresses", and click a member near node 2: the bending stress is about 102 MPa, which is 66.67 kN·m over the section modulus of 653 cm³.',
        'Change the roller to "Fixed" and solve again: the moment at midspan drops and a negative moment appears at the support.',
        'Move node 2 to x = 3 and predict the reactions before you solve.',
      ],
    },
    es: {
      title: 'Viga simplemente apoyada con carga distribuida y puntual',
      description: 'Ejercicio resuelto: una viga de acero de 6 m en Stabileo, paso a paso, con reacciones, momento y flecha para comparar con las fórmulas a mano.',
      lead: 'El primer modelo de cualquier programa: una viga sobre dos apoyos. La dibujás, la cargás, la calculás y leés reacciones, momento flector y flecha, y verificás los cuatro números a mano.',
      statement: [
        'Una viga de acero de 6 m, con apoyo fijo en el extremo izquierdo y móvil en el derecho.',
        'Sección IPN 300, acero A36 (E = 200 000 MPa): las dos ya están en el proyecto en blanco.',
        'Una carga distribuida de 10 kN/m en toda la luz y una puntual de 20 kN a 2 m del apoyo izquierdo, las dos hacia abajo.',
        'Hallar las reacciones, el momento flector bajo la carga puntual y la flecha en ese punto.',
      ],
      steps: [
        'Elegí "Nodo". En la pestaña "Nodos", escribí x y z de cada nodo y tocá "+ Nodo" después de cada uno: (0, 0), (2, 0) y (6, 0). Hay un nodo a los 2 m para poder aplicar ahí la carga puntual.',
        'Elegí "Barra". En la pestaña "Barras", creá una del nodo 1 al 2 y otra del 2 al 3 con "+ Barra".',
        'Elegí "Apoyo". Con "Artic." activo, hacé clic en el nodo 1. Con "Móvil" activo, hacé clic en el nodo 3.',
        'Elegí "Carga" y "Distribuida". Tocá el botón Z, para que la carga sea vertical, escribí -10 en qI y en qJ y hacé clic en las dos barras.',
        'Elegí "Puntual" y la fuerza vertical (Fz), escribí -20 y hacé clic en el nodo 2. Las cargas positivas van hacia arriba, así que la gravedad es negativa.',
        'Tocá "Calcular". El grupo de resultados ofrece la deformada y los diagramas N, My y Vz: elegí My.',
        'Leé los números en las pestañas "Desplazamientos", "Reacciones" y "Esfuerzos internos" del panel de resultados.',
      ],
      pictures: [
        { base: 'learn-simple-beam-model', alt: 'Stabileo en Básico 2D: la viga con sus dos apoyos, la carga distribuida y la puntual, y la tabla de cargas', caption: 'El modelo terminado, con sus tres cargas en la tabla.' },
        { base: 'learn-simple-beam-moment', alt: 'Stabileo mostrando el diagrama de momento flector de la viga y sus reacciones', caption: 'El momento flector, dibujado del lado traccionado, y las reacciones.' },
      ],
      rows: [
        ['Reacción en el nodo 1', '10·6/2 + 20·4/6 = 43.33 kN'],
        ['Reacción en el nodo 3', '10·6/2 + 20·2/6 = 36.67 kN'],
        ['Momento en el nodo 2', '10·2·4/2 + 20·2·4/6 = 66.67 kN·m'],
        ['Flecha en el nodo 2 (hacia abajo)', '7.48 + 3.63 = 11.11 mm'],
      ],
      hand: [
        'Las reacciones y los momentos salen solo del equilibrio, así que tienen que coincidir hasta el último dígito. Si no coinciden, el modelo es distinto del enunciado: mirá primero las cargas.',
        'La flecha suma dos casos de tabla con EI = 19 600 kN·m²: q·x·(L³ − 2·L·x² + x³)/(24·EI) para la carga distribuida y P·a²·b²/(3·EI·L) para la puntual.',
        'Difiere un 0.15 %. Las tablas de perfiles dan Iy = 9 800 cm⁴ para un IPN 300; Stabileo integra el contorno del perfil y obtiene 9 786 cm⁴. Con ese valor la fórmula da los mismos 11.13 mm.',
      ],
      next: [
        'Abrí "Avanzado", después "Análisis de sección" dentro de "Barras, secciones y tensiones", y hacé clic en una barra cerca del nodo 2: la tensión de flexión es de unos 102 MPa, que son 66.67 kN·m sobre el módulo resistente de 653 cm³.',
        'Cambiá el apoyo móvil por "Empot." y volvé a calcular: el momento en el tramo baja y aparece un momento negativo en el apoyo.',
        'Mové el nodo 2 a x = 3 y predecí las reacciones antes de calcular.',
      ],
    },
    pt: {
      title: 'Viga biapoiada com carga distribuída e concentrada',
      description: 'Exercício resolvido: uma viga de aço de 6 m no Stabileo, passo a passo, com reações, momento e flecha para comparar com as fórmulas à mão.',
      lead: 'O primeiro modelo de qualquer programa: uma viga sobre dois apoios. Você desenha, carrega, calcula e lê reações, momento fletor e flecha, e confere os quatro números à mão.',
      statement: [
        'Uma viga de aço de 6 m, com apoio fixo na extremidade esquerda e móvel na direita.',
        'Seção IPN 300, aço A36 (E = 200 000 MPa): as duas já estão no projeto em branco.',
        'Uma carga distribuída de 10 kN/m em todo o vão e uma concentrada de 20 kN a 2 m do apoio esquerdo, ambas para baixo.',
        'Determinar as reações, o momento fletor sob a carga concentrada e a flecha nesse ponto.',
      ],
      steps: [
        'Escolha "Nó". Na aba "Nós", digite x e z de cada nó e clique em "+ Nó" depois de cada um: (0, 0), (2, 0) e (6, 0). Há um nó aos 2 m para poder aplicar ali a carga concentrada.',
        'Escolha "Barra". Na aba "Barras", crie uma do nó 1 ao 2 e outra do 2 ao 3 com "+ Barra".',
        'Escolha "Apoio". Com "Art." ativo, clique no nó 1. Com "Móvel" ativo, clique no nó 3.',
        'Escolha "Carga" e "Distribuída". Clique no botão Z, para que a carga seja vertical, digite -10 em qI e em qJ e clique nas duas barras.',
        'Escolha "Concentrada" e a força vertical (Fz), digite -20 e clique no nó 2. As cargas positivas vão para cima, então a gravidade é negativa.',
        'Clique em "Calcular". O grupo de resultados oferece a deformada e os diagramas N, My e Vz: escolha My.',
        'Leia os números nas abas "Deslocamentos", "Reações" e "Esforços internos" do painel de resultados.',
      ],
      pictures: [
        { base: 'learn-simple-beam-model', alt: 'Stabileo no Básico 2D: a viga com os dois apoios, a carga distribuída e a concentrada, e a tabela de cargas', caption: 'O modelo pronto, com as três cargas na tabela.' },
        { base: 'learn-simple-beam-moment', alt: 'Stabileo mostrando o diagrama de momento fletor da viga e as reações', caption: 'O momento fletor, desenhado do lado tracionado, e as reações.' },
      ],
      rows: [
        ['Reação no nó 1', '10·6/2 + 20·4/6 = 43.33 kN'],
        ['Reação no nó 3', '10·6/2 + 20·2/6 = 36.67 kN'],
        ['Momento no nó 2', '10·2·4/2 + 20·2·4/6 = 66.67 kN·m'],
        ['Flecha no nó 2 (para baixo)', '7.48 + 3.63 = 11.11 mm'],
      ],
      hand: [
        'As reações e os momentos saem apenas do equilíbrio, então devem coincidir até o último dígito. Se não coincidirem, o modelo é diferente do enunciado: olhe primeiro as cargas.',
        'A flecha soma dois casos de tabela com EI = 19 600 kN·m²: q·x·(L³ − 2·L·x² + x³)/(24·EI) para a carga distribuída e P·a²·b²/(3·EI·L) para a concentrada.',
        'Ela difere em 0.15 %. As tabelas de perfis dão Iy = 9 800 cm⁴ para um IPN 300; o Stabileo integra o contorno do perfil e obtém 9 786 cm⁴. Com esse valor a fórmula dá os mesmos 11.13 mm.',
      ],
      next: [
        'Abra "Avançado", depois "Análise de seção" em "Barras, seções e tensões", e clique em uma barra perto do nó 2: a tensão de flexão é de cerca de 102 MPa, que são 66.67 kN·m sobre o módulo resistente de 653 cm³.',
        'Troque o apoio móvel por "Engaste" e calcule de novo: o momento no vão diminui e aparece um momento negativo no apoio.',
        'Mova o nó 2 para x = 3 e preveja as reações antes de calcular.',
      ],
    },
  }),
};
