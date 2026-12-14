/** The clip is the app window of the "AI from DXF" ad (residential block, v3), cut before and after the timing card. The model's reply in it is scripted, as the post says; the counts in the table are what the app reports for that draft. */
import type { Post } from '../types';

export const stabileoAiFromDxf: Post = {
  "slug": "stabileo-ai-from-dxf",
  "date": "2026-12-03",
  "order": 21,
  "cover": { "shot": "blog/covers/stabileo-ai-from-dxf" },
  "authors": [
    "Bautista Chesta"
  ],
  "tagKeys": [
    "blog.tag.ai",
    "blog.tag.tools"
  ],
  "i18n": {
    "es": {
      "title": "Stabileo IA: del plano de arquitectura al modelo estructural",
      "excerpt": "Un adelanto del asistente con IA que llega a principios de 2027: le das el plano de arquitectura en DXF, propone la estructura de hormigón y la podés revisar, cambiar y calcular en el mismo programa.",
      "blocks": [
        {
          "k": "p",
          "t": "Modelar un edificio de hormigón casi siempre empieza igual: cargar el plano de arquitectura, decidir dónde van las columnas, unirlas con vigas, cerrar las losas, ubicar la escalera y el ascensor, y recién después calcular. Es el paso que más tiempo lleva y el que tiene menos decisiones de cálculo, y es el que le pedimos a Stabileo IA."
        },
        {
          "k": "video",
          "src": "blog/ai-dxf-building",
          "w": 1040,
          "h": 782,
          "alt": "Grabación de Stabileo PRO: se activa Stabileo IA, se carga el plano en DXF de un bloque de viviendas, la IA propone la estructura de hormigón sobre el plano, se aplica, se revisa en corte por niveles y se calcula, con los momentos de las losas en colores.",
          "caption": "El recorrido completo sobre un bloque de viviendas de planta baja y tres pisos. La respuesta de la IA está preparada de antemano; el resto es la aplicación."
        },
        {
          "k": "h",
          "t": "Cómo funciona"
        },
        {
          "k": "ol",
          "items": [
            "Abrís Stabileo PRO y activás Stabileo IA.",
            "Cargás el plano de arquitectura en DXF. Queda como plantilla debajo del modelo, leído en metros.",
            "La IA lee el plano y propone la estructura: una grilla de columnas, vigas de columna a columna, losas por paño, la escalera y el ascensor.",
            "Revisás la propuesta sobre el plano. La usás como está o la cambiás con las herramientas de siempre.",
            "Calculás. Los resultados salen del mismo motor que usa el resto de Stabileo."
          ]
        },
        {
          "k": "p",
          "t": "Junto con el modelo, la IA explica lo que interpretó. En el video, por ejemplo, el plano no tiene ascensor: la IA ubica uno junto al pasillo común, lo dice en su respuesta y sugiere moverlo si el arquitecto prevé otro lugar."
        },
        {
          "k": "table",
          "caption": "Lo que propone la IA para el bloque de viviendas del video.",
          "head": [
            "Elemento",
            "Cantidad"
          ],
          "rows": [
            [
              "Columnas",
              "40"
            ],
            [
              "Vigas",
              "96"
            ],
            [
              "Losas",
              "142"
            ],
            [
              "Muros de mampostería",
              "16"
            ],
            [
              "Escaleras",
              "3"
            ]
          ]
        },
        {
          "k": "h",
          "t": "La IA propone; el solver decide"
        },
        {
          "k": "p",
          "t": "La IA solamente arma el modelo: no calcula esfuerzos ni verifica secciones. Lo que propone queda en el modelo como columnas, vigas y losas comunes, que se revisan una por una, y el cálculo lo hace el mismo motor de siempre, el que contrastamos con soluciones publicadas y miles de pruebas automáticas. El ingeniero sigue decidiendo y firmando."
        },
        {
          "k": "h",
          "t": "Qué hay hoy"
        },
        {
          "k": "p",
          "t": "Stabileo IA está en desarrollo y llega a principios de 2027 como un servicio pago; el cálculo sigue siendo gratis. Lo estamos probando con planos reales de edificios distintos: viviendas, oficinas, casas y una iglesia."
        },
        {
          "k": "p",
          "t": "En el video, la respuesta de la IA está preparada de antemano sobre ese mismo plano, porque la función todavía no está publicada. Todo lo demás es la aplicación: la carga del DXF, la plantilla, el borrador sobre el plano, el mallado de las losas y el cálculo."
        },
        {
          "k": "p",
          "t": "Además del DXF, estamos probando que arme la estructura a partir de imágenes de las plantas y de una conversación. Si querés probarlo antes de que salga, escribinos."
        },
        {
          "k": "link",
          "slug": "jaie-2026-talk",
          "t": "La idea detrás, presentada en las Jornadas Argentinas de Ingeniería Estructural:"
        },
        {
          "k": "link",
          "slug": "the-determinism-boundary",
          "t": "Por qué un agente de IA no debe calcular, con un caso resuelto:"
        }
      ]
    },
    "en": {
      "title": "Stabileo AI: from the architectural drawing to the structural model",
      "excerpt": "A preview of the AI assistant arriving in early 2027: give it the architectural drawing as a DXF, it proposes the concrete structure, and you review, change and analyse it in the same program.",
      "blocks": [
        {
          "k": "p",
          "t": "Modelling a concrete building nearly always starts the same way: load the architectural drawing, decide where the columns go, join them with beams, close the slabs, place the stair and the lift, and only then analyse. It is the step that takes longest and involves the fewest engineering decisions, and it is the one we ask Stabileo AI to do."
        },
        {
          "k": "video",
          "src": "blog/ai-dxf-building",
          "w": 1040,
          "h": 782,
          "alt": "Screen recording of Stabileo PRO: Stabileo AI is turned on, the DXF drawing of a residential block is loaded, the AI proposes the concrete structure over the drawing, it is applied, checked in a section view by levels and analysed, with the slab moments in colour.",
          "caption": "The whole workflow on a residential block with a ground floor and three upper floors. The AI's reply is prepared in advance; everything else is the application."
        },
        {
          "k": "h",
          "t": "How it works"
        },
        {
          "k": "ol",
          "items": [
            "Open Stabileo PRO and turn on Stabileo AI.",
            "Load the architectural drawing as a DXF. It becomes a template under the model, read in metres.",
            "The AI reads the drawing and proposes the structure: a column grid, beams from column to column, one slab per bay, the stair and the lift.",
            "Review the proposal over the drawing. Use it as it is, or change it with the usual tools.",
            "Analyse it. The results come from the same engine the rest of Stabileo uses."
          ]
        },
        {
          "k": "p",
          "t": "Along with the model, the AI explains what it understood. In the video, for example, the drawing has no lift: the AI places one beside the common corridor, says so in its reply, and suggests moving it if the architect has another place in mind."
        },
        {
          "k": "table",
          "caption": "What the AI proposes for the residential block in the video.",
          "head": [
            "Element",
            "Count"
          ],
          "rows": [
            [
              "Columns",
              "40"
            ],
            [
              "Beams",
              "96"
            ],
            [
              "Slabs",
              "142"
            ],
            [
              "Masonry walls",
              "16"
            ],
            [
              "Stairs",
              "3"
            ]
          ]
        },
        {
          "k": "h",
          "t": "The AI proposes; the solver decides"
        },
        {
          "k": "p",
          "t": "The AI only builds the model: it does not compute forces or check sections. What it proposes stays in the model as ordinary columns, beams and slabs that can be reviewed one by one, and the analysis is done by the same engine as always, the one we compare against published solutions and thousands of automated tests. The engineer still decides and signs."
        },
        {
          "k": "h",
          "t": "Where it stands"
        },
        {
          "k": "p",
          "t": "Stabileo AI is in development and arrives in early 2027 as a paid service; the analysis stays free. We are testing it on real drawings of different buildings: housing, offices, houses and a church."
        },
        {
          "k": "p",
          "t": "In the video the AI's reply was prepared in advance for that same drawing, because the feature is not released yet. Everything else is the application: loading the DXF, the template, the draft over the drawing, the slab meshing and the analysis."
        },
        {
          "k": "p",
          "t": "Besides DXF, we are testing building the structure from floor-plan images and from a conversation. If you would like to try it before it ships, write to us."
        },
        {
          "k": "link",
          "slug": "jaie-2026-talk",
          "t": "The idea behind it, presented at the Argentine Structural Engineering Conference:"
        },
        {
          "k": "link",
          "slug": "the-determinism-boundary",
          "t": "Why an AI agent should not calculate, with a worked case:"
        }
      ]
    },
    "pt": {
      "title": "Stabileo IA: da planta de arquitetura ao modelo estrutural",
      "excerpt": "Uma prévia do assistente com IA que chega no início de 2027: você entrega a planta de arquitetura em DXF, ele propõe a estrutura de concreto e você a revisa, altera e calcula no mesmo programa.",
      "blocks": [
        {
          "k": "p",
          "t": "Modelar um edifício de concreto quase sempre começa do mesmo jeito: carregar a planta de arquitetura, decidir onde vão os pilares, ligá-los com vigas, fechar as lajes, posicionar a escada e o elevador, e só depois calcular. É a etapa que mais demora e a que tem menos decisões de cálculo, e é a que pedimos ao Stabileo IA."
        },
        {
          "k": "video",
          "src": "blog/ai-dxf-building",
          "w": 1040,
          "h": 782,
          "alt": "Gravação do Stabileo PRO: o Stabileo IA é ativado, a planta em DXF de um bloco residencial é carregada, a IA propõe a estrutura de concreto sobre a planta, a proposta é aplicada, revisada em corte por níveis e calculada, com os momentos das lajes em cores.",
          "caption": "O fluxo completo num bloco residencial de térreo e três pavimentos. A resposta da IA foi preparada de antemão; o resto é a aplicação."
        },
        {
          "k": "h",
          "t": "Como funciona"
        },
        {
          "k": "ol",
          "items": [
            "Você abre o Stabileo PRO e ativa o Stabileo IA.",
            "Carrega a planta de arquitetura em DXF. Ela fica como gabarito sob o modelo, lida em metros.",
            "A IA lê a planta e propõe a estrutura: uma malha de pilares, vigas de pilar a pilar, lajes por painel, a escada e o elevador.",
            "Você revisa a proposta sobre a planta. Usa como está ou altera com as ferramentas de sempre.",
            "Calcula. Os resultados saem do mesmo motor que o resto do Stabileo usa."
          ]
        },
        {
          "k": "p",
          "t": "Junto com o modelo, a IA explica o que interpretou. No vídeo, por exemplo, a planta não tem elevador: a IA posiciona um ao lado do corredor comum, diz isso na resposta e sugere movê-lo se o arquiteto tiver outro lugar previsto."
        },
        {
          "k": "table",
          "caption": "O que a IA propõe para o bloco residencial do vídeo.",
          "head": [
            "Elemento",
            "Quantidade"
          ],
          "rows": [
            [
              "Pilares",
              "40"
            ],
            [
              "Vigas",
              "96"
            ],
            [
              "Lajes",
              "142"
            ],
            [
              "Paredes de alvenaria",
              "16"
            ],
            [
              "Escadas",
              "3"
            ]
          ]
        },
        {
          "k": "h",
          "t": "A IA propõe; o solver decide"
        },
        {
          "k": "p",
          "t": "A IA apenas monta o modelo: não calcula esforços nem verifica seções. O que ela propõe fica no modelo como pilares, vigas e lajes comuns, que podem ser revisados um a um, e o cálculo é feito pelo mesmo motor de sempre, o que comparamos com soluções publicadas e milhares de testes automáticos. O engenheiro continua decidindo e assinando."
        },
        {
          "k": "h",
          "t": "O que há hoje"
        },
        {
          "k": "p",
          "t": "O Stabileo IA está em desenvolvimento e chega no início de 2027 como serviço pago; o cálculo continua gratuito. Estamos testando com plantas reais de edifícios diferentes: residenciais, escritórios, casas e uma igreja."
        },
        {
          "k": "p",
          "t": "No vídeo, a resposta da IA foi preparada de antemão sobre essa mesma planta, porque a função ainda não foi publicada. Todo o resto é a aplicação: o carregamento do DXF, o gabarito, o rascunho sobre a planta, a malha das lajes e o cálculo."
        },
        {
          "k": "p",
          "t": "Além do DXF, estamos testando montar a estrutura a partir de imagens das plantas e de uma conversa. Se quiser testar antes do lançamento, escreva para nós."
        },
        {
          "k": "link",
          "slug": "jaie-2026-talk",
          "t": "A ideia por trás, apresentada nas Jornadas Argentinas de Engenharia Estrutural:"
        },
        {
          "k": "link",
          "slug": "the-determinism-boundary",
          "t": "Por que um agente de IA não deve calcular, com um caso resolvido:"
        }
      ]
    }
  }
};
