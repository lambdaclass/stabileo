/**
 * /<locale>/staad-pro-alternative: four STAAD.Pro sample models (06, 02, 07, 05), rebuilt one to one as the
 * validation models (web/src/lib/templates/validation), solved in both programs and compared value by
 * value. Each one opens in PRO from its link (`/app/pro?example=validation-0N`).
 *
 * Every number comes from that comparison, rerun on 2026-12-03 against main (tolerance 0.5 % on forces,
 * 1 % on displacements, with the floors the caption states); the scripts, the sample files and the
 * row-by-row tracking stay outside the repository. The differences the page explains were checked:
 *  - 07 shear inside spans: Stabileo equals the integral of the member load at all 277 stations, to
 *    round-off; STAAD is 0.5–1.8 % of the member peak away.
 *  - 07 joint rotations: they moved with the Timoshenko fixed-end-force fix (28a08b3ebd); on a propped
 *    beam with member 72's load, Stabileo matches the force-method solution to six figures.
 *  - 05 guys (MEMBER TENSION): STAAD reports V0(1 - 2x/L) with zero moment under wind on the guy.
 * The shell samples (01, 03; #798) and the crane hangar (04) are left off the page.
 */
import type { StandingPage } from './cirsoc';

export const staadProAlternativePage: StandingPage = {
  "path": "/staad-pro-alternative",
  "updated": "2026-12-03",
  "i18n": {
    "es": {
      "title": "Una alternativa gratis y de código abierto a STAAD.Pro, contrastada con sus propios ejemplos",
      "description": "Cuatro ejemplos de STAAD.Pro modelados en Stabileo y resueltos en los dos programas, valor por valor: qué coincide y de dónde sale cada diferencia. Gratis.",
      "eyebrow": "Alternativa a STAAD.Pro",
      "lead": "Stabileo es un programa de cálculo estructural gratis y de código abierto (AGPL-3.0) que corre en el navegador, sin instalación, licencia ni cuenta. Tomamos cuatro de los ejemplos que trae STAAD.Pro, los modelamos en Stabileo nodo por nodo, los resolvimos en los dos programas y comparamos 229.866 valores. Las reacciones, las traslaciones de los nudos, los axiles, los momentos y los torsores coinciden en todos los puntos. Las pocas diferencias que quedan están en cortes y giros, y abajo mostramos de dónde sale cada una: en el corte dentro del tramo, el de Stabileo es el exacto. Podés abrirlos desde esta página y comparar vos mismo.",
      "blocks": [
        {
          "k": "h",
          "t": "Cuatro ejemplos de STAAD.Pro, resueltos en los dos programas"
        },
        {
          "k": "p",
          "t": "Cada ejemplo se armó a partir de su archivo de entrada de STAAD (.std) con un script: la misma geometría y numeración, los apoyos, las liberaciones, las excentricidades y la orientación de cada barra, los materiales, las secciones por sus propiedades declaradas, los casos, las cargas y las combinaciones. Las cargas que STAAD genera por su cuenta, como las fuerzas sísmicas o las cargas de área ya repartidas sobre las vigas, entran como las cargas que STAAD aplicó. Después se resolvió cada modelo en los dos programas y otro script comparó todos los valores: las reacciones, el desplazamiento y el giro de cada nudo y los seis esfuerzos en 13 puntos de cada barra, en cada caso y cada combinación."
        },
        {
          "k": "table",
          "caption": "Stabileo contra STAAD.Pro en sus ejemplos, medido el 3 de diciembre de 2026. Tolerancia: 0,5 % en fuerzas y 1 % en desplazamientos, con mínimos de 0,01 kN, 0,05 kN·m, 0,01 mm y 10⁻⁷ rad.",
          "head": [
            "Ejemplo de STAAD.Pro",
            "En Stabileo",
            "Valores comparados",
            "Dentro de la tolerancia",
            "El resto"
          ],
          "rows": [
            [
              "Analysis of a Frame Under Seismic Loads",
              "Validación 06: pórtico plano de acero, 5 pisos",
              "2.076",
              "2.076",
              "Ninguno"
            ],
            [
              "Steel Framed Warehouse Example",
              "Validación 02: nave liviana con cerchas",
              "28.962",
              "28.962",
              "Ninguno"
            ],
            [
              "Area Loads Example",
              "Validación 07: edificio de hormigón de 4 pisos con cargas de losa",
              "18.648",
              "18.345",
              "277 cortes dentro del tramo, donde el de Stabileo coincide con el exacto y el de STAAD se aparta hasta 1,8 %; 26 giros de nudo que difieren en menos de 0,7 microrradianes"
            ],
            [
              "Cabled stayed Tower Example",
              "Validación 05: torre reticulada arriostrada",
              "180.180",
              "179.604",
              "576 cortes en los tensores que sólo trabajan a tracción, donde STAAD informa un corte sin el momento que lo acompaña"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Las diferencias, una por una"
        },
        {
          "k": "ul",
          "items": [
            "Corte dentro del tramo (Area Loads Example): integrando a mano la carga de cada viga, el corte de Stabileo coincide con el exacto en los 277 puntos y el de STAAD se aparta entre 0,5 % y 1,8 %. En la viga 72, por ejemplo, a 5,96 m del nudo inicial el corte exacto es −16,33 kN, Stabileo da −16,33 kN y STAAD −16,68 kN. Los momentos de los dos programas coinciden en todos los puntos.",
            "Giros de nudo (Area Loads Example): difieren en menos de 0,7 microrradianes. Las vigas de este ejemplo se calculan con deformación por corte, y Stabileo la incluye también en las fuerzas de empotramiento de las cargas del tramo. En una viga de prueba con la misma carga, Stabileo coincide con la solución exacta en seis cifras.",
            "Corte en los tensores (Cabled stayed Tower Example): los tensores trabajan sólo a tracción. Con el viento sobre el tensor, STAAD informa un corte que varía a lo largo de la barra pero un momento nulo, cuando un corte así viene siempre con momento. Stabileo los trata como barras de reticulado, con axil solo, y ese axil coincide con el de STAAD en todos los puntos."
          ]
        },
        {
          "k": "h",
          "t": "Abrilos en Stabileo PRO"
        },
        {
          "k": "p",
          "t": "Son los ejemplos base que vienen con STAAD.Pro, modelados uno a uno. Cada link abre el modelo en Stabileo PRO, en otra pestaña, y lo resuelve. Si abrís el mismo archivo en STAAD.Pro podés comparar cualquier nudo o barra lado a lado: la numeración es la misma, con Z hacia arriba en lugar de Y y unidades del SI."
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-06",
          "label": "Abrir la validación 06 en Stabileo PRO",
          "t": "Analysis of a Frame Under Seismic Loads, un pórtico de dos vanos y cinco pisos con las fuerzas sísmicas que generó STAAD:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-02",
          "label": "Abrir la validación 02 en Stabileo PRO",
          "t": "Steel Framed Warehouse Example, tres pórticos con cerchas de cubierta, correas y arriostramientos:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-07",
          "label": "Abrir la validación 07 en Stabileo PRO",
          "t": "Area Loads Example, un edificio de hormigón con plantas irregulares, diafragmas rígidos y cargas de losa:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-05",
          "label": "Abrir la validación 05 en Stabileo PRO",
          "t": "Cabled stayed Tower Example, una torre de 57,6 m con dieciocho tensores que trabajan sólo a tracción:"
        },
        {
          "k": "h",
          "t": "Alcance de la comparación"
        },
        {
          "k": "ul",
          "items": [
            "Diseño normativo: los ejemplos también corren el diseño de acero y hormigón de STAAD. Esa parte no se reproduce; la comparación cubre el análisis.",
            "Archivos de STAAD: Stabileo todavía no abre archivos .std. Estos ejemplos se tradujeron con un script fuera de la aplicación."
          ]
        },
        {
          "k": "h",
          "t": "Herramientas de modelado y salida de resultados"
        },
        {
          "k": "p",
          "t": "Los ejemplos usan las herramientas que un usuario de STAAD usa todos los días, y las que aparecen en ellos están en Stabileo PRO. La excepción es la generación de fuerzas sísmicas según la norma china GB 50011 del primer ejemplo, que acá entra como cargas aplicadas."
        },
        {
          "k": "ul",
          "items": [
            "Geometría: repetir a lo largo de un vector o alrededor de un eje, con barras de unión entre copias; espejar; rotar; partir barras donde se cruzan; unir barras colineales; renumerar por posición; rellenar huecos con placas.",
            "Barras: liberaciones y extremos semirrígidos, excentricidades en ejes globales o locales, ángulo de giro de la sección, secciones por sus propiedades declaradas y barras que trabajan sólo a tracción, sólo a compresión o quedan inactivas.",
            "Modelo: grupos con nombre, diafragmas rígidos por piso, apoyos elásticos, cargas de área repartidas a las vigas por área tributaria y peso propio por caso, con su factor y su dirección.",
            "Análisis: combinaciones de carga, P-Delta por combinación, pandeo, modal y espectro de respuesta.",
            "Resultados: un libro de Excel del proyecto con reacciones, desplazamientos, esfuerzos en los extremos y a lo largo de cada barra, flechas, envolventes, máximos y estática, en cada caso y cada combinación (son las tablas que leyó esta comparación), y una memoria de cálculo."
          ]
        },
        {
          "k": "h",
          "t": "Cuándo todavía no"
        },
        {
          "k": "ul",
          "items": [
            "Si necesitás la cantidad de reglamentos y la trayectoria de décadas de un programa comercial establecido: el diseño normativo de Stabileo sigue en desarrollo.",
            "Si tu empresa exige un programa revisado de forma independiente por un ingeniero matriculado: esa revisión todavía no se hizo."
          ]
        },
        {
          "k": "note",
          "t": "STAAD.Pro es una marca de Bentley Systems. Stabileo no está afiliado a Bentley ni cuenta con su respaldo. Los ejemplos se nombran para que se puedan encontrar; los modelos de esta página los armamos nosotros."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Cómo verificamos los resultados, y dónde terminan las verificaciones:"
        }
      ],
      "faqTitle": "Preguntas frecuentes",
      "faq": [
        {
          "q": "¿Stabileo abre archivos de STAAD.Pro?",
          "a": "Todavía no. Los ejemplos de esta página se tradujeron desde sus archivos de entrada de STAAD con un script fuera de la aplicación. Stabileo abre planos DXF e IFC, sus propios archivos y una plantilla de Excel."
        },
        {
          "q": "¿Stabileo y STAAD.Pro dan los mismos resultados?",
          "a": "En los cuatro ejemplos que comparamos, las reacciones, las traslaciones de los nudos, los axiles, los momentos y los torsores coinciden en todos los puntos, dentro del 0,5 % en fuerzas y del 1 % en desplazamientos. Las diferencias que quedan están en algunos cortes y giros, y la página explica de dónde sale cada una."
        },
        {
          "q": "¿Stabileo es realmente gratis?",
          "a": "El programa principal, para análisis estructural en el navegador, es de código abierto y gratuito para todos. Los módulos de diseño normativo son gratuitos para las universidades y para quienes nos ayuden a testearlos. Stabileo IA es paga para todos, incluidas las universidades, con la suscripción Stabileo+. Si usás tu propia clave de un proveedor de IA, te cobra ese proveedor y no necesitás Stabileo+."
        },
        {
          "q": "¿Funciona en Mac o Linux?",
          "a": "Sí. Corre en cualquier navegador moderno, en cualquier sistema operativo."
        }
      ]
    },
    "en": {
      "title": "A free, open-source alternative to STAAD.Pro, checked on its own samples",
      "description": "Four STAAD.Pro samples rebuilt in Stabileo and solved in both programs, value by value: what agrees, and where each difference comes from. Free.",
      "eyebrow": "STAAD.Pro alternative",
      "lead": "Stabileo is free, open-source (AGPL-3.0) structural analysis software that runs in your browser, with no install, licence key or account. We took four of the samples that come with STAAD.Pro, rebuilt them in Stabileo node for node, solved them in both programs and compared 229,866 values. Reactions, joint translations, axial forces, moments and torques agree at every point. The few differences left are in shears and rotations, and below we show where each one comes from: for the shear inside spans, Stabileo’s is the exact one. You can open them from this page and compare for yourself.",
      "blocks": [
        {
          "k": "h",
          "t": "Four STAAD.Pro samples, solved in both programs"
        },
        {
          "k": "p",
          "t": "Each sample was rebuilt from its STAAD input file (.std) by a script: the same geometry and numbering, supports, releases, member offsets and orientations, materials, sections by their stated properties, load cases, loads and combinations. Loads that STAAD generates itself, such as seismic forces or area loads already spread onto the beams, enter as the loads STAAD applied. Both programs then solved each model and a second script compared every value: the reactions, the displacement and rotation of every node and the six member forces at 13 points along every member, for every load case and combination."
        },
        {
          "k": "table",
          "caption": "Stabileo against STAAD.Pro on its samples, measured on 3 December 2026. Tolerance: 0.5 % on forces and 1 % on displacements, with floors of 0.01 kN, 0.05 kN·m, 0.01 mm and 10⁻⁷ rad.",
          "head": [
            "STAAD.Pro sample",
            "In Stabileo",
            "Values compared",
            "Within tolerance",
            "The rest"
          ],
          "rows": [
            [
              "Analysis of a Frame Under Seismic Loads",
              "Validation 06: plane steel frame, 5 storeys",
              "2,076",
              "2,076",
              "None"
            ],
            [
              "Steel Framed Warehouse Example",
              "Validation 02: light warehouse with roof trusses",
              "28,962",
              "28,962",
              "None"
            ],
            [
              "Area Loads Example",
              "Validation 07: four-storey concrete frame with floor loads",
              "18,648",
              "18,345",
              "277 shears inside spans, where Stabileo’s matches the exact value and STAAD’s is off by up to 1.8 %; 26 joint rotations that differ by less than 0.7 microradians"
            ],
            [
              "Cabled stayed Tower Example",
              "Validation 05: guyed lattice tower",
              "180,180",
              "179,604",
              "576 shears in the tension-only guys, where STAAD reports a shear without the moment that goes with it"
            ]
          ]
        },
        {
          "k": "h",
          "t": "The differences, one by one"
        },
        {
          "k": "ul",
          "items": [
            "Shear inside spans (Area Loads Example): integrating each beam’s load by hand, Stabileo’s shear matches the exact value at all 277 points and STAAD’s is off by 0.5 % to 1.8 %. On beam 72, for instance, 5.96 m from its start node the exact shear is −16.33 kN, Stabileo gives −16.33 kN and STAAD −16.68 kN. Both programs’ moments agree at every point.",
            "Joint rotations (Area Loads Example): they differ by less than 0.7 microradians. The beams in this sample are analysed with shear deformation, and Stabileo includes it in the fixed-end forces of span loads too. On a test beam with the same load, Stabileo matches the exact solution to six figures.",
            "Shear in the guys (Cabled stayed Tower Example): the guys work in tension only. With wind on a guy, STAAD reports a shear that varies along the member but a zero moment, while a shear like that always comes with a moment. Stabileo treats them as truss members, with axial force only, and that axial force agrees with STAAD’s at every point."
          ]
        },
        {
          "k": "h",
          "t": "Open them in Stabileo PRO"
        },
        {
          "k": "p",
          "t": "These are the base samples that come with STAAD.Pro, modelled one to one. Each link opens the model in Stabileo PRO, in a new tab, and solves it. Open the same file in STAAD.Pro and you can compare any node or member side by side: the numbering is the same, with Z up instead of Y up and SI units."
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-06",
          "label": "Open validation 06 in Stabileo PRO",
          "t": "Analysis of a Frame Under Seismic Loads, a two-bay, five-storey frame under the seismic forces STAAD generated:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-02",
          "label": "Open validation 02 in Stabileo PRO",
          "t": "Steel Framed Warehouse Example, three portal frames with roof trusses, purlins and bracing:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-07",
          "label": "Open validation 07 in Stabileo PRO",
          "t": "Area Loads Example, a concrete building with irregular floors, rigid diaphragms and floor loads:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-05",
          "label": "Open validation 05 in Stabileo PRO",
          "t": "Cabled stayed Tower Example, a 57.6 m tower held by eighteen tension-only guys:"
        },
        {
          "k": "h",
          "t": "What the comparison covers"
        },
        {
          "k": "ul",
          "items": [
            "Code design: the samples also run STAAD’s steel and concrete design. That part is not reproduced; the comparison covers the analysis.",
            "STAAD files: Stabileo cannot open .std files yet. These samples were translated by a script outside the app."
          ]
        },
        {
          "k": "h",
          "t": "Modelling tools and result exports"
        },
        {
          "k": "p",
          "t": "The samples use the tools a STAAD user reaches for every day, and those they use are in Stabileo PRO. The exception is the first sample’s seismic forces, generated to China’s GB 50011, which enter here as applied loads."
        },
        {
          "k": "ul",
          "items": [
            "Geometry: repeat along a vector or around an axis, with link members between copies; mirror; rotate; split members where they cross; merge collinear members; renumber by position; fill holes with plates.",
            "Members: releases and semi-rigid ends, end offsets in global or local axes, section roll angle, sections by their stated properties, and members that work in tension only, in compression only or are left inactive.",
            "Model: named groups, rigid floor diaphragms, spring supports, area loads spread to the beams by tributary area, and self-weight per case with its own factor and direction.",
            "Analysis: load combinations, P-Delta per combination, buckling, modal and response spectrum.",
            "Results: an Excel project workbook with reactions, displacements, member end forces and forces along each member, deflections, envelopes, maxima and statics for every case and combination (the tables this comparison read), and a calculation report."
          ]
        },
        {
          "k": "h",
          "t": "When it is not yet"
        },
        {
          "k": "ul",
          "items": [
            "If you need the range of design codes and the decades of track record of an established commercial program: code design in Stabileo is still in development.",
            "If your firm requires software independently reviewed by a licensed engineer: that review has not happened yet."
          ]
        },
        {
          "k": "note",
          "t": "STAAD.Pro is a trademark of Bentley Systems. Stabileo is not affiliated with or endorsed by Bentley. The samples are named so you can find them; the models on this page are our own."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "How we check the results, and where the checks stop:"
        }
      ],
      "faqTitle": "Frequently asked questions",
      "faq": [
        {
          "q": "Can Stabileo open STAAD.Pro files?",
          "a": "Not yet. The samples on this page were translated from their STAAD input files by a script outside the app. Stabileo opens DXF and IFC drawings, its own files and an Excel template."
        },
        {
          "q": "Do Stabileo and STAAD.Pro give the same results?",
          "a": "On the four samples we compared, reactions, joint translations, axial forces, moments and torques agree at every point, within 0.5 % on forces and 1 % on displacements. The differences left are in a few shears and rotations, and the page explains where each one comes from."
        },
        {
          "q": "Is Stabileo really free?",
          "a": "The core program, for structural analysis in the browser, is open source and free for everyone. Code-design modules are free for universities and for the users who help us test them. Stabileo AI is paid for everyone, universities included, with the Stabileo+ subscription. If you use your own key from an AI provider, that provider bills you and you do not need Stabileo+."
        },
        {
          "q": "Does it run on Mac or Linux?",
          "a": "Yes. It runs in any modern browser, on any operating system."
        }
      ]
    },
    "pt": {
      "title": "Uma alternativa grátis e de código aberto ao STAAD.Pro, confrontada com os seus próprios exemplos",
      "description": "Quatro exemplos do STAAD.Pro modelados no Stabileo e resolvidos nos dois programas, valor por valor: o que coincide e de onde vem cada diferença. Grátis.",
      "eyebrow": "Alternativa ao STAAD.Pro",
      "lead": "O Stabileo é um software de cálculo estrutural grátis e de código aberto (AGPL-3.0) que roda no navegador, sem instalação, licença nem conta. Pegamos quatro dos exemplos que acompanham o STAAD.Pro, modelamos no Stabileo nó por nó, resolvemos nos dois programas e comparamos 229.866 valores. As reações, as translações dos nós, os esforços normais, os momentos e os torsores coincidem em todos os pontos. As poucas diferenças que restam estão em cortantes e rotações, e abaixo mostramos de onde vem cada uma: no cortante dentro do vão, o do Stabileo é o exato. Você pode abri-los a partir desta página e comparar por conta própria.",
      "blocks": [
        {
          "k": "h",
          "t": "Quatro exemplos do STAAD.Pro, resolvidos nos dois programas"
        },
        {
          "k": "p",
          "t": "Cada exemplo foi montado a partir do seu arquivo de entrada do STAAD (.std) por um script: a mesma geometria e numeração, os apoios, as liberações, as excentricidades e a orientação de cada barra, os materiais, as seções pelas suas propriedades declaradas, os casos, as cargas e as combinações. As cargas que o STAAD gera por conta própria, como as forças sísmicas ou as cargas de área já distribuídas nas vigas, entram como as cargas que o STAAD aplicou. Depois cada modelo foi resolvido nos dois programas e outro script comparou todos os valores: as reações, o deslocamento e a rotação de cada nó e os seis esforços em 13 pontos de cada barra, em cada caso e cada combinação."
        },
        {
          "k": "table",
          "caption": "Stabileo contra STAAD.Pro nos seus exemplos, medido em 3 de dezembro de 2026. Tolerância: 0,5 % em forças e 1 % em deslocamentos, com mínimos de 0,01 kN, 0,05 kN·m, 0,01 mm e 10⁻⁷ rad.",
          "head": [
            "Exemplo do STAAD.Pro",
            "No Stabileo",
            "Valores comparados",
            "Dentro da tolerância",
            "O resto"
          ],
          "rows": [
            [
              "Analysis of a Frame Under Seismic Loads",
              "Validação 06: pórtico plano de aço, 5 pavimentos",
              "2.076",
              "2.076",
              "Nenhum"
            ],
            [
              "Steel Framed Warehouse Example",
              "Validação 02: galpão leve com treliças",
              "28.962",
              "28.962",
              "Nenhum"
            ],
            [
              "Area Loads Example",
              "Validação 07: edifício de concreto de 4 pavimentos com cargas de laje",
              "18.648",
              "18.345",
              "277 cortantes dentro do vão, onde o do Stabileo coincide com o exato e o do STAAD se afasta até 1,8 %; 26 rotações de nó que diferem em menos de 0,7 microrradianos"
            ],
            [
              "Cabled stayed Tower Example",
              "Validação 05: torre treliçada estaiada",
              "180.180",
              "179.604",
              "576 cortantes nos estais que trabalham só à tração, onde o STAAD informa um cortante sem o momento que o acompanha"
            ]
          ]
        },
        {
          "k": "h",
          "t": "As diferenças, uma por uma"
        },
        {
          "k": "ul",
          "items": [
            "Cortante dentro do vão (Area Loads Example): integrando à mão a carga de cada viga, o cortante do Stabileo coincide com o exato nos 277 pontos e o do STAAD se afasta entre 0,5 % e 1,8 %. Na viga 72, por exemplo, a 5,96 m do nó inicial o cortante exato é −16,33 kN, o Stabileo dá −16,33 kN e o STAAD −16,68 kN. Os momentos dos dois programas coincidem em todos os pontos.",
            "Rotações de nó (Area Loads Example): diferem em menos de 0,7 microrradianos. As vigas deste exemplo são calculadas com deformação por cortante, e o Stabileo a inclui também nas forças de engastamento das cargas do vão. Numa viga de teste com a mesma carga, o Stabileo coincide com a solução exata em seis algarismos.",
            "Cortante nos estais (Cabled stayed Tower Example): os estais trabalham só à tração. Com vento sobre o estai, o STAAD informa um cortante que varia ao longo da barra, mas um momento nulo, quando um cortante assim sempre vem com momento. O Stabileo os trata como barras de treliça, só com esforço normal, e esse esforço coincide com o do STAAD em todos os pontos."
          ]
        },
        {
          "k": "h",
          "t": "Abra-os no Stabileo PRO"
        },
        {
          "k": "p",
          "t": "São os exemplos base que acompanham o STAAD.Pro, modelados um a um. Cada link abre o modelo no Stabileo PRO, em outra aba, e o resolve. Abrindo o mesmo arquivo no STAAD.Pro você pode comparar qualquer nó ou barra lado a lado: a numeração é a mesma, com Z para cima em vez de Y e unidades do SI."
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-06",
          "label": "Abrir a validação 06 no Stabileo PRO",
          "t": "Analysis of a Frame Under Seismic Loads, um pórtico de dois vãos e cinco pavimentos com as forças sísmicas que o STAAD gerou:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-02",
          "label": "Abrir a validação 02 no Stabileo PRO",
          "t": "Steel Framed Warehouse Example, três pórticos com treliças de cobertura, terças e contraventamentos:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-07",
          "label": "Abrir a validação 07 no Stabileo PRO",
          "t": "Area Loads Example, um edifício de concreto com pavimentos irregulares, diafragmas rígidos e cargas de laje:"
        },
        {
          "k": "app",
          "mode": "pro",
          "query": "example=validation-05",
          "label": "Abrir a validação 05 no Stabileo PRO",
          "t": "Cabled stayed Tower Example, uma torre de 57,6 m com dezoito estais que trabalham só à tração:"
        },
        {
          "k": "h",
          "t": "O que a comparação cobre"
        },
        {
          "k": "ul",
          "items": [
            "Dimensionamento normativo: os exemplos também rodam o dimensionamento de aço e concreto do STAAD. Essa parte não é reproduzida; a comparação cobre a análise.",
            "Arquivos do STAAD: o Stabileo ainda não abre arquivos .std. Estes exemplos foram traduzidos por um script fora do aplicativo."
          ]
        },
        {
          "k": "h",
          "t": "Ferramentas de modelagem e saída de resultados"
        },
        {
          "k": "p",
          "t": "Os exemplos usam as ferramentas que um usuário do STAAD usa todos os dias, e as que aparecem neles estão no Stabileo PRO. A exceção é a geração de forças sísmicas segundo a norma chinesa GB 50011 do primeiro exemplo, que aqui entram como cargas aplicadas."
        },
        {
          "k": "ul",
          "items": [
            "Geometria: repetir ao longo de um vetor ou ao redor de um eixo, com barras de ligação entre as cópias; espelhar; girar; dividir barras onde se cruzam; unir barras colineares; renumerar por posição; preencher vazios com placas.",
            "Barras: liberações e extremidades semirrígidas, excentricidades em eixos globais ou locais, ângulo de giro da seção, seções pelas suas propriedades declaradas e barras que trabalham só à tração, só à compressão ou ficam inativas.",
            "Modelo: grupos com nome, diafragmas rígidos por pavimento, apoios elásticos, cargas de área distribuídas às vigas por área de influência e peso próprio por caso, com o seu fator e a sua direção.",
            "Análise: combinações de carga, P-Delta por combinação, flambagem, modal e espectro de resposta.",
            "Resultados: uma planilha Excel do projeto com reações, deslocamentos, esforços nas extremidades e ao longo de cada barra, flechas, envoltórias, máximos e estática, em cada caso e cada combinação (são as tabelas que esta comparação leu), e um memorial de cálculo."
          ]
        },
        {
          "k": "h",
          "t": "Quando ainda não"
        },
        {
          "k": "ul",
          "items": [
            "Se você precisa da quantidade de normas e da trajetória de décadas de um programa comercial estabelecido: o dimensionamento normativo do Stabileo segue em desenvolvimento.",
            "Se a sua empresa exige um programa revisado de forma independente por um engenheiro habilitado: essa revisão ainda não foi feita."
          ]
        },
        {
          "k": "note",
          "t": "STAAD.Pro é uma marca da Bentley Systems. O Stabileo não é afiliado à Bentley nem conta com o seu respaldo. Os exemplos são nomeados para que possam ser encontrados; os modelos desta página foram montados por nós."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Como verificamos os resultados, e onde terminam as verificações:"
        }
      ],
      "faqTitle": "Perguntas frequentes",
      "faq": [
        {
          "q": "O Stabileo abre arquivos do STAAD.Pro?",
          "a": "Ainda não. Os exemplos desta página foram traduzidos a partir dos seus arquivos de entrada do STAAD por um script fora do aplicativo. O Stabileo abre desenhos DXF e IFC, os seus próprios arquivos e um modelo de Excel."
        },
        {
          "q": "O Stabileo e o STAAD.Pro dão os mesmos resultados?",
          "a": "Nos quatro exemplos que comparamos, as reações, as translações dos nós, os esforços normais, os momentos e os torsores coincidem em todos os pontos, dentro de 0,5 % em forças e de 1 % em deslocamentos. As diferenças que restam estão em alguns cortantes e rotações, e a página explica de onde vem cada uma."
        },
        {
          "q": "O Stabileo é mesmo grátis?",
          "a": "O programa principal, para análise estrutural no navegador, é de código aberto e gratuito para todos. Os módulos de dimensionamento normativo são gratuitos para as universidades e para quem nos ajudar a testá-los. O Stabileo IA é pago para todos, inclusive para as universidades, com a assinatura Stabileo+. Se você usa sua própria chave de um provedor de IA, esse provedor cobra de você e o Stabileo+ não é necessário."
        },
        {
          "q": "Funciona no Mac ou no Linux?",
          "a": "Sim. Roda em qualquer navegador moderno, em qualquer sistema operacional."
        }
      ]
    }
  }
};
