import type { Post } from '../types';

export const openSourceWorksWithYourPrograms: Post = {
  slug: 'open-source-that-works-with-your-programs',
  date: '2026-12-23',
  order: 24,
  authors: ['Bautista Chesta'],
  tagKeys: ['blog.tag.tools', 'blog.tag.verification'],
  i18n: {
    es: {
      "title": "Código abierto que trabaja con los programas que ya usás",
      "excerpt": "Stabileo ya abre modelos de SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa y los devuelve, por archivo o en vivo. Por qué un programa de código abierto tiene que hablar con el software comercial, y qué le cambia a un estudio.",
      "blocks": [
        {
          "k": "p",
          "t": "Un estudio de estructuras rara vez trabaja con un solo programa. El edificio se modela en uno, las uniones se diseñan en otro, los planos salen de un tercero y el revisor muchas veces lo verifica con un cuarto. Una herramienta nueva que no habla con las demás agrega una copia más del modelo para mantener a mano, y esa copia es por donde entran los errores."
        },
        {
          "k": "p",
          "t": "Por eso Stabileo, que es gratis y de código abierto, ya intercambia modelos con los programas que los estudios usan todos los días: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures e IDEA StatiCa, y SAF e IFC para el resto. Un modelo entra, se resuelve y se verifica en Stabileo, y vuelve con sus secciones y sus esfuerzos en extremos."
        },
        {
          "k": "img",
          "base": "blog/interop-links",
          "w": 1600,
          "h": 1000,
          "alt": "Stabileo PRO, panel Proyecto, con un galpón de acero resuelto en la vista 3D. La tarjeta Vinculaciones, lista STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures e IDEA StatiCa, con botones para abrir un modelo de otro programa, exportar un modelo para otro programa, conectarse en vivo y pedir una segunda opinión.",
          "caption": "La tarjeta Vinculaciones en PRO › Proyecto: por archivo, en vivo o como segunda opinión sobre los resultados."
        },
        {
          "k": "h",
          "t": "Abierto y conectado"
        },
        {
          "k": "p",
          "t": "Como Stabileo es de código abierto, cualquiera puede leer qué calcula su solver y cómo: está todo en el código y en las pruebas. Vincularlo con programas cerrados es lo que vuelve eso útil en el trabajo diario. Un estudio no tiene que mudar toda su práctica a un programa nuevo para tener un segundo cálculo que puede leer línea por línea."
        },
        {
          "k": "h",
          "t": "Una segunda opinión sobre el mismo modelo"
        },
        {
          "k": "p",
          "t": "El uso más directo es la segunda opinión. Un modelo de SAP2000 o ETABS se vuelve a resolver en Stabileo, y sus reacciones, desplazamientos, esfuerzos, períodos y derivas de piso se comparan con los resultados del propio programa, fila por fila. Toda exportación pública y consistente de SAP2000 que probamos coincide dentro del 0,3 %. Donde las dos difieren, la fila lleva al nudo o a la barra."
        },
        {
          "k": "table",
          "caption": "Contrastado con datos reales",
          "head": [
            "Qué",
            "Cifra"
          ],
          "rows": [
            [
              "Ejemplos de STAAD.Pro publicados por Bentley, verificados",
              "7"
            ],
            [
              "Mayor diferencia de reacciones en esos ejemplos (%)",
              "1"
            ],
            [
              "Mayor diferencia en exportaciones públicas y consistentes de SAP2000 (%)",
              "0,3"
            ],
            [
              "Segunda opinión calificada como coincidente hasta (%)",
              "2"
            ],
            [
              "Segunda opinión calificada como cercana hasta (%)",
              "5"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Por archivo o en vivo"
        },
        {
          "k": "p",
          "t": "Cada intercambio pasa por un mismo modelo en unidades SI, y lo que no puede pasar se lista antes de reemplazar nada. Con Stabileo Connect, un pequeño programa para Windows que corre al lado de tus programas, el vínculo es en vivo: una actualización trae sólo los cambios que aceptás, en un solo paso de deshacer."
        },
        {
          "k": "p",
          "t": "Las integraciones están en beta y son gratis mientras verificamos cada una contra los programas reales."
        },
        {
          "k": "link",
          "slug": "/integrations",
          "t": "Todos los programas, cómo funciona cada vínculo y qué está planificado:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Cómo contrastamos los resultados del solver:"
        }
      ]
    },
    en: {
      "title": "Open source that works with the programs you already use",
      "excerpt": "Stabileo now opens models from SAP2000, ETABS, STAAD.Pro, Revit, Tekla and IDEA StatiCa and sends them back, by file or live. Why an open-source program has to talk to commercial software, and what it changes for a firm.",
      "blocks": [
        {
          "k": "p",
          "t": "A structural firm rarely works in a single program. The building is modelled in one, the connections are designed in another, the drawings come from a third, and the reviewer often checks it with a fourth. A new tool that cannot talk to the others adds one more copy of the model to keep in step by hand, and that copy is where mistakes get in."
        },
        {
          "k": "p",
          "t": "That is why Stabileo, which is free and open source, now exchanges models with the programs firms use every day: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures and IDEA StatiCa, and SAF and IFC for the rest. A model comes in, is solved and checked in Stabileo, and goes back with its sections and end forces."
        },
        {
          "k": "img",
          "base": "blog/interop-links",
          "w": 1600,
          "h": 1000,
          "alt": "Stabileo PRO, Project panel, with a steel shed solved in the 3D view. The Links card, lists STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures and IDEA StatiCa, with buttons to open a model from another program, export a model for another program, connect to programs live and get a second opinion.",
          "caption": "The Links card in PRO › Project: by file, live, or as a second opinion on the results."
        },
        {
          "k": "h",
          "t": "Open, and connected"
        },
        {
          "k": "p",
          "t": "Because Stabileo is open source, anyone can read what its solver computes and how: it is all in the code and in the tests. Linking it with closed programs is what makes that useful at work. A firm does not have to move its whole practice to a new program to get a second calculation it can read line by line."
        },
        {
          "k": "h",
          "t": "A second opinion on the same model"
        },
        {
          "k": "p",
          "t": "The most direct use is the second opinion. A model from SAP2000 or ETABS is solved again in Stabileo, and its reactions, displacements, member forces, periods and story drifts are compared with that program’s own results, row by row. Every consistent public SAP2000 export we tried agrees within 0.3 %. Where the two differ, the row leads to the node or the member."
        },
        {
          "k": "table",
          "caption": "Checked against real data",
          "head": [
            "What",
            "Figure"
          ],
          "rows": [
            [
              "STAAD.Pro examples published by Bentley, checked",
              "7"
            ],
            [
              "Largest reaction difference in those examples (%)",
              "1"
            ],
            [
              "Largest difference on consistent public SAP2000 exports (%)",
              "0.3"
            ],
            [
              "Second opinion graded as agreeing up to (%)",
              "2"
            ],
            [
              "Second opinion graded as close up to (%)",
              "5"
            ]
          ]
        },
        {
          "k": "h",
          "t": "By file or live"
        },
        {
          "k": "p",
          "t": "Every exchange goes through one model in SI units, and whatever cannot come through is listed before anything is replaced. With Stabileo Connect, a small Windows program that runs next to your programs, the link is live: an update brings only the changes you accept, in a single undo step."
        },
        {
          "k": "p",
          "t": "The integrations are in beta and free while we check each one against the real programs."
        },
        {
          "k": "link",
          "slug": "/integrations",
          "t": "Every program, how each link works and what is planned:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "How we check the solver’s results:"
        }
      ]
    },
    pt: {
      "title": "Código aberto que trabalha com os programas que você já usa",
      "excerpt": "O Stabileo já abre modelos do SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa e os devolve, por arquivo ou ao vivo. Por que um programa de código aberto precisa conversar com o software comercial, e o que isso muda para um escritório.",
      "blocks": [
        {
          "k": "p",
          "t": "Um escritório de estruturas raramente trabalha com um único programa. O edifício é modelado em um, as ligações são dimensionadas em outro, os desenhos saem de um terceiro e o revisor muitas vezes o verifica com um quarto. Uma ferramenta nova que não conversa com as demais acrescenta mais uma cópia do modelo para manter à mão, e é por essa cópia que entram os erros."
        },
        {
          "k": "p",
          "t": "Por isso o Stabileo, que é gratuito e de código aberto, já troca modelos com os programas que os escritórios usam todos os dias: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures e IDEA StatiCa, e SAF e IFC para o resto. Um modelo entra, é resolvido e verificado no Stabileo, e volta com suas seções e seus esforços nas extremidades."
        },
        {
          "k": "img",
          "base": "blog/interop-links",
          "w": 1600,
          "h": 1000,
          "alt": "Stabileo PRO, painel Projeto, com um galpão de aço resolvido na vista 3D. O cartão Vínculos, lista STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures e IDEA StatiCa, com botões para abrir um modelo de outro programa, exportar um modelo para outro programa, conectar ao vivo e pedir uma segunda opinião.",
          "caption": "O cartão Vínculos em PRO › Projeto: por arquivo, ao vivo ou como segunda opinião sobre os resultados."
        },
        {
          "k": "h",
          "t": "Aberto e conectado"
        },
        {
          "k": "p",
          "t": "Como o Stabileo é de código aberto, qualquer pessoa pode ler o que o seu solver calcula e como: está tudo no código e nos testes. Vinculá-lo a programas fechados é o que torna isso útil no dia a dia. Um escritório não precisa mudar toda a sua prática para um programa novo para ter um segundo cálculo que pode ler linha por linha."
        },
        {
          "k": "h",
          "t": "Uma segunda opinião sobre o mesmo modelo"
        },
        {
          "k": "p",
          "t": "O uso mais direto é a segunda opinião. Um modelo do SAP2000 ou do ETABS é resolvido de novo no Stabileo, e suas reações, deslocamentos, esforços, períodos e deslocamentos entre pavimentos são comparados com os resultados do próprio programa, linha por linha. Toda exportação pública e consistente do SAP2000 que testamos concorda dentro de 0,3 %. Onde os dois diferem, a linha leva ao nó ou à barra."
        },
        {
          "k": "table",
          "caption": "Verificado com dados reais",
          "head": [
            "O quê",
            "Valor"
          ],
          "rows": [
            [
              "Exemplos do STAAD.Pro publicados pela Bentley, verificados",
              "7"
            ],
            [
              "Maior diferença de reações nesses exemplos (%)",
              "1"
            ],
            [
              "Maior diferença em exportações públicas e consistentes do SAP2000 (%)",
              "0,3"
            ],
            [
              "Segunda opinião classificada como concordante até (%)",
              "2"
            ],
            [
              "Segunda opinião classificada como próxima até (%)",
              "5"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Por arquivo ou ao vivo"
        },
        {
          "k": "p",
          "t": "Cada troca passa por um mesmo modelo em unidades SI, e o que não pode passar é listado antes de substituir qualquer coisa. Com o Stabileo Connect, um pequeno programa para Windows que roda ao lado dos seus programas, o vínculo é ao vivo: uma atualização traz só as mudanças que você aceita, num único passo de desfazer."
        },
        {
          "k": "p",
          "t": "As integrações estão em beta e são gratuitas enquanto verificamos cada uma com os programas reais."
        },
        {
          "k": "link",
          "slug": "/integrations",
          "t": "Todos os programas, como funciona cada vínculo e o que está planejado:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Como verificamos os resultados do solver:"
        }
      ]
    },
  },
};
