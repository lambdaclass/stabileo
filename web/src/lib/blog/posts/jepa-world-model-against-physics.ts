import type { Post } from '../types';

export const jepaWorldModelAgainstPhysics: Post = {
  slug: 'jepa-world-model-against-physics',
  date: '2026-12-30',
  order: 25,
  authors: ['Federico Carrone'],
  tagKeys: ['blog.tag.research', 'blog.tag.ai'],
  i18n: {
    en: {
      "title": "A JEPA world model doesn't beat physics when checks are cheap and exact",
      "excerpt": "We trained a JEPA world model to help design steel roof trusses. A simple physics estimate and a fast solver did as well or better. What we tested, what did work, and where learning may still help.",
      "blocks": [
        {
          "k": "p",
          "t": "JEPA (joint embedding predictive architecture) trains a network to predict an internal representation of what comes next, rather than every detail of it. We asked whether a model trained this way could help a program design lighter steel roofs. In our tests it did not beat simple physics. We have archived the research, and none of its code is in Stabileo."
        },
        {
          "k": "img",
          "base": "blog/jepa-design-path",
          "w": 1600,
          "h": 1000,
          "alt": "Line chart of the installed steel, in kilograms, after each of 16 edits to a pair of roof trusses. It starts at 9,031 kg, peaks at 9,417 kg at edit 6 and ends at 8,847 kg.",
          "caption": "One recorded design path: installed steel (kg) after each edit. It has to get heavier before it gets lighter. Synthetic loads."
        },
        {
          "k": "h",
          "t": "The question"
        },
        {
          "k": "p",
          "t": "A design search tries many small changes to a structure: a thicker tube, one brace less. Each change has to be checked. If a learned model can predict the result, the search can spend its checks on the best candidates. That only pays if the prediction is better than what simple physics already gives, or if a check is expensive."
        },
        {
          "k": "h",
          "t": "How we tested it"
        },
        {
          "k": "ul",
          "items": [
            "The structures were synthetic steel roofs made of paired trusses, with generated loads.",
            "The JEPA model learned to correct a physics estimate. We compared it with that estimate alone, and with the same correction trained directly on the error, without JEPA.",
            "The test roofs were kept out of training.",
            "Stabileo's Rust solver recalculated the selected designs independently."
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
          "label": "Archived research",
          "t": "The code, data and results are archived at a tag and are not maintained:"
        },
        {
          "k": "h",
          "t": "The forecasts barely improved"
        },
        {
          "k": "p",
          "t": "A false pass is the dangerous error: the forecast says a design passes and the solver says it fails. Over 653,280 combinations of changes, JEPA cut false passes from 7,101 to 6,924. The same correction trained directly cut them to 6,907. Both also rejected a few more designs that pass."
        },
        {
          "k": "table",
          "caption": "Wrong forecasts over 653,280 combinations",
          "head": [
            "Forecast",
            "False passes",
            "False rejections"
          ],
          "rows": [
            [
              "Physics only",
              "7,101",
              "1,743"
            ],
            [
              "Physics + direct correction",
              "6,907",
              "1,779"
            ],
            [
              "Physics + JEPA correction",
              "6,924",
              "1,831"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
          "label": "Hybrid study",
          "t": "The full comparison, with its controls:"
        },
        {
          "k": "h",
          "t": "Smarter searches did not help either"
        },
        {
          "k": "p",
          "t": "On 96 new roofs we gave each method 32 checks. Two searches used the same JEPA forecasts: a tree search (PUCT, the kind AlphaZero uses) and a best-first search, which always takes the most promising candidate. The tree won 1 time, tied 75 and lost 20. Best-first saved 789.02 kg of purchased steel on average with JEPA forecasts, and 789.44 kg with physics alone."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
          "label": "Tree and best-first results",
          "t": "The 96 roofs, method by method:"
        },
        {
          "k": "p",
          "t": "In another study, on 96 pairs of trusses, the search moved one brace at a time. That planner learned a policy and did not use JEPA. A simple rule saved slightly more steel than it did: start at the end with the larger diagonal tube. We found the rule by looking at what the learned policy did."
        },
        {
          "k": "table",
          "caption": "Average installed steel saved per pair, with 48 checks",
          "head": [
            "Method",
            "Saved (kg)"
          ],
          "rows": [
            [
              "Simple rule",
              "57.95"
            ],
            [
              "Learned planner",
              "56.66"
            ],
            [
              "Learned tree search",
              "48.26"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
          "label": "Brace study",
          "t": "How the braces move, and what each search cost:"
        },
        {
          "k": "h",
          "t": "What did work"
        },
        {
          "k": "p",
          "t": "Letting a design get heavier first. In 42 of the 43 truss pairs that could be improved, every passing route to a lighter design first added steel. This holds for our one-bar moves and our sizing procedure."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
          "label": "Heavier first, lighter later",
          "t": "The routes and their peaks:"
        },
        {
          "k": "p",
          "t": "An exact search in a good order. On a 30 m shed we sorted 33 bracing layouts by weight and tested uplift first. The search found the same lightest layout as checking them all, with 6 solves instead of 66. The median time fell from 1,356 ms to 97 ms. It uses no neural network."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
          "label": "Shed bracing search",
          "t": "The layouts and the timing:"
        },
        {
          "k": "p",
          "t": "Buying steel for many roofs together. Sharing 12 m tubes across 1,000 roofs cut the order by 239.9 t compared with separate orders, and groups of 16 roofs kept 74% of that saving. The margin matters. In this run, resizing the designs for 5% more load raised the shared order to 10,088.9 t, against 10,089.6 t for the original separate orders. That used up almost all of the saving."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
          "label": "Shared orders study",
          "t": "The orders by group size, and the 5% test:"
        },
        {
          "k": "p",
          "t": "Learning near buckling. In a later study, a different network corrected a stronger physics model. It is not a JEPA. On roofs near buckling it cut wrong pass or fail forecasts from 1.388% to 0.427%. With 12 full checks per roof, that did not make the designs measurably lighter. Our later analysis suggests that the checks themselves repair the forecasts."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
          "label": "Edit sequences and buckling",
          "t": "Both results, with their intervals:"
        },
        {
          "k": "h",
          "t": "Limits"
        },
        {
          "k": "ul",
          "items": [
            "The trusses use ideal pin joints, and most members carry only axial force.",
            "The analysis is linear. It includes a linear buckling factor, but no nonlinear response.",
            "No design was checked against a building code. Connections and construction stages are left out.",
            "Roofs and loads are synthetic. The results belong to these generators and these numbers of checks."
          ]
        },
        {
          "k": "note",
          "t": "These designs are research examples. Do not use them for fabrication or construction."
        },
        {
          "k": "h",
          "t": "Where a model like this may help"
        },
        {
          "k": "p",
          "t": "A static check of these roofs takes milliseconds and is exact for the model, so a forecast has little to save. We think learning has a better chance where a check is slow or the real structure is uncertain. We have not tested these cases:"
        },
        {
          "k": "ul",
          "items": [
            "Nonlinear and seismic time-history analysis, where every run is slow.",
            "Structural health monitoring, where sensors give plenty of data and few examples of damage."
          ]
        },
        {
          "k": "p",
          "t": "The bracing search and the shared cutting may come back as Stabileo features, rebuilt on the Rust engine with code checks. Until then they stay in the archive."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "How we check the solver's results:"
        }
      ]
    },
    es: {
      "title": "Un modelo de mundo JEPA no le gana a la física cuando verificar es barato y exacto",
      "excerpt": "Entrenamos un modelo de mundo JEPA para ayudar a diseñar cerchas de acero para cubiertas. Una estimación física simple y un solver rápido dieron resultados iguales o mejores. Qué probamos, qué funcionó y dónde el aprendizaje todavía puede ayudar.",
      "blocks": [
        {
          "k": "p",
          "t": "JEPA (joint embedding predictive architecture) entrena una red para predecir una representación interna de lo que sigue, en lugar de todos sus detalles. Quisimos saber si un modelo entrenado así podía ayudar a un programa a diseñar cubiertas de acero más livianas. En nuestras pruebas no le ganó a la física simple. Archivamos la investigación, y nada de su código está en Stabileo."
        },
        {
          "k": "img",
          "base": "blog/jepa-design-path",
          "w": 1600,
          "h": 1000,
          "alt": "Gráfico de línea del acero instalado, en kilogramos, después de cada uno de 16 cambios en un par de cerchas de cubierta. Empieza en 9.031 kg, llega a un máximo de 9.417 kg en el cambio 6 y termina en 8.847 kg.",
          "caption": "Un recorrido de diseño registrado: acero instalado (kg) después de cada cambio. Tiene que volverse más pesado antes de ser más liviano. Cargas sintéticas."
        },
        {
          "k": "h",
          "t": "La pregunta"
        },
        {
          "k": "p",
          "t": "Una búsqueda de diseño prueba muchos cambios chicos en una estructura: un tubo más grueso, una riostra menos. Cada cambio hay que verificarlo. Si un modelo entrenado puede predecir el resultado, la búsqueda puede gastar sus verificaciones en los mejores candidatos. Eso solo conviene si la predicción es mejor que la que ya da la física simple, o si verificar es caro."
        },
        {
          "k": "h",
          "t": "Cómo lo probamos"
        },
        {
          "k": "ul",
          "items": [
            "Las estructuras eran cubiertas de acero sintéticas, formadas por pares de cerchas, con cargas generadas.",
            "El modelo JEPA aprendió a corregir una estimación física. Lo comparamos con esa estimación sola y con la misma corrección entrenada directamente sobre el error, sin JEPA.",
            "Las cubiertas de prueba quedaron fuera del entrenamiento.",
            "El solver en Rust de Stabileo recalculó los diseños elegidos de forma independiente."
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
          "label": "Investigación archivada",
          "t": "El código, los datos y los resultados están archivados en una etiqueta y no se mantienen:"
        },
        {
          "k": "h",
          "t": "Las predicciones casi no mejoraron"
        },
        {
          "k": "p",
          "t": "Un falso aprobado es el error peligroso: la predicción dice que el diseño cumple y el solver dice que falla. Sobre 653.280 combinaciones de cambios, JEPA redujo los falsos aprobados de 7.101 a 6.924. La misma corrección entrenada directamente los redujo a 6.907. Las dos también rechazaron algunos diseños más que sí cumplen."
        },
        {
          "k": "table",
          "caption": "Predicciones erróneas sobre 653.280 combinaciones",
          "head": [
            "Predicción",
            "Falsos aprobados",
            "Falsos rechazos"
          ],
          "rows": [
            [
              "Solo física",
              "7.101",
              "1.743"
            ],
            [
              "Física + corrección directa",
              "6.907",
              "1.779"
            ],
            [
              "Física + corrección JEPA",
              "6.924",
              "1.831"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
          "label": "Estudio híbrido",
          "t": "La comparación completa, con sus controles:"
        },
        {
          "k": "h",
          "t": "Las búsquedas más elaboradas tampoco ayudaron"
        },
        {
          "k": "p",
          "t": "En 96 cubiertas nuevas le dimos 32 verificaciones a cada método. Dos búsquedas usaron las mismas predicciones de JEPA: una búsqueda en árbol (PUCT, del tipo que usa AlphaZero) y una búsqueda por el mejor primero, que siempre toma el candidato más prometedor. El árbol ganó 1 vez, empató 75 y perdió 20. La búsqueda por el mejor primero ahorró en promedio 789,02 kg de acero comprado con las predicciones de JEPA, y 789,44 kg solo con la física."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
          "label": "Resultados del árbol y del mejor primero",
          "t": "Las 96 cubiertas, método por método:"
        },
        {
          "k": "p",
          "t": "En otro estudio, sobre 96 pares de cerchas, la búsqueda movía una riostra por vez. Ese planificador aprendió una política y no usaba JEPA. Una regla simple ahorró un poco más de acero que él: empezar por el extremo con el tubo diagonal más grande. Encontramos la regla mirando lo que hacía la política aprendida."
        },
        {
          "k": "table",
          "caption": "Acero instalado ahorrado en promedio por par, con 48 verificaciones",
          "head": [
            "Método",
            "Ahorro (kg)"
          ],
          "rows": [
            [
              "Regla simple",
              "57,95"
            ],
            [
              "Planificador entrenado",
              "56,66"
            ],
            [
              "Búsqueda en árbol entrenada",
              "48,26"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
          "label": "Estudio de riostras",
          "t": "Cómo se mueven las riostras y cuánto costó cada búsqueda:"
        },
        {
          "k": "h",
          "t": "Qué sí funcionó"
        },
        {
          "k": "p",
          "t": "Dejar que un diseño primero se vuelva más pesado. En 42 de los 43 pares de cerchas que se podían mejorar, todo camino que cumplía y llevaba a un diseño más liviano empezaba por agregar acero. Esto vale para nuestros cambios de una barra por vez y nuestro procedimiento de dimensionamiento."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
          "label": "Primero más pesado, después más liviano",
          "t": "Los caminos y sus máximos:"
        },
        {
          "k": "p",
          "t": "Una búsqueda exacta en un buen orden. En un galpón de 30 m ordenamos 33 disposiciones de riostras por peso y probamos primero la succión. La búsqueda encontró la misma disposición más liviana que al verificarlas todas, con 6 resoluciones en lugar de 66. La mediana del tiempo bajó de 1.356 ms a 97 ms. No usa ninguna red neuronal."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
          "label": "Búsqueda de riostras del galpón",
          "t": "Las disposiciones y los tiempos:"
        },
        {
          "k": "p",
          "t": "Comprar el acero de muchas cubiertas juntas. Compartir tubos de 12 m entre 1.000 cubiertas redujo el pedido en 239,9 t frente a pedidos separados, y los grupos de 16 cubiertas conservaron el 74 % de ese ahorro. El margen importa. En esta corrida, redimensionar los diseños para un 5 % más de carga llevó el pedido compartido a 10.088,9 t, contra 10.089,6 t de los pedidos separados originales. Eso consumió casi todo el ahorro."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
          "label": "Estudio de pedidos compartidos",
          "t": "Los pedidos por tamaño de grupo y la prueba del 5 %:"
        },
        {
          "k": "p",
          "t": "Aprender cerca del pandeo. En un estudio posterior, otra red corrigió un modelo físico más fuerte. No es un JEPA. En cubiertas cerca del pandeo redujo las predicciones erróneas de si cumple o no del 1,388 % al 0,427 %. Con 12 verificaciones completas por cubierta, eso no hizo los diseños mediblemente más livianos. Nuestro análisis posterior sugiere que las propias verificaciones corrigen las predicciones."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
          "label": "Secuencias de cambios y pandeo",
          "t": "Los dos resultados, con sus intervalos:"
        },
        {
          "k": "h",
          "t": "Límites"
        },
        {
          "k": "ul",
          "items": [
            "Las cerchas usan articulaciones ideales, y la mayoría de las barras solo lleva esfuerzo axial.",
            "El análisis es lineal. Incluye un factor de pandeo lineal, pero no la respuesta no lineal.",
            "Ningún diseño se verificó contra un reglamento. Quedan afuera las uniones y las etapas de construcción.",
            "Las cubiertas y las cargas son sintéticas. Los resultados valen para estos generadores y estas cantidades de verificaciones."
          ]
        },
        {
          "k": "note",
          "t": "Estos diseños son ejemplos de investigación. No los uses para fabricar ni para construir."
        },
        {
          "k": "h",
          "t": "Dónde puede ayudar un modelo así"
        },
        {
          "k": "p",
          "t": "Una verificación estática de estas cubiertas tarda milisegundos y es exacta para el modelo, así que una predicción tiene poco que ahorrar. Creemos que el aprendizaje tiene más posibilidades donde verificar es lento o la estructura real es incierta. No probamos estos casos:"
        },
        {
          "k": "ul",
          "items": [
            "Análisis no lineal y sísmico en el tiempo, donde cada corrida es lenta.",
            "Monitoreo de la salud estructural, donde los sensores dan muchos datos y pocos ejemplos de daño."
          ]
        },
        {
          "k": "p",
          "t": "La búsqueda de riostras y los cortes compartidos pueden volver como funciones de Stabileo, rehechas sobre el motor en Rust y con verificación de reglamento. Hasta entonces quedan en el archivo."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Cómo verificamos los resultados del solver:"
        }
      ]
    },
    pt: {
      "title": "Um modelo de mundo JEPA não supera a física quando verificar é barato e exato",
      "excerpt": "Treinamos um modelo de mundo JEPA para ajudar a projetar treliças de aço para coberturas. Uma estimativa física simples e um solver rápido foram iguais ou melhores. O que testamos, o que funcionou e onde o aprendizado ainda pode ajudar.",
      "blocks": [
        {
          "k": "p",
          "t": "JEPA (joint embedding predictive architecture) treina uma rede para prever uma representação interna do que vem a seguir, em vez de todos os seus detalhes. Perguntamos se um modelo treinado assim poderia ajudar um programa a projetar coberturas de aço mais leves. Em nossos testes, ele não superou a física simples. Arquivamos a pesquisa, e nada do seu código está no Stabileo."
        },
        {
          "k": "img",
          "base": "blog/jepa-design-path",
          "w": 1600,
          "h": 1000,
          "alt": "Gráfico de linha do aço instalado, em quilogramas, depois de cada uma de 16 mudanças em um par de treliças de cobertura. Começa em 9.031 kg, chega ao máximo de 9.417 kg na mudança 6 e termina em 8.847 kg.",
          "caption": "Um percurso de projeto registrado: aço instalado (kg) depois de cada mudança. Ele precisa ficar mais pesado antes de ficar mais leve. Cargas sintéticas."
        },
        {
          "k": "h",
          "t": "A pergunta"
        },
        {
          "k": "p",
          "t": "Uma busca de projeto testa muitas mudanças pequenas em uma estrutura: um tubo mais grosso, um contraventamento a menos. Cada mudança precisa ser verificada. Se um modelo treinado consegue prever o resultado, a busca pode gastar suas verificações nos melhores candidatos. Isso só compensa se a previsão for melhor do que a que a física simples já dá, ou se verificar for caro."
        },
        {
          "k": "h",
          "t": "Como testamos"
        },
        {
          "k": "ul",
          "items": [
            "As estruturas eram coberturas de aço sintéticas, formadas por pares de treliças, com cargas geradas.",
            "O modelo JEPA aprendeu a corrigir uma estimativa física. Comparamos o modelo com essa estimativa sozinha e com a mesma correção treinada diretamente sobre o erro, sem JEPA.",
            "As coberturas de teste ficaram fora do treinamento.",
            "O solver em Rust do Stabileo recalculou os projetos escolhidos de forma independente."
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
          "label": "Pesquisa arquivada",
          "t": "O código, os dados e os resultados estão arquivados em uma tag e não são mantidos:"
        },
        {
          "k": "h",
          "t": "As previsões quase não melhoraram"
        },
        {
          "k": "p",
          "t": "Um falso aprovado é o erro perigoso: a previsão diz que o projeto atende e o solver diz que falha. Em 653.280 combinações de mudanças, o JEPA reduziu os falsos aprovados de 7.101 para 6.924. A mesma correção treinada diretamente os reduziu para 6.907. As duas também rejeitaram alguns projetos a mais que atendem."
        },
        {
          "k": "table",
          "caption": "Previsões erradas em 653.280 combinações",
          "head": [
            "Previsão",
            "Falsos aprovados",
            "Falsas rejeições"
          ],
          "rows": [
            [
              "Só física",
              "7.101",
              "1.743"
            ],
            [
              "Física + correção direta",
              "6.907",
              "1.779"
            ],
            [
              "Física + correção JEPA",
              "6.924",
              "1.831"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
          "label": "Estudo híbrido",
          "t": "A comparação completa, com seus controles:"
        },
        {
          "k": "h",
          "t": "Buscas mais elaboradas também não ajudaram"
        },
        {
          "k": "p",
          "t": "Em 96 coberturas novas, demos 32 verificações a cada método. Duas buscas usaram as mesmas previsões do JEPA: uma busca em árvore (PUCT, do tipo usado pelo AlphaZero) e uma busca pelo melhor primeiro, que sempre pega o candidato mais promissor. A árvore ganhou 1 vez, empatou 75 e perdeu 20. A busca pelo melhor primeiro economizou em média 789,02 kg de aço comprado com as previsões do JEPA, e 789,44 kg só com a física."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
          "label": "Resultados da árvore e do melhor primeiro",
          "t": "As 96 coberturas, método por método:"
        },
        {
          "k": "p",
          "t": "Em outro estudo, com 96 pares de treliças, a busca movia um contraventamento por vez. Esse planejador aprendeu uma política e não usava JEPA. Uma regra simples economizou um pouco mais de aço que ele: começar pela extremidade com o maior tubo diagonal. Encontramos a regra observando o que a política aprendida fazia."
        },
        {
          "k": "table",
          "caption": "Aço instalado economizado em média por par, com 48 verificações",
          "head": [
            "Método",
            "Economia (kg)"
          ],
          "rows": [
            [
              "Regra simples",
              "57,95"
            ],
            [
              "Planejador treinado",
              "56,66"
            ],
            [
              "Busca em árvore treinada",
              "48,26"
            ]
          ]
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
          "label": "Estudo de contraventamentos",
          "t": "Como os contraventamentos se movem e quanto custou cada busca:"
        },
        {
          "k": "h",
          "t": "O que funcionou"
        },
        {
          "k": "p",
          "t": "Deixar o projeto ficar mais pesado primeiro. Em 42 dos 43 pares de treliças que podiam ser melhorados, todo caminho que atendia e levava a um projeto mais leve começava acrescentando aço. Isso vale para nossas mudanças de uma barra por vez e nosso procedimento de dimensionamento."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
          "label": "Primeiro mais pesado, depois mais leve",
          "t": "Os caminhos e seus picos:"
        },
        {
          "k": "p",
          "t": "Uma busca exata em uma boa ordem. Em um galpão de 30 m, ordenamos 33 arranjos de contraventamento por peso e testamos primeiro a sucção. A busca encontrou o mesmo arranjo mais leve que a verificação de todos, com 6 resoluções em vez de 66. O tempo mediano caiu de 1.356 ms para 97 ms. Ela não usa rede neural."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
          "label": "Busca de contraventamento do galpão",
          "t": "Os arranjos e os tempos:"
        },
        {
          "k": "p",
          "t": "Comprar o aço de muitas coberturas em conjunto. Compartilhar tubos de 12 m entre 1.000 coberturas reduziu o pedido em 239,9 t em relação a pedidos separados, e grupos de 16 coberturas mantiveram 74 % dessa economia. A margem importa. Nesta execução, redimensionar os projetos para 5 % a mais de carga levou o pedido compartilhado a 10.088,9 t, contra 10.089,6 t dos pedidos separados originais. Isso consumiu quase toda a economia."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
          "label": "Estudo de pedidos compartilhados",
          "t": "Os pedidos por tamanho de grupo e o teste de 5 %:"
        },
        {
          "k": "p",
          "t": "Aprender perto da flambagem. Em um estudo posterior, outra rede corrigiu um modelo físico mais forte. Ela não é um JEPA. Em coberturas perto da flambagem, reduziu as previsões erradas de atende ou não atende de 1,388 % para 0,427 %. Com 12 verificações completas por cobertura, isso não deixou os projetos mensuravelmente mais leves. Nossa análise posterior sugere que as próprias verificações corrigem as previsões."
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
          "label": "Sequências de mudanças e flambagem",
          "t": "Os dois resultados, com seus intervalos:"
        },
        {
          "k": "h",
          "t": "Limites"
        },
        {
          "k": "ul",
          "items": [
            "As treliças usam articulações ideais, e a maioria das barras só recebe esforço axial.",
            "A análise é linear. Inclui um fator de flambagem linear, mas não a resposta não linear.",
            "Nenhum projeto foi verificado por uma norma. As ligações e as etapas de construção ficaram de fora.",
            "As coberturas e as cargas são sintéticas. Os resultados valem para estes geradores e estas quantidades de verificações."
          ]
        },
        {
          "k": "note",
          "t": "Estes projetos são exemplos de pesquisa. Não os use para fabricação nem para construção."
        },
        {
          "k": "h",
          "t": "Onde um modelo assim pode ajudar"
        },
        {
          "k": "p",
          "t": "Uma verificação estática destas coberturas leva milissegundos e é exata para o modelo, então uma previsão tem pouco a economizar. Achamos que o aprendizado tem mais chance onde verificar é lento ou a estrutura real é incerta. Não testamos estes casos:"
        },
        {
          "k": "ul",
          "items": [
            "Análise não linear e sísmica no tempo, em que cada execução é lenta.",
            "Monitoramento da saúde estrutural, em que os sensores dão muitos dados e poucos exemplos de dano."
          ]
        },
        {
          "k": "p",
          "t": "A busca de contraventamento e os cortes compartilhados podem voltar como recursos do Stabileo, refeitos sobre o motor em Rust e com verificação por norma. Até lá, ficam no arquivo."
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
