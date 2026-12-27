import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.spaceFrame;

export const learnSpaceFramePage: StandingPage = {
  path: '/learn/space-frame',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('space-frame', [`${e.fz} kN`, `${e.torsion} kN·m`, `${e.my} kN·m`, `${e.uz} mm`], {
    en: {
      title: 'Your first 3D model: a cantilever that bends and twists',
      description: 'Solved exercise: an L-shaped steel tube in Basic 3D in Stabileo, with bending, torsion and the deflection of the tip checked by hand.',
      lead: 'In space, a load off the axis of a member twists it. This two-member cantilever is the smallest model that shows bending and torsion together.',
      statement: [
        'An L-shaped cantilever in the horizontal plane: 3 m along X from the fixed end and then 2 m along Y.',
        'Round tube CHS 168.3x7.1, steel A500 Gr. C (G = 76 923 MPa).',
        'A load of 10 kN downward at the free end.',
        'Find the reactions, the torsion in the first member and the deflection of the tip.',
      ],
      steps: [
        'The empty project opens in "Basic 3D". In "Node", create (0, 0, 0), (3, 0, 0) and (3, 2, 0); each one now has x, y and z.',
        'In "Member", create 1–2 and 2–3.',
        'Choose "Sections" and "Change section". Pick family CHS and size CHS 168.3x7.1. The tube brings its usual steel, A500 Gr. C.',
        'Choose "Support" and "Fixed", and click node 1.',
        'Choose "Load", "Point" and Fz, type -10 and click node 3.',
        'Press "Solve". In 3D the results group has My, Mz, Vy, Vz and T: choose T and rotate the view by dragging.',
        'Read the "Reactions" and "Displacements" tabs.',
      ],
      pictures: [
        { base: 'learn-space-frame-torsion', alt: 'Stabileo in Basic 3D showing the torsion diagram of the first member of the cantilever and the displacements table', caption: 'Torsion: constant in the first member, zero in the second.' },
      ],
      rows: [
        ['Vertical reaction', '10 kN'],
        ['Torsion in the first member', '10·2 = 20 kN·m'],
        ['Bending moment at the fixed end', '10·3 = 30 kN·m'],
        ['Deflection of the tip (downward)', '38.5 + 11.4 + 66.7 = 116.5 mm'],
      ],
      hand: [
        'The load is 2 m away from the axis of the first member, so it twists it with 10·2 kN·m and bends it with 10·3 kN·m at the fixed end. The second member only bends.',
        'The tip goes down for three reasons: bending of the first member, P·a³/(3·EI) = 38.5 mm; bending of the second, P·b³/(3·EI) = 11.4 mm; and the twist of the first one, T·a/(G·J), times the 2 m arm = 66.7 mm.',
        'More than half of the deflection comes from torsion, even in a closed tube, which is the shape that resists it best.',
      ],
      next: [
        'Change the section to an IPN 300, which weighs almost twice as much, and see the deflection reach almost 3 m. An open section has almost no torsional stiffness.',
        'Change the load to Fx and predict which diagrams are zero before you solve.',
        'Put a "Fixed" support at node 3 too and move the load to node 2: now it has two ways to the ground, and the torsion drops.',
      ],
    },
    es: {
      title: 'Tu primer modelo 3D: un voladizo que flexiona y se tuerce',
      description: 'Ejercicio resuelto: un tubo de acero en L en Básico 3D de Stabileo, con flexión, torsión y descenso de la punta verificados a mano.',
      lead: 'En el espacio, una carga fuera del eje de una barra la tuerce. Este voladizo de dos barras es el modelo más chico que muestra flexión y torsión juntas.',
      statement: [
        'Un voladizo en L en el plano horizontal: 3 m según X desde el empotramiento y después 2 m según Y.',
        'Tubo circular CHS 168.3x7.1, acero A500 Gr. C (G = 76 923 MPa).',
        'Una carga de 10 kN hacia abajo en el extremo libre.',
        'Hallar las reacciones, la torsión en la primera barra y el descenso de la punta.',
      ],
      steps: [
        'El proyecto en blanco se abre en "Básico 3D". En "Nodo", creá (0, 0, 0), (3, 0, 0) y (3, 2, 0); ahora cada uno tiene x, y y z.',
        'En "Barra", creá 1–2 y 2–3.',
        'Elegí "Secciones" y "Cambiar sección". Elegí la familia CHS y el tamaño CHS 168.3x7.1. El tubo trae su acero habitual, A500 Gr. C.',
        'Elegí "Apoyo" y "Empot.", y hacé clic en el nodo 1.',
        'Elegí "Carga", "Puntual" y Fz, escribí -10 y hacé clic en el nodo 3.',
        'Tocá "Calcular". En 3D el grupo de resultados tiene My, Mz, Vy, Vz y T: elegí T y girá la vista arrastrando.',
        'Leé las pestañas "Reacciones" y "Desplazamientos".',
      ],
      pictures: [
        { base: 'learn-space-frame-torsion', alt: 'Stabileo en Básico 3D mostrando el diagrama de torsión de la primera barra del voladizo y la tabla de desplazamientos', caption: 'Torsión: constante en la primera barra, nula en la segunda.' },
      ],
      rows: [
        ['Reacción vertical', '10 kN'],
        ['Torsión en la primera barra', '10·2 = 20 kN·m'],
        ['Momento flector en el empotramiento', '10·3 = 30 kN·m'],
        ['Descenso de la punta', '38.5 + 11.4 + 66.7 = 116.5 mm'],
      ],
      hand: [
        'La carga está a 2 m del eje de la primera barra, así que la tuerce con 10·2 kN·m y la flexiona con 10·3 kN·m en el empotramiento. La segunda barra solo flexiona.',
        'La punta baja por tres motivos: la flexión de la primera barra, P·a³/(3·EI) = 38.5 mm; la flexión de la segunda, P·b³/(3·EI) = 11.4 mm; y el giro de la primera, T·a/(G·J), por el brazo de 2 m = 66.7 mm.',
        'Más de la mitad del descenso viene de la torsión, incluso en un tubo cerrado, que es la forma que mejor la resiste.',
      ],
      next: [
        'Cambiá la sección por un IPN 300, que pesa casi el doble, y mirá cómo el descenso llega a casi 3 m. Una sección abierta casi no tiene rigidez a torsión.',
        'Cambiá la carga a Fx y predecí qué diagramas son nulos antes de calcular.',
        'Poné un apoyo "Empot." también en el nodo 3 y pasá la carga al nodo 2: ahora tiene dos caminos al suelo, y la torsión baja.',
      ],
    },
    pt: {
      title: 'Seu primeiro modelo 3D: um balanço que flexiona e torce',
      description: 'Exercício resolvido: um tubo de aço em L no Básico 3D do Stabileo, com flexão, torção e deslocamento da ponta conferidos à mão.',
      lead: 'No espaço, uma carga fora do eixo de uma barra a torce. Este balanço de duas barras é o menor modelo que mostra flexão e torção juntas.',
      statement: [
        'Um balanço em L no plano horizontal: 3 m segundo X a partir do engaste e depois 2 m segundo Y.',
        'Tubo circular CHS 168.3x7.1, aço A500 Gr. C (G = 76 923 MPa).',
        'Uma carga de 10 kN para baixo na extremidade livre.',
        'Determinar as reações, a torção na primeira barra e o deslocamento da ponta.',
      ],
      steps: [
        'O projeto em branco abre no "Básico 3D". Em "Nó", crie (0, 0, 0), (3, 0, 0) e (3, 2, 0); agora cada um tem x, y e z.',
        'Em "Barra", crie 1–2 e 2–3.',
        'Escolha "Seções" e "Alterar seção". Escolha a família CHS e o tamanho CHS 168.3x7.1. O tubo traz o seu aço habitual, A500 Gr. C.',
        'Escolha "Apoio" e "Engaste", e clique no nó 1.',
        'Escolha "Carga", "Concentrada" e Fz, digite -10 e clique no nó 3.',
        'Clique em "Calcular". Em 3D o grupo de resultados tem My, Mz, Vy, Vz e T: escolha T e gire a vista arrastando.',
        'Leia as abas "Reações" e "Deslocamentos".',
      ],
      pictures: [
        { base: 'learn-space-frame-torsion', alt: 'Stabileo no Básico 3D mostrando o diagrama de torção da primeira barra do balanço e a tabela de deslocamentos', caption: 'Torção: constante na primeira barra, nula na segunda.' },
      ],
      rows: [
        ['Reação vertical', '10 kN'],
        ['Torção na primeira barra', '10·2 = 20 kN·m'],
        ['Momento fletor no engaste', '10·3 = 30 kN·m'],
        ['Deslocamento da ponta (para baixo)', '38.5 + 11.4 + 66.7 = 116.5 mm'],
      ],
      hand: [
        'A carga está a 2 m do eixo da primeira barra, então a torce com 10·2 kN·m e a flexiona com 10·3 kN·m no engaste. A segunda barra só flexiona.',
        'A ponta desce por três motivos: a flexão da primeira barra, P·a³/(3·EI) = 38.5 mm; a flexão da segunda, P·b³/(3·EI) = 11.4 mm; e o giro da primeira, T·a/(G·J), vezes o braço de 2 m = 66.7 mm.',
        'Mais da metade do deslocamento vem da torção, mesmo em um tubo fechado, que é a forma que melhor resiste a ela.',
      ],
      next: [
        'Troque a seção por um IPN 300, que pesa quase o dobro, e veja o deslocamento chegar a quase 3 m. Uma seção aberta quase não tem rigidez à torção.',
        'Mude a carga para Fx e preveja quais diagramas são nulos antes de calcular.',
        'Coloque um apoio "Engaste" também no nó 3 e passe a carga para o nó 2: agora ela tem dois caminhos até o solo, e a torção diminui.',
      ],
    },
  }),
};
