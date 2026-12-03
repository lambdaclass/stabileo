/**
 * /<locale>/staad-pro-alternative: the STAAD.Pro sample models, rebuilt one to one as the
 * validation models (web/src/lib/templates/validation), solved in both programs and compared value
 * by value. Each one opens in PRO from its link (`/app/pro?example=validation-0N`).
 *
 * Every number on the page comes from that comparison, rerun on 2026-12-03 against main: the
 * STAAD result binaries (.dsp, .rea, .bmd) against the project workbook at 13 stations written by
 * validation-dump.test.ts, with 0.5 % on forces, 1 % on displacements and the absolute floors the
 * caption states. The comparison scripts and the sample files stay outside the repository.
 *  - 01 and 03 are refused by the engine (#798, SH-MITC4-DISTORTION), so they are not compared.
 *  - 04: STAAD stops P-Delta after a fixed two iterations; Stabileo converges it and finds second-order
 *    equilibrium in 3 of 14 combinations. Under review, so not compared and not linked.
 * The feature lists name only what PRO has on main; the pricing answer is the SAP2000 page's.
 */
import type { StandingPage } from './cirsoc';

export const staadProAlternativePage: StandingPage = {
  path: '/staad-pro-alternative',
  updated: '2026-12-03',
  i18n: {
    es: {
      title: 'Una alternativa gratis y de código abierto a STAAD.Pro, contrastada con sus propios ejemplos',
      description:
        'Siete ejemplos de STAAD.Pro modelados en Stabileo y resueltos en los dos programas: dónde coinciden, dónde no y por qué. Gratis, en el navegador.',
      eyebrow: 'Alternativa a STAAD.Pro',
      lead: 'Stabileo es un programa de cálculo estructural gratis y de código abierto (AGPL-3.0) que corre en el navegador, sin instalación, licencia ni cuenta. Tomamos los ejemplos que trae STAAD.Pro, los modelamos en Stabileo nodo por nodo, los resolvimos en los dos programas y comparamos cada resultado. En los cuatro modelos de barras, el 99,6 % de los 229.866 valores comparados coincide dentro del 0,5 %, y abajo está cada excepción con su causa. Podés abrirlos desde esta página y comparar vos mismo.',
      blocks: [
        { k: 'h', t: 'Siete ejemplos de STAAD.Pro, resueltos en los dos programas' },
        { k: 'p', t: 'Cada ejemplo se armó a partir de su archivo de entrada de STAAD (.std) con un script: la misma geometría y numeración, los apoyos, las liberaciones, las excentricidades y la orientación de cada barra, los materiales, las secciones por sus propiedades declaradas, los casos, las cargas y las combinaciones. Las cargas que STAAD genera por su cuenta, como las fuerzas sísmicas o las cargas de área ya repartidas sobre las vigas, entran como las cargas que STAAD aplicó. Después se resolvió cada modelo en los dos programas y otro script comparó todos los valores: las reacciones, el desplazamiento y el giro de cada nudo y los seis esfuerzos en 13 puntos de cada barra, en cada caso y cada combinación.' },
        {
          k: 'table',
          caption: 'Stabileo contra STAAD.Pro en sus ejemplos, medido el 3 de diciembre de 2026. Tolerancia: 0,5 % en fuerzas y 1 % en desplazamientos, con mínimos de 0,01 kN, 0,05 kN·m, 0,01 mm y 10⁻⁷ rad.',
          head: ['Ejemplo de STAAD.Pro', 'En Stabileo', 'Valores comparados', 'Dentro de la tolerancia', 'El resto'],
          rows: [
            ['Analysis of a Frame Under Seismic Loads', 'Validación 06: pórtico plano de acero, 5 pisos', '2.076', '2.076', 'Ninguno'],
            ['Steel Framed Warehouse Example', 'Validación 02: nave liviana con cerchas', '28.962', '28.962', 'Ninguno'],
            ['Area Loads Example', 'Validación 07: edificio de hormigón de 4 pisos con cargas de losa', '18.648', '18.345', '284 con causa conocida, casi todos cortes dentro del tramo donde cada programa reparte distinto la carga de losa y los momentos coinciden en los 13 puntos; 19 giros de nudo que difieren en menos de 0,7 microrradianes'],
            ['Cabled stayed Tower Example', 'Validación 05: torre reticulada arriostrada', '180.180', '179.604', '576 cortes en los tensores que trabajan sólo a tracción: STAAD informa el corte de su peso propio y Stabileo lleva ese peso a los nudos'],
            ['Cloud Sample 4', 'Validación 04: nave de acero con puentes grúa, 2.482 barras', '—', '—', 'Sin comparar todavía: ver más abajo'],
            ['Concrete Building Example y Storehouse with Walls Example', 'Validación 01 y 03: losas y muros como láminas', '—', '—', 'Sin comparar: por ahora Stabileo retiene los resultados de estas mallas (problema conocido #798)'],
          ],
        },
        { k: 'h', t: 'Abrilos en Stabileo PRO' },
        { k: 'p', t: 'Son los ejemplos base que vienen con STAAD.Pro, modelados uno a uno. Cada link abre el modelo en Stabileo PRO, en otra pestaña, y lo resuelve. Si abrís el mismo archivo en STAAD.Pro podés comparar cualquier nudo o barra lado a lado: la numeración es la misma, con Z hacia arriba en lugar de Y y unidades del SI.' },
        { k: 'app', mode: 'pro', query: 'example=validation-06', label: 'Abrir la validación 06 en Stabileo PRO', t: 'Analysis of a Frame Under Seismic Loads, un pórtico de dos vanos y cinco pisos con las fuerzas sísmicas que generó STAAD:' },
        { k: 'app', mode: 'pro', query: 'example=validation-02', label: 'Abrir la validación 02 en Stabileo PRO', t: 'Steel Framed Warehouse Example, tres pórticos con cerchas de cubierta, correas y arriostramientos:' },
        { k: 'app', mode: 'pro', query: 'example=validation-07', label: 'Abrir la validación 07 en Stabileo PRO', t: 'Area Loads Example, un edificio de hormigón con plantas irregulares, diafragmas rígidos y cargas de losa:' },
        { k: 'app', mode: 'pro', query: 'example=validation-05', label: 'Abrir la validación 05 en Stabileo PRO', t: 'Cabled stayed Tower Example, una torre de 57,6 m con dieciocho tensores que trabajan sólo a tracción:' },
        { k: 'h', t: 'Dónde todavía hay diferencias' },
        {
          k: 'ul',
          items: [
            'Losas y muros mallados como láminas: los dos ejemplos que los usan no están en la tabla. Stabileo retiene los resultados de las mallas de cuadriláteros distorsionados, que pueden resultar demasiado rígidas a flexión en su plano (problema conocido #798), y estas mallas lo activan.',
            'Segundo orden: en el ejemplo más grande, la nave con puentes grúa, STAAD hace exactamente dos iteraciones de P-Delta, converjan o no, y Stabileo itera hasta converger. En la mayoría de sus combinaciones Stabileo no encuentra equilibrio de segundo orden, y lo informa en lugar de dar esfuerzos. Todavía estamos revisando ese modelo, así que no lo comparamos acá.',
            'Diseño normativo: los ejemplos también corren el diseño de acero y hormigón de STAAD. Esa parte no se reproduce; la comparación cubre el análisis.',
            'Archivos de STAAD: Stabileo todavía no abre archivos .std. Estos ejemplos se tradujeron con un script fuera de la aplicación.',
          ],
        },
        { k: 'h', t: 'Herramientas de modelado y salida de resultados' },
        { k: 'p', t: 'Los ejemplos usan las herramientas que un usuario de STAAD usa todos los días, y las que aparecen en ellos están en Stabileo PRO. La excepción es la generación de fuerzas sísmicas según la norma china GB 50011 del primer ejemplo, que acá entra como cargas aplicadas.' },
        {
          k: 'ul',
          items: [
            'Geometría: repetir a lo largo de un vector o alrededor de un eje, con barras de unión entre copias; espejar; rotar; partir barras donde se cruzan; unir barras colineales; renumerar por posición; rellenar huecos con placas.',
            'Barras: liberaciones y extremos semirrígidos, excentricidades en ejes globales o locales, ángulo de giro de la sección, secciones por sus propiedades declaradas y barras que trabajan sólo a tracción, sólo a compresión o quedan inactivas.',
            'Modelo: grupos con nombre, diafragmas rígidos por piso, apoyos elásticos, cargas de área repartidas a las vigas por área tributaria y peso propio por caso, con su factor y su dirección.',
            'Análisis: combinaciones de carga, P-Delta por combinación, pandeo, modal y espectro de respuesta.',
            'Resultados: un libro de Excel del proyecto con reacciones, desplazamientos, esfuerzos en los extremos y a lo largo de cada barra, flechas, envolventes, máximos y estática, en cada caso y cada combinación (son las tablas que leyó esta comparación), y una memoria de cálculo.',
          ],
        },
        { k: 'h', t: 'Cuándo todavía no' },
        {
          k: 'ul',
          items: [
            'Si necesitás la cantidad de reglamentos y la trayectoria de décadas de un programa comercial establecido: el diseño normativo de Stabileo sigue en desarrollo.',
            'Si tu empresa exige un programa revisado de forma independiente por un ingeniero matriculado: esa revisión todavía no se hizo.',
          ],
        },
        { k: 'note', t: 'STAAD.Pro es una marca de Bentley Systems. Stabileo no está afiliado a Bentley ni cuenta con su respaldo. Los ejemplos se nombran para que se puedan encontrar; los modelos de esta página los armamos nosotros.' },
        { k: 'link', slug: 'how-stabileo-checks-its-results', t: 'Cómo verificamos los resultados, y dónde terminan las verificaciones:' },
      ],
      faqTitle: 'Preguntas frecuentes',
      faq: [
        { q: '¿Stabileo abre archivos de STAAD.Pro?', a: 'Todavía no. Los ejemplos de esta página se tradujeron desde sus archivos de entrada de STAAD con un script fuera de la aplicación. Stabileo abre planos DXF e IFC, sus propios archivos y una plantilla de Excel.' },
        { q: '¿Stabileo y STAAD.Pro dan los mismos resultados?', a: 'En los ejemplos de barras que comparamos, el 99,6 % de 229.866 valores coincide dentro del 0,5 % en fuerzas y del 1 % en desplazamientos, y casi todo el resto difiere en cómo se informa una carga sobre una barra. Las mallas de láminas y el segundo orden todavía difieren; la página explica por qué.' },
        { q: '¿Stabileo es realmente gratis?', a: "El programa principal, para análisis estructural en el navegador, es de código abierto y gratuito para todos. Algunos módulos especializados son pagos; las universidades los reciben gratis. Stabileo IA y el cómputo intensivo en la nube son pagos para todos, incluidas las universidades, a un precio que cubre su costo." },
        { q: '¿Funciona en Mac o Linux?', a: 'Sí. Corre en cualquier navegador moderno, en cualquier sistema operativo.' },
      ],
    },
    en: {
      title: 'A free, open-source alternative to STAAD.Pro, checked on its own samples',
      description:
        'Seven STAAD.Pro sample models rebuilt in Stabileo and solved in both programs: where they agree, where they do not and why. Free, in your browser.',
      eyebrow: 'STAAD.Pro alternative',
      lead: 'Stabileo is free, open-source (AGPL-3.0) structural analysis software that runs in your browser, with no install, licence key or account. We took the sample models that come with STAAD.Pro, rebuilt each one in Stabileo node for node, solved them in both programs and compared every result. In the four frame models, 99.6 % of the 229,866 values compared agree within 0.5 %, and every exception is listed below with its cause. You can open them from this page and compare for yourself.',
      blocks: [
        { k: 'h', t: 'Seven STAAD.Pro samples, solved in both programs' },
        { k: 'p', t: 'Each sample was rebuilt from its STAAD input file (.std) by a script: the same geometry and numbering, supports, releases, member offsets and orientations, materials, sections by their stated properties, load cases, loads and combinations. Loads that STAAD generates itself, such as seismic forces or area loads already spread onto the beams, enter as the loads STAAD applied. Both programs then solved each model and a second script compared every value: the reactions, the displacement and rotation of every node and the six member forces at 13 points along every member, for every load case and combination.' },
        {
          k: 'table',
          caption: 'Stabileo against STAAD.Pro on its samples, measured on 3 December 2026. Tolerance: 0.5 % on forces and 1 % on displacements, with floors of 0.01 kN, 0.05 kN·m, 0.01 mm and 10⁻⁷ rad.',
          head: ['STAAD.Pro sample', 'In Stabileo', 'Values compared', 'Within tolerance', 'The rest'],
          rows: [
            ['Analysis of a Frame Under Seismic Loads', 'Validation 06: plane steel frame, 5 storeys', '2,076', '2,076', 'None'],
            ['Steel Framed Warehouse Example', 'Validation 02: light warehouse with roof trusses', '28,962', '28,962', 'None'],
            ['Area Loads Example', 'Validation 07: four-storey concrete frame with floor loads', '18,648', '18,345', '284 with a known cause, nearly all shears inside spans where each program spreads the floor load differently and the moments agree at all 13 points; 19 joint rotations that differ by less than 0.7 microradians'],
            ['Cabled stayed Tower Example', 'Validation 05: guyed lattice tower', '180,180', '179,604', '576 shears in the tension-only guys: STAAD reports the shear of their self-weight, and Stabileo carries that weight to the joints'],
            ['Cloud Sample 4', 'Validation 04: steel hangar with crane runways, 2,482 members', '—', '—', 'Not compared yet: see below'],
            ['Concrete Building Example and Storehouse with Walls Example', 'Validation 01 and 03: slabs and walls as shells', '—', '—', 'Not compared: Stabileo withholds the results of these meshes for now (known issue #798)'],
          ],
        },
        { k: 'h', t: 'Open them in Stabileo PRO' },
        { k: 'p', t: 'These are the base samples that come with STAAD.Pro, modelled one to one. Each link opens the model in Stabileo PRO, in a new tab, and solves it. Open the same file in STAAD.Pro and you can compare any node or member side by side: the numbering is the same, with Z up instead of Y up and SI units.' },
        { k: 'app', mode: 'pro', query: 'example=validation-06', label: 'Open validation 06 in Stabileo PRO', t: 'Analysis of a Frame Under Seismic Loads, a two-bay, five-storey frame under the seismic forces STAAD generated:' },
        { k: 'app', mode: 'pro', query: 'example=validation-02', label: 'Open validation 02 in Stabileo PRO', t: 'Steel Framed Warehouse Example, three portal frames with roof trusses, purlins and bracing:' },
        { k: 'app', mode: 'pro', query: 'example=validation-07', label: 'Open validation 07 in Stabileo PRO', t: 'Area Loads Example, a concrete building with irregular floors, rigid diaphragms and floor loads:' },
        { k: 'app', mode: 'pro', query: 'example=validation-05', label: 'Open validation 05 in Stabileo PRO', t: 'Cabled stayed Tower Example, a 57.6 m tower held by eighteen tension-only guys:' },
        { k: 'h', t: 'Where the results still differ' },
        {
          k: 'ul',
          items: [
            'Slabs and walls meshed as shells: the two samples that use them are not in the table. Stabileo withholds results on distorted quadrilateral meshes, which can be too stiff in membrane bending (known issue #798), and these meshes trigger it.',
            'Second order: in the largest sample, the hangar with crane runways, STAAD runs exactly two P-Delta iterations, converged or not, and Stabileo iterates until it converges. In most of its combinations Stabileo finds no second-order equilibrium, and says so instead of giving forces. We are still reviewing that model, so it is not compared here.',
            'Code design: the samples also run STAAD’s steel and concrete design. That part is not reproduced; the comparison covers the analysis.',
            'STAAD files: Stabileo cannot open .std files yet. These samples were translated by a script outside the app.',
          ],
        },
        { k: 'h', t: 'Modelling tools and result exports' },
        { k: 'p', t: 'The samples use the tools a STAAD user reaches for every day, and those they use are in Stabileo PRO. The exception is the first sample’s seismic forces, generated to China’s GB 50011, which enter here as applied loads.' },
        {
          k: 'ul',
          items: [
            'Geometry: repeat along a vector or around an axis, with link members between copies; mirror; rotate; split members where they cross; merge collinear members; renumber by position; fill holes with plates.',
            'Members: releases and semi-rigid ends, end offsets in global or local axes, section roll angle, sections by their stated properties, and members that work in tension only, in compression only or are left inactive.',
            'Model: named groups, rigid floor diaphragms, spring supports, area loads spread to the beams by tributary area, and self-weight per case with its own factor and direction.',
            'Analysis: load combinations, P-Delta per combination, buckling, modal and response spectrum.',
            'Results: an Excel project workbook with reactions, displacements, member end forces and forces along each member, deflections, envelopes, maxima and statics for every case and combination (the tables this comparison read), and a calculation report.',
          ],
        },
        { k: 'h', t: 'When it is not yet' },
        {
          k: 'ul',
          items: [
            'If you need the range of design codes and the decades of track record of an established commercial program: code design in Stabileo is still in development.',
            'If your firm requires software independently reviewed by a licensed engineer: that review has not happened yet.',
          ],
        },
        { k: 'note', t: 'STAAD.Pro is a trademark of Bentley Systems. Stabileo is not affiliated with or endorsed by Bentley. The samples are named so you can find them; the models on this page are our own.' },
        { k: 'link', slug: 'how-stabileo-checks-its-results', t: 'How we check the results, and where the checks stop:' },
      ],
      faqTitle: 'Frequently asked questions',
      faq: [
        { q: 'Can Stabileo open STAAD.Pro files?', a: 'Not yet. The samples on this page were translated from their STAAD input files by a script outside the app. Stabileo opens DXF and IFC drawings, its own files and an Excel template.' },
        { q: 'Do Stabileo and STAAD.Pro give the same results?', a: 'On the frame samples we compared, 99.6 % of 229,866 values agree within 0.5 % on forces and 1 % on displacements, and nearly all of the rest differ in how a load on a member is reported. Shell meshes and second-order analysis still differ; the page explains why.' },
        { q: 'Is Stabileo really free?', a: "The core program, for structural analysis in the browser, is open source and free for everyone. Some specialised modules are paid; universities get those modules free. Stabileo AI and heavy cloud compute are paid by everyone, universities included, priced to cover what they cost." },
        { q: 'Does it run on Mac or Linux?', a: 'Yes. It runs in any modern browser, on any operating system.' },
      ],
    },
    pt: {
      title: 'Uma alternativa grátis e de código aberto ao STAAD.Pro, confrontada com os seus próprios exemplos',
      description:
        'Sete exemplos do STAAD.Pro modelados no Stabileo e resolvidos nos dois programas: onde coincidem, onde não e por quê. Grátis, no navegador.',
      eyebrow: 'Alternativa ao STAAD.Pro',
      lead: 'O Stabileo é um software de cálculo estrutural grátis e de código aberto (AGPL-3.0) que roda no navegador, sem instalação, licença nem conta. Pegamos os exemplos que acompanham o STAAD.Pro, modelamos cada um no Stabileo nó por nó, resolvemos nos dois programas e comparamos cada resultado. Nos quatro modelos de barras, 99,6 % dos 229.866 valores comparados coincidem dentro de 0,5 %, e cada exceção está listada abaixo com a sua causa. Você pode abri-los a partir desta página e comparar por conta própria.',
      blocks: [
        { k: 'h', t: 'Sete exemplos do STAAD.Pro, resolvidos nos dois programas' },
        { k: 'p', t: 'Cada exemplo foi montado a partir do seu arquivo de entrada do STAAD (.std) por um script: a mesma geometria e numeração, os apoios, as liberações, as excentricidades e a orientação de cada barra, os materiais, as seções pelas suas propriedades declaradas, os casos, as cargas e as combinações. As cargas que o STAAD gera por conta própria, como as forças sísmicas ou as cargas de área já distribuídas nas vigas, entram como as cargas que o STAAD aplicou. Depois cada modelo foi resolvido nos dois programas e outro script comparou todos os valores: as reações, o deslocamento e a rotação de cada nó e os seis esforços em 13 pontos de cada barra, em cada caso e cada combinação.' },
        {
          k: 'table',
          caption: 'Stabileo contra STAAD.Pro nos seus exemplos, medido em 3 de dezembro de 2026. Tolerância: 0,5 % em forças e 1 % em deslocamentos, com mínimos de 0,01 kN, 0,05 kN·m, 0,01 mm e 10⁻⁷ rad.',
          head: ['Exemplo do STAAD.Pro', 'No Stabileo', 'Valores comparados', 'Dentro da tolerância', 'O resto'],
          rows: [
            ['Analysis of a Frame Under Seismic Loads', 'Validação 06: pórtico plano de aço, 5 pavimentos', '2.076', '2.076', 'Nenhum'],
            ['Steel Framed Warehouse Example', 'Validação 02: galpão leve com treliças', '28.962', '28.962', 'Nenhum'],
            ['Area Loads Example', 'Validação 07: edifício de concreto de 4 pavimentos com cargas de laje', '18.648', '18.345', '284 com causa conhecida, quase todos cortantes dentro do vão onde cada programa distribui de outro modo a carga de laje e os momentos coincidem nos 13 pontos; 19 rotações de nó que diferem em menos de 0,7 microrradianos'],
            ['Cabled stayed Tower Example', 'Validação 05: torre treliçada estaiada', '180.180', '179.604', '576 cortantes nos estais que trabalham só à tração: o STAAD informa o cortante do seu peso próprio e o Stabileo leva esse peso aos nós'],
            ['Cloud Sample 4', 'Validação 04: galpão de aço com pontes rolantes, 2.482 barras', '—', '—', 'Sem comparar ainda: ver abaixo'],
            ['Concrete Building Example e Storehouse with Walls Example', 'Validação 01 e 03: lajes e paredes como cascas', '—', '—', 'Sem comparar: por enquanto o Stabileo retém os resultados destas malhas (problema conhecido #798)'],
          ],
        },
        { k: 'h', t: 'Abra-os no Stabileo PRO' },
        { k: 'p', t: 'São os exemplos base que acompanham o STAAD.Pro, modelados um a um. Cada link abre o modelo no Stabileo PRO, em outra aba, e o resolve. Abrindo o mesmo arquivo no STAAD.Pro você pode comparar qualquer nó ou barra lado a lado: a numeração é a mesma, com Z para cima em vez de Y e unidades do SI.' },
        { k: 'app', mode: 'pro', query: 'example=validation-06', label: 'Abrir a validação 06 no Stabileo PRO', t: 'Analysis of a Frame Under Seismic Loads, um pórtico de dois vãos e cinco pavimentos com as forças sísmicas que o STAAD gerou:' },
        { k: 'app', mode: 'pro', query: 'example=validation-02', label: 'Abrir a validação 02 no Stabileo PRO', t: 'Steel Framed Warehouse Example, três pórticos com treliças de cobertura, terças e contraventamentos:' },
        { k: 'app', mode: 'pro', query: 'example=validation-07', label: 'Abrir a validação 07 no Stabileo PRO', t: 'Area Loads Example, um edifício de concreto com pavimentos irregulares, diafragmas rígidos e cargas de laje:' },
        { k: 'app', mode: 'pro', query: 'example=validation-05', label: 'Abrir a validação 05 no Stabileo PRO', t: 'Cabled stayed Tower Example, uma torre de 57,6 m com dezoito estais que trabalham só à tração:' },
        { k: 'h', t: 'Onde os resultados ainda diferem' },
        {
          k: 'ul',
          items: [
            'Lajes e paredes discretizadas como cascas: os dois exemplos que as usam não estão na tabela. O Stabileo retém os resultados de malhas de quadriláteros distorcidos, que podem ficar rígidas demais à flexão no próprio plano (problema conhecido #798), e estas malhas o ativam.',
            'Segunda ordem: no maior exemplo, o galpão com pontes rolantes, o STAAD faz exatamente duas iterações de P-Delta, convirjam ou não, e o Stabileo itera até convergir. Na maioria das suas combinações o Stabileo não encontra equilíbrio de segunda ordem, e informa isso em vez de dar esforços. Ainda estamos revisando esse modelo, então ele não é comparado aqui.',
            'Dimensionamento normativo: os exemplos também rodam o dimensionamento de aço e concreto do STAAD. Essa parte não é reproduzida; a comparação cobre a análise.',
            'Arquivos do STAAD: o Stabileo ainda não abre arquivos .std. Estes exemplos foram traduzidos por um script fora do aplicativo.',
          ],
        },
        { k: 'h', t: 'Ferramentas de modelagem e saída de resultados' },
        { k: 'p', t: 'Os exemplos usam as ferramentas que um usuário do STAAD usa todos os dias, e as que aparecem neles estão no Stabileo PRO. A exceção é a geração de forças sísmicas segundo a norma chinesa GB 50011 do primeiro exemplo, que aqui entram como cargas aplicadas.' },
        {
          k: 'ul',
          items: [
            'Geometria: repetir ao longo de um vetor ou ao redor de um eixo, com barras de ligação entre as cópias; espelhar; girar; dividir barras onde se cruzam; unir barras colineares; renumerar por posição; preencher vazios com placas.',
            'Barras: liberações e extremidades semirrígidas, excentricidades em eixos globais ou locais, ângulo de giro da seção, seções pelas suas propriedades declaradas e barras que trabalham só à tração, só à compressão ou ficam inativas.',
            'Modelo: grupos com nome, diafragmas rígidos por pavimento, apoios elásticos, cargas de área distribuídas às vigas por área de influência e peso próprio por caso, com o seu fator e a sua direção.',
            'Análise: combinações de carga, P-Delta por combinação, flambagem, modal e espectro de resposta.',
            'Resultados: uma planilha Excel do projeto com reações, deslocamentos, esforços nas extremidades e ao longo de cada barra, flechas, envoltórias, máximos e estática, em cada caso e cada combinação (são as tabelas que esta comparação leu), e um memorial de cálculo.',
          ],
        },
        { k: 'h', t: 'Quando ainda não' },
        {
          k: 'ul',
          items: [
            'Se você precisa da quantidade de normas e da trajetória de décadas de um programa comercial estabelecido: o dimensionamento normativo do Stabileo segue em desenvolvimento.',
            'Se a sua empresa exige um programa revisado de forma independente por um engenheiro habilitado: essa revisão ainda não foi feita.',
          ],
        },
        { k: 'note', t: 'STAAD.Pro é uma marca da Bentley Systems. O Stabileo não é afiliado à Bentley nem conta com o seu respaldo. Os exemplos são nomeados para que possam ser encontrados; os modelos desta página foram montados por nós.' },
        { k: 'link', slug: 'how-stabileo-checks-its-results', t: 'Como verificamos os resultados, e onde terminam as verificações:' },
      ],
      faqTitle: 'Perguntas frequentes',
      faq: [
        { q: 'O Stabileo abre arquivos do STAAD.Pro?', a: 'Ainda não. Os exemplos desta página foram traduzidos a partir dos seus arquivos de entrada do STAAD por um script fora do aplicativo. O Stabileo abre desenhos DXF e IFC, os seus próprios arquivos e um modelo de Excel.' },
        { q: 'O Stabileo e o STAAD.Pro dão os mesmos resultados?', a: 'Nos exemplos de barras que comparamos, 99,6 % de 229.866 valores coincidem dentro de 0,5 % em forças e de 1 % em deslocamentos, e quase todo o resto difere na forma de informar uma carga sobre uma barra. As malhas de cascas e a análise de segunda ordem ainda diferem; a página explica por quê.' },
        { q: 'O Stabileo é mesmo grátis?', a: "O programa principal, para análise estrutural no navegador, é de código aberto e gratuito para todos. Alguns módulos especializados são pagos; as universidades recebem esses módulos gratuitamente. O Stabileo IA e a computação intensiva na nuvem são pagos por todos, inclusive pelas universidades, a um preço que cobre seu custo." },
        { q: 'Funciona no Mac ou no Linux?', a: 'Sim. Roda em qualquer navegador moderno, em qualquer sistema operacional.' },
      ],
    },
  },
};
