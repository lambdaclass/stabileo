import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.shed;

export const learnSteelShedPage: StandingPage = {
  path: '/learn/steel-shed',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('steel-shed', [`${e.vertical.toFixed(1)} kN`, e.column, e.rafter, `IPE 330 · ${e.rafterFixed}`], {
    en: {
      title: 'A steel shed, from the generator to the member checks',
      description: 'Solved exercise: a 10 × 25 m steel shed in Stabileo PRO, generated, loaded, solved with P-Delta, checked to AISC 360-22 and corrected.',
      lead: 'PRO mode carries a project from the geometry to the design. You generate a shed, load it, check every member to AISC 360-22, find that the rafters fail and let the program size them.',
      statement: [
        'A shed of 10 m span and 25 m length: 6 portal frames every 5 m, 6 m of clear height and a ridge 1 m higher.',
        'Columns HEB 160, rafters IPE 200, purlins UPN 100 and bracing L 50x50x5, all of A36 steel.',
        'On the rafters, dead load 1.5 kN/m and live load 4.8 kN/m; on the columns, wind of 2 kN/m along X; and the self-weight of the steel.',
        'Check the members with second-order analysis and correct what fails.',
      ],
      steps: [
        'Open "Modelers", then "Generators", and choose "Shed". Leave the geometry as proposed.',
        'Under "Columns" choose "Solid web". Under "Roof", set "Lattice beam shape" to "Solid-web portal". Under "Sections and material", choose the A36 grade (ASTM).',
        'Under "Where", choose "At coordinates", press "Show in the model" and then "Insert". The model has 30 nodes and 51 members.',
        'Open "Loads" and press "Add load". Case "Dead load", direction "Gravity", value 1.5, "Apply to" "Section" IPE 200, and "Apply".',
        'Repeat with "Live load" and 4.8 on IPE 200, and with "Wind", direction X, and 2 on HEB 160.',
        'Go back to case "Dead load", open "More load types", choose "Self-weight" and add it to the whole model.',
        'In "Specifications", under "Analysis", set "Each combination" to "P-Delta". AISC 360 asks for second-order forces.',
        'Press "Solve". Then open "Steel sheets" and choose ANSI/AISC 360-22 as the code.',
        'Open the beams table. The 12 rafters are in red. Press "Correct the failing ones": the program picks the lightest profile of the family that passes, solves again and repeats until all of them do.',
        'Take it with you: "Whole sheet as Excel" saves the checks, the cut list and the order, and "Calculation report…", under "Export", the model, the loads and the analysis.',
      ],
      pictures: [
        { base: 'learn-steel-shed-model', alt: 'Stabileo PRO with the generated shed, its loads and the table of load cases', caption: 'The generated shed with its loads, before solving.' },
        { base: 'learn-steel-shed-sheet', alt: 'Stabileo steel sheet to AISC 360-22: the IPE 200 rafters fail and the proposal is IPE 330', caption: 'The steel sheet: each row is a member, with the check that governs it and the proposed profile.' },
      ],
      rows: [
        ['Sum of the vertical reactions, D + L', '61.19·(1.5 + 4.8) + 55.7 = 441.2 kN'],
        ['Highest column ratio (HEB 160)', 'below 1: it passes'],
        ['Highest rafter ratio (IPE 200)', 'above 1: it fails in bending'],
        ['Rafters after the correction, and their ratio', 'below 1: they pass'],
      ],
      hand: [
        'Start with equilibrium. The 12 rafters are √26 = 5.10 m long, 61.19 m in total, and the steel of the whole shed weighs 55.7 kN. If the vertical reactions do not add up to that, a load is missing.',
        'The rafters fail by bending: the check that governs is F2, lateral-torsional buckling, for 1.2D + 1.6L. The sheet takes the whole 5.10 m as unbraced, because the model says nothing about sheeting that holds the top flange.',
        'Bracing members and some purlins stay marked with a question mark. The code asks for a datum the model does not have, such as the end connection of a tension member, and the sheet says so instead of approving them. "Data missing" lists what to fill in.',
        'These modules are being tested, as the notice in the app says. Check independently any result that will be built.',
      ],
      next: [
        'Give the rafters a brace at midspan in the "Assumptions" of a member and see how much steel you save.',
        'Change the code to EN 1993-1-1 and compare the ratios of the same members.',
        'Edit the shed from the generator, with a span of 12 m, and design it again.',
      ],
    },
    es: {
      title: 'Una nave de acero, del generador a la verificación de barras',
      description: 'Ejercicio resuelto: una nave de acero de 10 × 25 m en Stabileo PRO, generada, cargada, calculada con P-Delta, verificada con AISC 360-22 y corregida.',
      lead: 'El modo PRO lleva un proyecto de la geometría al dimensionado. Generás una nave, la cargás, verificás cada barra con AISC 360-22, ves que las vigas del techo no cumplen y dejás que el programa las dimensione.',
      statement: [
        'Una nave de 10 m de luz y 25 m de largo: 6 pórticos cada 5 m, 6 m de altura libre y la cumbrera 1 m más arriba.',
        'Columnas HEB 160, vigas de techo IPE 200, correas UPN 100 y arriostramientos L 50x50x5, todo en acero A36.',
        'En las vigas de techo, carga permanente de 1.5 kN/m y sobrecarga de 4.8 kN/m; en las columnas, viento de 2 kN/m según X; y el peso propio del acero.',
        'Verificar las barras con análisis de segundo orden y corregir lo que no cumple.',
      ],
      steps: [
        'Abrí "Modeladores", después "Generadores", y elegí "Nave". Dejá la geometría como viene.',
        'En "Columnas" elegí "De alma llena". En "Cubierta", poné "Forma de la viga reticulada" en "Pórtico de alma llena". En "Perfiles y material", elegí el grado A36 (ASTM).',
        'En "Dónde", elegí "En coordenadas", tocá "Mostrar en el modelo" y después "Insertar". El modelo tiene 30 nodos y 51 barras.',
        'Abrí "Cargas" y tocá "Agregar carga". Caso "Cargas permanentes", dirección "Gravedad", valor 1.5, "Aplicar a" "Sección" IPE 200, y "Aplicar".',
        'Repetí con "Sobrecarga de uso" y 4.8 en IPE 200, y con "Viento", dirección X, y 2 en HEB 160.',
        'Volvé al caso "Cargas permanentes", abrí "Más tipos de carga", elegí "Peso propio" y agregalo a todo el modelo.',
        'En "Especificaciones", dentro de "Análisis", poné "Cada combinación" en "P-Delta". AISC 360 pide esfuerzos de segundo orden.',
        'Tocá "Calcular". Después abrí "Planillas de acero" y elegí ANSI/AISC 360-22 como reglamento.',
        'Abrí la tabla de vigas. Las 12 vigas de techo están en rojo. Tocá "Corregir las que fallan": el programa elige el perfil más liviano de la familia que cumple, vuelve a calcular y repite hasta que cumplen todas.',
        'Llevate el resultado: "Excel de toda la planilla" guarda las verificaciones, el despiece y el pedido, y "Reporte de cálculo…", en "Exportar", el modelo, las cargas y el análisis.',
      ],
      pictures: [
        { base: 'learn-steel-shed-model', alt: 'Stabileo PRO con la nave generada, sus cargas y la tabla de casos de carga', caption: 'La nave generada con sus cargas, antes de calcular.' },
        { base: 'learn-steel-shed-sheet', alt: 'Planilla de acero de Stabileo con AISC 360-22: las vigas IPE 200 no cumplen y la propuesta es IPE 330', caption: 'La planilla de acero: cada fila es una barra, con la verificación que la gobierna y el perfil propuesto.' },
      ],
      rows: [
        ['Suma de reacciones verticales, D + L', '61.19·(1.5 + 4.8) + 55.7 = 441.2 kN'],
        ['Mayor aprovechamiento en columnas (HEB 160)', 'menor que 1: cumple'],
        ['Mayor aprovechamiento en vigas (IPE 200)', 'mayor que 1: no cumple a flexión'],
        ['Vigas después de la corrección y su aprovechamiento', 'menor que 1: cumplen'],
      ],
      hand: [
        'Empezá por el equilibrio. Las 12 vigas de techo miden √26 = 5.10 m, 61.19 m en total, y el acero de toda la nave pesa 55.7 kN. Si las reacciones verticales no suman eso, falta una carga.',
        'Las vigas fallan a flexión: gobierna la verificación F2, pandeo lateral torsional, para 1.2D + 1.6L. La planilla toma los 5.10 m completos sin arriostrar, porque el modelo no dice nada de una chapa que sujete el ala superior.',
        'Los arriostramientos y algunas correas quedan con un signo de pregunta. El reglamento pide un dato que el modelo no tiene, como la unión en el extremo de una barra traccionada, y la planilla lo avisa en lugar de aprobarlas. "Faltan datos" lista lo que hay que completar.',
        'Estos módulos están en prueba, como avisa la app. Verificá por tu cuenta cualquier resultado que se vaya a construir.',
      ],
      next: [
        'Dale a las vigas un arriostramiento en el centro, en los "Supuestos" de una barra, y mirá cuánto acero ahorrás.',
        'Cambiá el reglamento a EN 1993-1-1 y compará los aprovechamientos de las mismas barras.',
        'Editá la nave desde el generador, con 12 m de luz, y dimensionala otra vez.',
      ],
    },
    pt: {
      title: 'Um galpão de aço, do gerador à verificação das barras',
      description: 'Exercício resolvido: um galpão de aço de 10 × 25 m no Stabileo PRO, gerado, carregado, calculado com P-Delta, verificado pela AISC 360-22 e corrigido.',
      lead: 'O modo PRO leva um projeto da geometria ao dimensionamento. Você gera um galpão, carrega, verifica cada barra pela AISC 360-22, vê que as vigas da cobertura não passam e deixa o programa dimensioná-las.',
      statement: [
        'Um galpão de 10 m de vão e 25 m de comprimento: 6 pórticos a cada 5 m, 6 m de pé-direito livre e a cumeeira 1 m acima.',
        'Colunas HEB 160, vigas de cobertura IPE 200, terças UPN 100 e contraventamentos L 50x50x5, tudo em aço A36.',
        'Nas vigas de cobertura, carga permanente de 1.5 kN/m e sobrecarga de 4.8 kN/m; nas colunas, vento de 2 kN/m segundo X; e o peso próprio do aço.',
        'Verificar as barras com análise de segunda ordem e corrigir o que não passa.',
      ],
      steps: [
        'Abra "Modeladores", depois "Geradores", e escolha "Galpão". Deixe a geometria como vem.',
        'Em "Colunas" escolha "De alma cheia". Em "Cobertura", coloque "Forma da viga treliçada" em "Pórtico de alma cheia". Em "Perfis e material", escolha o grau A36 (ASTM).',
        'Em "Onde", escolha "Em coordenadas", clique em "Mostrar no modelo" e depois em "Inserir". O modelo tem 30 nós e 51 barras.',
        'Abra "Cargas" e clique em "Adicionar carga". Caso "Cargas permanentes", direção "Gravidade", valor 1.5, "Aplicar a" "Seção" IPE 200, e "Aplicar".',
        'Repita com "Sobrecarga de uso" e 4.8 em IPE 200, e com "Vento", direção X, e 2 em HEB 160.',
        'Volte ao caso "Cargas permanentes", abra "Mais tipos de carga", escolha "Peso próprio" e adicione-o a todo o modelo.',
        'Em "Especificações", dentro de "Análise", coloque "Cada combinação" em "P-Delta". A AISC 360 pede esforços de segunda ordem.',
        'Clique em "Calcular". Depois abra "Planilhas de aço" e escolha ANSI/AISC 360-22 como norma.',
        'Abra a tabela de vigas. As 12 vigas de cobertura estão em vermelho. Clique em "Corrigir as que falham": o programa escolhe o perfil mais leve da família que passa, calcula de novo e repete até que todas passem.',
        'Leve o resultado: "Excel da planilha inteira" salva as verificações, a lista de corte e o pedido, e "Relatório de cálculo…", em "Exportar", o modelo, as cargas e a análise.',
      ],
      pictures: [
        { base: 'learn-steel-shed-model', alt: 'Stabileo PRO com o galpão gerado, as cargas e a tabela de casos de carga', caption: 'O galpão gerado com as cargas, antes de calcular.' },
        { base: 'learn-steel-shed-sheet', alt: 'Planilha de aço do Stabileo pela AISC 360-22: as vigas IPE 200 não passam e a proposta é IPE 330', caption: 'A planilha de aço: cada linha é uma barra, com a verificação que a governa e o perfil proposto.' },
      ],
      rows: [
        ['Soma das reações verticais, D + L', '61.19·(1.5 + 4.8) + 55.7 = 441.2 kN'],
        ['Maior aproveitamento nas colunas (HEB 160)', 'menor que 1: passa'],
        ['Maior aproveitamento nas vigas (IPE 200)', 'maior que 1: não passa na flexão'],
        ['Vigas depois da correção e o seu aproveitamento', 'menor que 1: passam'],
      ],
      hand: [
        'Comece pelo equilíbrio. As 12 vigas de cobertura medem √26 = 5.10 m, 61.19 m no total, e o aço de todo o galpão pesa 55.7 kN. Se as reações verticais não somarem isso, falta uma carga.',
        'As vigas falham na flexão: governa a verificação F2, flambagem lateral com torção, para 1.2D + 1.6L. A planilha toma os 5.10 m completos sem contenção, porque o modelo não diz nada de uma telha que segure a mesa superior.',
        'Os contraventamentos e algumas terças ficam com um ponto de interrogação. A norma pede um dado que o modelo não tem, como a ligação na extremidade de uma barra tracionada, e a planilha avisa em vez de aprová-los. "Faltam dados" lista o que é preciso completar.',
        'Estes módulos estão em teste, como avisa o app. Verifique por conta própria qualquer resultado que vá ser construído.',
      ],
      next: [
        'Dê às vigas uma contenção no meio do vão, nas "Hipóteses" de uma barra, e veja quanto aço você economiza.',
        'Mude a norma para EN 1993-1-1 e compare os aproveitamentos das mesmas barras.',
        'Edite o galpão pelo gerador, com 12 m de vão, e dimensione de novo.',
      ],
    },
  }),
};
