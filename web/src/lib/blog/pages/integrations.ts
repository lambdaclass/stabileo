import type { StandingPage } from './cirsoc';

export const integrationsPage: StandingPage = {
  path: '/integrations',
  updated: '2026-12-29',
  i18n: {
    es: {
      "title": "Integraciones de Stabileo con otros programas de cálculo",
      "metaTitle": "Integraciones: Stabileo con SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa",
      "description": "Cómo intercambia Stabileo modelos con otros programas: archivos de ida y vuelta, enlace en vivo con Stabileo Connect y una segunda opinión sobre los resultados.",
      "eyebrow": "Integraciones",
      "lead": "Stabileo trabaja junto a los programas que ya usa tu equipo. Un modelo entra desde otro programa o vuelve a él, por archivo o en vivo, y sus resultados se pueden comparar con los de Stabileo. Están en PRO, en Proyecto › Vinculaciones.",
      "blocks": [
        {
          "k": "h",
          "t": "Disponibles hoy"
        },
        {
          "k": "table",
          "text": true,
          "caption": "Qué intercambia cada programa, por archivo y en vivo",
          "head": [
            "Programa",
            "Por archivo",
            "En vivo",
            "Qué viaja"
          ],
          "rows": [
            [
              "STAAD.Pro",
              ".std de ida y vuelta",
              "OpenSTAAD, con Stabileo Connect",
              "El modelo; vuelven secciones y esfuerzos en extremos"
            ],
            [
              "SAP2000",
              ".s2k y .$2k de ida y vuelta",
              "API de CSI, con Stabileo Connect",
              "El modelo; secciones, esfuerzos en extremos y resultados para la segunda opinión"
            ],
            [
              "ETABS",
              ".e2k y .$et de ida y vuelta",
              "API de CSI, con Stabileo Connect",
              "El modelo con sus pisos, diafragmas y fuente de masa; resultados para la segunda opinión"
            ],
            [
              "Revit 2024–2027",
              "Su exportación, en .json",
              "Complemento de Revit",
              "El modelo analítico; vuelven secciones y esfuerzos en extremos"
            ],
            [
              "Tekla Structures 2024–2026",
              "Su exportación, en .json",
              "Puente con Tekla",
              "El modelo analítico; vuelven secciones y esfuerzos en extremos"
            ],
            [
              "IDEA StatiCa",
              "—",
              "Con Stabileo Connect",
              "Las uniones salen con sus esfuerzos; vuelven las verificaciones CBFEM, primero las que fallan"
            ],
            [
              "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
              "SAF (.xlsx) de ida y vuelta",
              "—",
              "El modelo"
            ],
            [
              "IFC 4",
              "Vista de análisis estructural, de ida y vuelta",
              "—",
              "El modelo"
            ],
            [
              "Excel",
              "Planillas de ida y vuelta",
              "—",
              "El modelo y los resultados"
            ],
            [
              "DXF",
              "Plantas y pórticos, de entrada",
              "—",
              "La geometría sobre la que modelar"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Dónde están"
        },
        {
          "k": "p",
          "t": "En PRO, abrí Proyecto (Archivo › Proyecto…). La tarjeta Vinculaciones, debajo de Importar/Exportar, lista los programas, y si el proyecto está vinculado nombra el programa y el documento. Adentro hay tres grupos: por archivo, en vivo y comparar resultados. Nada corre hasta que apretás un botón."
        },
        {
          "k": "h",
          "t": "Por archivo"
        },
        {
          "k": "p",
          "t": "Cada formato pasa por un mismo modelo de intercambio, en unidades SI y con Z hacia arriba. Lo que no puede pasar se lista antes de reemplazar nada, y Ctrl+Z devuelve el modelo que tenías. Las losas y los tabiques llegan como cáscaras malladas, y las cargas de área sobre las losas pasan a cargas de piso que se conservan al actualizar el modelo."
        },
        {
          "k": "h",
          "t": "En vivo, con Stabileo Connect"
        },
        {
          "k": "p",
          "t": "Stabileo Connect es un pequeño programa para Windows que corre al lado de tus programas, con sus licencias, y sólo escucha en tu propia computadora. El navegador se empareja con un código de seis cifras que sirve una sola vez. Un proyecto vinculado guarda los ids del otro programa, una actualización aplica sólo los cambios que elegís en un solo paso de deshacer, y las secciones y los esfuerzos en extremos vuelven después de que aceptás la lista de cambios. Cada adaptador se revisa a sí mismo y dice qué corregir, y Connect se contacta recién cuando abrís su diálogo."
        },
        {
          "k": "h",
          "t": "Una segunda opinión"
        },
        {
          "k": "p",
          "t": "Resolvé un modelo que viene de SAP2000 o ETABS y compará reacciones, reacción en la base, desplazamientos, esfuerzos en las mismas estaciones, períodos y derivas de piso con los resultados del propio programa, leídos de una planilla, una exportación de tablas, tablas impresas o en vivo con Connect. Cada familia se califica como coincidente (hasta 2 %), cercana (hasta 5 %) o distinta, cada fila lleva a su nudo o barra, y la comparación se descarga como CSV."
        },
        {
          "k": "h",
          "t": "Verificado con datos reales"
        },
        {
          "k": "ul",
          "items": [
            "Los siete ejemplos de STAAD.Pro que publica Bentley: totales iguales a la verificación estática del propio STAAD, y reacciones dentro del 1 %.",
            "Exportaciones públicas de SAP2000: toda exportación consistente coincide con Stabileo dentro del 0,3 %.",
            "La convención de signos entre los programas de CSI y Stabileo, verificada con resultados reales en los seis esfuerzos."
          ]
        },
        {
          "k": "h",
          "t": "Planificadas"
        },
        {
          "k": "table",
          "text": true,
          "caption": "Lo que viene, y qué necesita cada una",
          "head": [
            "Integración",
            "Estado",
            "Qué necesita"
          ],
          "rows": [
            [
              "Stabileo Connect",
              "En preparación",
              "Un instalador firmado, una página de descarga y autenticación mutua entre Connect y el navegador"
            ],
            [
              "Rhino (.3dm)",
              "En revisión",
              "Abrir modelos de Rhino como geometría para analizar"
            ],
            [
              "RFEM",
              "Planificada, en vivo",
              "La licencia de la API de Dlubal; hoy los modelos de RFEM pasan por SAF"
            ],
            [
              "RAM Structural System",
              "Planificada",
              "Un intercambio a través de ISM"
            ],
            [
              "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
              "En prueba",
              "Cada adaptador en vivo verificado contra el programa real en Windows"
            ]
          ]
        },
        {
          "k": "note",
          "t": "Las integraciones están en beta y por ahora son gratis."
        },
        {
          "k": "link",
          "slug": "/mcp",
          "t": "Para pedir un cálculo desde Claude, Codex o Cursor:"
        }
      ],
      "faqTitle": "Preguntas frecuentes",
      "faq": []
    },
    en: {
      "title": "Stabileo integrations with other structural programs",
      "metaTitle": "Integrations: Stabileo with SAP2000, ETABS, STAAD.Pro, Revit, Tekla and IDEA StatiCa",
      "description": "How Stabileo exchanges models with other programs: files in and out, a live link through Stabileo Connect and a second opinion that compares results.",
      "eyebrow": "Integrations",
      "lead": "Stabileo works alongside the programs your team already uses. A model comes in from another program or goes back to it, by file or live, and its results can be compared with Stabileo’s. They are in PRO, under Project › Links.",
      "blocks": [
        {
          "k": "h",
          "t": "Available today"
        },
        {
          "k": "table",
          "text": true,
          "caption": "What each program exchanges, by file and live",
          "head": [
            "Program",
            "By file",
            "Live",
            "What travels"
          ],
          "rows": [
            [
              "STAAD.Pro",
              ".std in and out",
              "OpenSTAAD, through Stabileo Connect",
              "The model; sections and end forces go back"
            ],
            [
              "SAP2000",
              ".s2k and .$2k in and out",
              "CSI API, through Stabileo Connect",
              "The model; sections, end forces and results for the second opinion"
            ],
            [
              "ETABS",
              ".e2k and .$et in and out",
              "CSI API, through Stabileo Connect",
              "The model with its stories, diaphragms and mass source; results for the second opinion"
            ],
            [
              "Revit 2024–2027",
              "Its export, as .json",
              "Revit add-in",
              "The analytical model; sections and end forces go back"
            ],
            [
              "Tekla Structures 2024–2026",
              "Its export, as .json",
              "Tekla bridge",
              "The analytical model; sections and end forces go back"
            ],
            [
              "IDEA StatiCa",
              "—",
              "Through Stabileo Connect",
              "Connections go out with their forces; the CBFEM checks come back, failing ones first"
            ],
            [
              "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
              "SAF (.xlsx) in and out",
              "—",
              "The model"
            ],
            [
              "IFC 4",
              "Structural analysis view, in and out",
              "—",
              "The model"
            ],
            [
              "Excel",
              "Sheets in and out",
              "—",
              "The model and the results"
            ],
            [
              "DXF",
              "Plans and frames, in",
              "—",
              "The geometry to model over"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Where to find them"
        },
        {
          "k": "p",
          "t": "In PRO, open Project (File › Project…). The Links card, below Import/Export, lists the programs, and when a project is linked it names the program and the document. Inside are three groups: by file, live, and compare results. Nothing runs until you press a button."
        },
        {
          "k": "h",
          "t": "By file"
        },
        {
          "k": "p",
          "t": "Every format goes through one exchange model, in SI units with Z up. Whatever cannot come through is listed before anything is replaced, and Ctrl+Z brings back the model you had. Floors and walls arrive as meshed shells, and area loads over floors become floor loads that are kept when the model is updated."
        },
        {
          "k": "h",
          "t": "Live, through Stabileo Connect"
        },
        {
          "k": "p",
          "t": "Stabileo Connect is a small Windows program that runs next to your programs, with their licences, and listens only on your own computer. The browser pairs with it through a six-digit code that works once. A linked project keeps the other program’s ids, an update applies only the changes you choose in a single undo step, and sections and end forces go back after you accept the list of changes. Each adapter checks itself and says what to fix, and Connect is contacted only when you open its dialog."
        },
        {
          "k": "h",
          "t": "A second opinion"
        },
        {
          "k": "p",
          "t": "Solve a model that comes from SAP2000 or ETABS and compare reactions, base reactions, displacements, member forces at the same stations, periods and story drifts with that program’s own results, read from a spreadsheet, a table export, printed tables or live through Connect. Each family is graded as agreeing (within 2 %), close (within 5 %) or different, every row leads to its node or member, and the comparison downloads as CSV."
        },
        {
          "k": "h",
          "t": "Checked against real data"
        },
        {
          "k": "ul",
          "items": [
            "The seven STAAD.Pro examples published by Bentley: totals equal to STAAD’s own statics check, and reactions within 1 %.",
            "Public SAP2000 exports: every consistent export agrees with Stabileo within 0.3 %.",
            "The sign convention between CSI programs and Stabileo, checked with real results for all six force components."
          ]
        },
        {
          "k": "h",
          "t": "Planned"
        },
        {
          "k": "table",
          "text": true,
          "caption": "What comes next, and what each one needs",
          "head": [
            "Integration",
            "Status",
            "What it needs"
          ],
          "rows": [
            [
              "Stabileo Connect",
              "In preparation",
              "A signed installer, a download page and mutual authentication between Connect and the browser"
            ],
            [
              "Rhino (.3dm)",
              "In review",
              "Opening Rhino models as geometry to analyse"
            ],
            [
              "RFEM",
              "Planned, live",
              "The API licence from Dlubal; today RFEM models go through SAF"
            ],
            [
              "RAM Structural System",
              "Planned",
              "An exchange through ISM"
            ],
            [
              "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
              "Being tested",
              "Each live adapter checked against the real program on Windows"
            ]
          ]
        },
        {
          "k": "note",
          "t": "The integrations are in beta and free for now."
        },
        {
          "k": "link",
          "slug": "/mcp",
          "t": "To ask for an analysis from Claude, Codex or Cursor:"
        }
      ],
      "faqTitle": "Frequently asked questions",
      "faq": []
    },
    pt: {
      "title": "Integrações do Stabileo com outros programas de cálculo",
      "metaTitle": "Integrações: Stabileo com SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa",
      "description": "Como o Stabileo troca modelos com outros programas: arquivos de ida e volta, vínculo ao vivo pelo Stabileo Connect e uma segunda opinião sobre os resultados.",
      "eyebrow": "Integrações",
      "lead": "O Stabileo trabalha ao lado dos programas que sua equipe já usa. Um modelo entra de outro programa ou volta para ele, por arquivo ou ao vivo, e seus resultados podem ser comparados com os do Stabileo. Ficam no PRO, em Projeto › Vínculos.",
      "blocks": [
        {
          "k": "h",
          "t": "Disponíveis hoje"
        },
        {
          "k": "table",
          "text": true,
          "caption": "O que cada programa troca, por arquivo e ao vivo",
          "head": [
            "Programa",
            "Por arquivo",
            "Ao vivo",
            "O que trafega"
          ],
          "rows": [
            [
              "STAAD.Pro",
              ".std de ida e volta",
              "OpenSTAAD, pelo Stabileo Connect",
              "O modelo; voltam seções e esforços nas extremidades"
            ],
            [
              "SAP2000",
              ".s2k e .$2k de ida e volta",
              "API da CSI, pelo Stabileo Connect",
              "O modelo; seções, esforços nas extremidades e resultados para a segunda opinião"
            ],
            [
              "ETABS",
              ".e2k e .$et de ida e volta",
              "API da CSI, pelo Stabileo Connect",
              "O modelo com seus pavimentos, diafragmas e fonte de massa; resultados para a segunda opinião"
            ],
            [
              "Revit 2024–2027",
              "A exportação dele, em .json",
              "Suplemento do Revit",
              "O modelo analítico; voltam seções e esforços nas extremidades"
            ],
            [
              "Tekla Structures 2024–2026",
              "A exportação dele, em .json",
              "Ponte com o Tekla",
              "O modelo analítico; voltam seções e esforços nas extremidades"
            ],
            [
              "IDEA StatiCa",
              "—",
              "Pelo Stabileo Connect",
              "As ligações saem com seus esforços; voltam as verificações CBFEM, primeiro as que falham"
            ],
            [
              "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
              "SAF (.xlsx) de ida e volta",
              "—",
              "O modelo"
            ],
            [
              "IFC 4",
              "Vista de análise estrutural, de ida e volta",
              "—",
              "O modelo"
            ],
            [
              "Excel",
              "Planilhas de ida e volta",
              "—",
              "O modelo e os resultados"
            ],
            [
              "DXF",
              "Plantas e pórticos, de entrada",
              "—",
              "A geometria sobre a qual modelar"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Onde ficam"
        },
        {
          "k": "p",
          "t": "No PRO, abra Projeto (Arquivo › Projeto…). O cartão Vínculos, abaixo de Importar/Exportar, lista os programas, e quando o projeto está vinculado nomeia o programa e o documento. Dentro há três grupos: por arquivo, ao vivo e comparar resultados. Nada roda até você apertar um botão."
        },
        {
          "k": "h",
          "t": "Por arquivo"
        },
        {
          "k": "p",
          "t": "Todo formato passa por um mesmo modelo de troca, em unidades SI e com Z para cima. O que não pode passar é listado antes de substituir qualquer coisa, e Ctrl+Z traz de volta o modelo que você tinha. Lajes e paredes chegam como cascas malhadas, e as cargas de área sobre as lajes viram cargas de pavimento que se mantêm ao atualizar o modelo."
        },
        {
          "k": "h",
          "t": "Ao vivo, pelo Stabileo Connect"
        },
        {
          "k": "p",
          "t": "O Stabileo Connect é um pequeno programa para Windows que roda ao lado dos seus programas, com as licenças deles, e só escuta no seu próprio computador. O navegador é pareado com um código de seis dígitos que vale uma vez só. Um projeto vinculado guarda os ids do outro programa, uma atualização aplica só as mudanças que você escolhe num único passo de desfazer, e as seções e os esforços nas extremidades voltam depois que você aceita a lista de mudanças. Cada adaptador se verifica e diz o que corrigir, e o Connect só é contatado quando você abre o diálogo dele."
        },
        {
          "k": "h",
          "t": "Uma segunda opinião"
        },
        {
          "k": "p",
          "t": "Resolva um modelo que vem do SAP2000 ou do ETABS e compare reações, reação na base, deslocamentos, esforços nas mesmas estações, períodos e deslocamentos entre pavimentos com os resultados do próprio programa, lidos de uma planilha, de uma exportação de tabelas, de tabelas impressas ou ao vivo pelo Connect. Cada família é classificada como concordante (até 2 %), próxima (até 5 %) ou diferente, cada linha leva ao seu nó ou barra, e a comparação é baixada como CSV."
        },
        {
          "k": "h",
          "t": "Verificado com dados reais"
        },
        {
          "k": "ul",
          "items": [
            "Os sete exemplos do STAAD.Pro publicados pela Bentley: totais iguais à verificação estática do próprio STAAD, e reações dentro de 1 %.",
            "Exportações públicas do SAP2000: toda exportação consistente concorda com o Stabileo dentro de 0,3 %.",
            "A convenção de sinais entre os programas da CSI e o Stabileo, verificada com resultados reais nos seis esforços."
          ]
        },
        {
          "k": "h",
          "t": "Planejadas"
        },
        {
          "k": "table",
          "text": true,
          "caption": "O que vem a seguir, e o que cada uma precisa",
          "head": [
            "Integração",
            "Situação",
            "O que precisa"
          ],
          "rows": [
            [
              "Stabileo Connect",
              "Em preparação",
              "Um instalador assinado, uma página de download e autenticação mútua entre o Connect e o navegador"
            ],
            [
              "Rhino (.3dm)",
              "Em revisão",
              "Abrir modelos do Rhino como geometria para analisar"
            ],
            [
              "RFEM",
              "Planejada, ao vivo",
              "A licença da API da Dlubal; hoje os modelos do RFEM passam pelo SAF"
            ],
            [
              "RAM Structural System",
              "Planejada",
              "Uma troca por meio do ISM"
            ],
            [
              "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
              "Em teste",
              "Cada adaptador ao vivo verificado com o programa real no Windows"
            ]
          ]
        },
        {
          "k": "note",
          "t": "As integrações estão em beta e por enquanto são gratuitas."
        },
        {
          "k": "link",
          "slug": "/mcp",
          "t": "Para pedir um cálculo a partir do Claude, Codex ou Cursor:"
        }
      ],
      "faqTitle": "Perguntas frequentes",
      "faq": []
    },
  },
};
