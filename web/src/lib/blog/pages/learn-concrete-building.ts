import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.building;

export const learnConcreteBuildingPage: StandingPage = {
  path: '/learn/concrete-building',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('concrete-building', [`${e.vertical.toFixed(1)} kN`, `${e.corner} kN`, `${e.middle} kN`, `3 Ø12 · ${e.beam}`], {
    en: {
      title: 'A three-story concrete building, from the plan to the rebar',
      description: 'Solved exercise: a three-story reinforced concrete building in Stabileo PRO, drawn on the plan, loaded, solved and reinforced to ACI 318-19.',
      lead: 'The last exercise puts it all together. You draw one story on the plan, copy it, load it, solve it and get the reinforcement of beams, columns, slabs and footings.',
      statement: [
        'A building of two bays of 5 m along X and one of 5 m along Y, with stories of 3.5, 3 and 3 m.',
        'Columns 30×30 cm, beams 20×50 cm and slabs of 15 cm. Concrete f’c 4000 psi (27.6 MPa), 24 kN/m³.',
        'Over the self-weight, 1.5 kN/m² of dead load on every story and a live load of 2 kN/m² on the first two and 1 kN/m² on the roof.',
        'Find the load that reaches the ground and design the reinforcement to ACI 318-19.',
      ],
      steps: [
        'Open "Modelers", then "Building modeler, storey by storey". In "Stories", type 3.5; 3; 3 in "Story heights" and press "Generate".',
        'In "Grid lines along Y (constant x)", type 5; 5 in "Bays" and press "Generate". In "Grid lines along X (constant y)", type 5 and press "Generate".',
        'Go to "Columns and walls" and press "Draw columns and walls on the plan". Choose the method "Click", leave the section at 30 × 30 and set "To" to N3, so each column goes up to the roof. Click the six crossings of the axes.',
        'Go to "Beams", choose the method "Axis" and click along this path, without stopping: (5, 0), (0, 0), (0, 5), (5, 5), (10, 5), (10, 0), (5, 0) and (5, 5). Those are 7 beams.',
        'Go to "Slabs" and click once inside each of the two panels.',
        'Open "Transform", and in "Copy between levels" copy from N1 to N2 and N3 with "Copy". The model has 24 nodes and 39 members.',
        'Go back to the building modeler, to "Review and loads". Type 1.5 of dead load on the three stories, and a live load of 2 on N1 and N2 and 1 on N3. Self-weight is already on. The review must say "Nothing to review: the building holds together."',
        'Press "Solve" and look at the reactions in the results.',
        'Open "Concrete sheets", choose ACI 318-19 and press "Design reinforcement". The panel counts beams, columns, slabs and footings, and how many fail: none.',
        'Press "Open the sheets" to see each member with its bars, its ratio and its drawings. "Bars in 3D" draws the reinforcement in the model.',
      ],
      pictures: [
        { base: 'learn-concrete-building-model', alt: 'Stabileo PRO with the three-story building and the loads of each story', caption: 'The building before solving, with the loads of each story in the panel.' },
        { base: 'learn-concrete-building-sheet', alt: 'Stabileo concrete sheet to ACI 318-19 with the reinforcement of the 21 beams', caption: 'The sheet of beams to ACI 318-19: bars, stirrups, ratio and status of each one.' },
      ],
      rows: [
        ['Sum of the vertical reactions, D + L', '540 + 252 + 123.1 + 225 + 250 = 1390.1 kN'],
        ['Reaction of each corner column', 'less than half of a middle one'],
        ['Reaction of each middle column', '(1390.1 − 4·167.8)/2 = 359.5 kN'],
        ['Bottom bars of an edge beam, and ratio', 'below 1: it passes'],
      ],
      hand: [
        'Add up the weights. Slabs: 3·50 m²·0.15·24 = 540 kN. Beams: 3·35 m·0.2·0.5·24 = 252 kN. Columns: 6·9.5 m·0.3·0.3·24 = 123.1 kN. Dead load: 3·50·1.5 = 225 kN. Live load: 50·(2 + 2 + 1) = 250 kN.',
        'The total is 1390.1 kN and the program must give the same. It is the first check of any building: if it does not close, a slab has no load or a column has no support.',
        'The middle columns receive twice the slab area and one more beam per story, so they carry a little more than twice as much as the corner ones.',
        'These modules are being tested, as the notice in the app says. Check independently any result that will be built.',
      ],
      next: [
        'Change the code in the sheets to EN 1992-1-1 or CIRSOC 201 and compare the bars.',
        'Go back to the plan, delete the middle beam of N1 and design again: the slab of 5 × 10 m needs more steel.',
        'Take the reinforcement with you: "Drawings" in the sheets makes them in DXF and PDF, and "Bending schedule" lists every bar with its shape and weight.',
      ],
    },
    es: {
      title: 'Un edificio de hormigón de tres plantas, del plano a las armaduras',
      description: 'Ejercicio resuelto: un edificio de hormigón armado de tres plantas en Stabileo PRO, dibujado en planta, cargado, calculado y armado con ACI 318-19.',
      lead: 'El último ejercicio junta todo. Dibujás una planta, la copiás, la cargás, calculás y obtenés las armaduras de vigas, columnas, losas y bases.',
      statement: [
        'Un edificio de dos vanos de 5 m según X y uno de 5 m según Y, con plantas de 3.5, 3 y 3 m.',
        'Columnas de 30×30 cm, vigas de 20×50 cm y losas de 15 cm. Hormigón f’c 4000 psi (27.6 MPa), 24 kN/m³.',
        'Sobre el peso propio, 1.5 kN/m² de carga permanente en todas las plantas y una sobrecarga de 2 kN/m² en las dos primeras y 1 kN/m² en la azotea.',
        'Hallar la carga que llega al suelo y dimensionar las armaduras con ACI 318-19.',
      ],
      steps: [
        'Abrí "Modeladores", después "Modelador de edificios por planta". En "Plantas", escribí 3.5; 3; 3 en "Alturas de piso" y tocá "Generar".',
        'En "Ejes a lo largo de Y (x constante)", escribí 5; 5 en "Vanos" y tocá "Generar". En "Ejes a lo largo de X (y constante)", escribí 5 y tocá "Generar".',
        'Pasá a "Columnas y tabiques" y tocá "Dibujar columnas y tabiques en planta". Elegí el método "Clic", dejá la sección en 30 × 30 y poné "Hasta" en N3, así cada columna llega a la azotea. Hacé clic en los seis cruces de ejes.',
        'Pasá a "Vigas", elegí el método "Eje" y hacé clic en este recorrido, sin cortar: (5, 0), (0, 0), (0, 5), (5, 5), (10, 5), (10, 0), (5, 0) y (5, 5). Son 7 vigas.',
        'Pasá a "Losas" y hacé un clic dentro de cada uno de los dos paños.',
        'Abrí "Transformar", y en "Copiar entre niveles" copiá de N1 a N2 y N3 con "Copiar". El modelo tiene 24 nodos y 39 barras.',
        'Volvé al modelador de edificios, a "Revisión y cargas". Escribí 1.5 de carga permanente en las tres plantas, y una sobrecarga de 2 en N1 y N2 y 1 en N3. El peso propio ya está activo. La revisión tiene que decir "Nada para revisar: el edificio cierra."',
        'Tocá "Calcular" y mirá las reacciones en los resultados.',
        'Abrí "Planillas de hormigón", elegí ACI 318-19 y tocá "Dimensionar armaduras". El panel cuenta vigas, columnas, losas y bases, y cuántas no cumplen: ninguna.',
        'Tocá "Abrir las planillas" para ver cada elemento con sus barras, su aprovechamiento y sus planos. "Barras en 3D" dibuja las armaduras en el modelo.',
      ],
      pictures: [
        { base: 'learn-concrete-building-model', alt: 'Stabileo PRO con el edificio de tres plantas y las cargas de cada una', caption: 'El edificio antes de calcular, con las cargas de cada planta en el panel.' },
        { base: 'learn-concrete-building-sheet', alt: 'Planilla de hormigón de Stabileo con ACI 318-19 y las armaduras de las 21 vigas', caption: 'La planilla de vigas con ACI 318-19: barras, estribos, aprovechamiento y estado de cada una.' },
      ],
      rows: [
        ['Suma de reacciones verticales, D + L', '540 + 252 + 123.1 + 225 + 250 = 1390.1 kN'],
        ['Reacción de cada columna de esquina', 'menos de la mitad de una central'],
        ['Reacción de cada columna central', '(1390.1 − 4·167.8)/2 = 359.5 kN'],
        ['Barras inferiores de una viga de borde y su aprovechamiento', 'menor que 1: cumple'],
      ],
      hand: [
        'Sumá los pesos. Losas: 3·50 m²·0.15·24 = 540 kN. Vigas: 3·35 m·0.2·0.5·24 = 252 kN. Columnas: 6·9.5 m·0.3·0.3·24 = 123.1 kN. Carga permanente: 3·50·1.5 = 225 kN. Sobrecarga: 50·(2 + 2 + 1) = 250 kN.',
        'El total es 1390.1 kN y el programa tiene que dar lo mismo. Es la primera verificación de cualquier edificio: si no cierra, hay una losa sin carga o una columna sin apoyo.',
        'Las columnas centrales reciben el doble de superficie de losa y una viga más por planta, así que llevan un poco más del doble que las de esquina.',
        'Estos módulos están en prueba, como avisa la app. Verificá por tu cuenta cualquier resultado que se vaya a construir.',
      ],
      next: [
        'Cambiá el reglamento de las planillas a EN 1992-1-1 o CIRSOC 201 y compará las barras.',
        'Volvé a la planta, borrá la viga central de N1 y dimensioná otra vez: la losa de 5 × 10 m necesita más acero.',
        'Llevate las armaduras: "Planos", en las planillas, los hace en DXF y PDF, y "Planilla de doblado" lista cada barra con su forma y su peso.',
      ],
    },
    pt: {
      title: 'Um edifício de concreto de três pavimentos, da planta às armaduras',
      description: 'Exercício resolvido: um edifício de concreto armado de três pavimentos no Stabileo PRO, desenhado em planta, calculado e armado pela ACI 318-19.',
      lead: 'O último exercício junta tudo. Você desenha um pavimento, copia, carrega, calcula e obtém as armaduras de vigas, pilares, lajes e sapatas.',
      statement: [
        'Um edifício de dois vãos de 5 m segundo X e um de 5 m segundo Y, com pavimentos de 3.5, 3 e 3 m.',
        'Pilares de 30×30 cm, vigas de 20×50 cm e lajes de 15 cm. Concreto f’c 4000 psi (27.6 MPa), 24 kN/m³.',
        'Sobre o peso próprio, 1.5 kN/m² de carga permanente em todos os pavimentos e uma sobrecarga de 2 kN/m² nos dois primeiros e 1 kN/m² na cobertura.',
        'Determinar a carga que chega ao solo e dimensionar as armaduras pela ACI 318-19.',
      ],
      steps: [
        'Abra "Modeladores", depois "Modelador de edifícios por pavimento". Em "Pavimentos", digite 3.5; 3; 3 em "Alturas de pavimento" e clique em "Gerar".',
        'Em "Eixos ao longo de Y (x constante)", digite 5; 5 em "Vãos" e clique em "Gerar". Em "Eixos ao longo de X (y constante)", digite 5 e clique em "Gerar".',
        'Vá para "Pilares e paredes" e clique em "Desenhar pilares e paredes na planta". Escolha o método "Clique", deixe a seção em 30 × 30 e coloque "Até" em N3, assim cada pilar chega à cobertura. Clique nos seis cruzamentos dos eixos.',
        'Vá para "Vigas", escolha o método "Eixo" e clique neste percurso, sem parar: (5, 0), (0, 0), (0, 5), (5, 5), (10, 5), (10, 0), (5, 0) e (5, 5). São 7 vigas.',
        'Vá para "Lajes" e clique uma vez dentro de cada um dos dois painéis.',
        'Abra "Transformar", e em "Copiar entre níveis" copie de N1 para N2 e N3 com "Copiar". O modelo tem 24 nós e 39 barras.',
        'Volte ao modelador de edifícios, em "Revisão e cargas". Digite 1.5 de carga permanente nos três pavimentos, e uma sobrecarga de 2 em N1 e N2 e 1 em N3. O peso próprio já está ativo. A revisão deve dizer "Nada a revisar: o edifício fecha."',
        'Clique em "Calcular" e olhe as reações nos resultados.',
        'Abra "Planilhas de concreto", escolha ACI 318-19 e clique em "Dimensionar armaduras". O painel conta vigas, pilares, lajes e sapatas, e quantos não passam: nenhum.',
        'Clique em "Abrir as planilhas" para ver cada elemento com as barras, o aproveitamento e os desenhos. "Barras em 3D" desenha as armaduras no modelo.',
      ],
      pictures: [
        { base: 'learn-concrete-building-model', alt: 'Stabileo PRO com o edifício de três pavimentos e as cargas de cada um', caption: 'O edifício antes de calcular, com as cargas de cada pavimento no painel.' },
        { base: 'learn-concrete-building-sheet', alt: 'Planilha de concreto do Stabileo pela ACI 318-19 com as armaduras das 21 vigas', caption: 'A planilha de vigas pela ACI 318-19: barras, estribos, aproveitamento e estado de cada uma.' },
      ],
      rows: [
        ['Soma das reações verticais, D + L', '540 + 252 + 123.1 + 225 + 250 = 1390.1 kN'],
        ['Reação de cada pilar de canto', 'menos da metade de um central'],
        ['Reação de cada pilar central', '(1390.1 − 4·167.8)/2 = 359.5 kN'],
        ['Barras inferiores de uma viga de borda e o seu aproveitamento', 'menor que 1: passa'],
      ],
      hand: [
        'Some os pesos. Lajes: 3·50 m²·0.15·24 = 540 kN. Vigas: 3·35 m·0.2·0.5·24 = 252 kN. Pilares: 6·9.5 m·0.3·0.3·24 = 123.1 kN. Carga permanente: 3·50·1.5 = 225 kN. Sobrecarga: 50·(2 + 2 + 1) = 250 kN.',
        'O total é 1390.1 kN e o programa deve dar o mesmo. É a primeira verificação de qualquer edifício: se não fecha, há uma laje sem carga ou um pilar sem apoio.',
        'Os pilares centrais recebem o dobro de área de laje e uma viga a mais por pavimento, então levam um pouco mais do dobro que os de canto.',
        'Estes módulos estão em teste, como avisa o app. Verifique por conta própria qualquer resultado que vá ser construído.',
      ],
      next: [
        'Mude a norma das planilhas para EN 1992-1-1 ou NBR 6118 e compare as barras.',
        'Volte à planta, apague a viga central de N1 e dimensione de novo: a laje de 5 × 10 m precisa de mais aço.',
        'Leve as armaduras: "Desenhos", nas planilhas, as faz em DXF e PDF, e "Planilha de dobramento" lista cada barra com a sua forma e o seu peso.',
      ],
    },
  }),
};
