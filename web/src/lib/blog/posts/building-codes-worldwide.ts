/** The code families and their status follow docs/codes on the code-sources audit (#2678); the tolerances are those of its VERIFICATION.md. Only the CIRSOC codes ship in the app today. */
import type { Post } from '../types';

export const buildingCodesWorldwide: Post = {
  "slug": "building-codes-worldwide",
  "date": "2026-11-28",
  "order": 19,
  "authors": [
    "Bautista Chesta"
  ],
  "tagKeys": [
    "blog.tag.verification",
    "blog.tag.cirsoc"
  ],
  "i18n": {
    "es": {
      "title": "Normas de todo el mundo, verificadas con quienes las usan",
      "excerpt": "Para que Stabileo calcule en otros países hace falta el reglamento de cada uno. Contamos cómo los sumamos, cómo verificamos cada valor y por qué queremos que la verificación final la hagan cátedras e ingenieros de cada país.",
      "blocks": [
        {
          "k": "p",
          "t": "Stabileo genera las cargas y verifica las secciones con el reglamento del proyecto. Hoy ese reglamento es el CIRSOC: cargas permanentes y sobrecargas, viento, nieve, sismo y temperatura, y el dimensionado con el CIRSOC 201 y el 301. Para que un ingeniero de México, de Turquía o de Indonesia pueda usarlo de la misma forma hace falta su norma, y en eso venimos trabajando."
        },
        {
          "k": "h",
          "t": "La mayoría de las normas tienen una madre"
        },
        {
          "k": "p",
          "t": "Antes de escribir código relevamos qué reglamento está vigente en cada país y de dónde viene. La mayoría derivan de unas pocas normas madre: ASCE 7 para cargas, ACI 318 para hormigón, AISC 360 para acero y los Eurocódigos. El CIRSOC 201-2025 sigue al ACI 318-19, el CIRSOC 101 y el 102 siguen al ASCE 7-22 y el CIRSOC 301 sigue al AISC 360."
        },
        {
          "k": "p",
          "t": "Eso ordena el trabajo. Una vez que el motor resuelve la norma madre, cada norma derivada es sobre todo un perfil de datos: los coeficientes, las tablas y los procedimientos que cambian. Donde una norma no dice nada, el programa completa con su madre y avisa de dónde salió cada valor."
        },
        {
          "k": "img",
          "base": "blog/codes-lineage",
          "w": 1600,
          "h": 720,
          "alt": "Diagrama con cinco normas madre a la izquierda (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 a 1998 y EN 1992-1-1) y, a la derecha de cada una, las normas nacionales que derivan de ella con el código del país, entre ellas los CIRSOC argentinos.",
          "caption": "Algunas normas nacionales y la norma madre de la que derivan, total o parcialmente. Las argentinas, en azul."
        },
        {
          "k": "h",
          "t": "Cada valor, con su artículo y tres fuentes"
        },
        {
          "k": "p",
          "t": "Cada coeficiente que usa Stabileo lleva el artículo del que sale y se confirma en tres fuentes, una de ellas el texto oficial o la norma legal que lo pone en vigencia. Cada fórmula tiene un test escrito a partir del texto, con el número de artículo en el nombre. Cuando dos fuentes no coinciden, el valor queda marcado como provisorio hasta resolverlo."
        },
        {
          "k": "p",
          "t": "En esa revisión aparecieron cosas que no esperábamos. Las ediciones 2005 de los CIRSOC 101, 102, 201 y 301 se descargan gratis desde el sitio del INTI. Y varias normas de otros países cambiaron de edición en los últimos dos años, como la de viento de Chile (NCh 432:2025) o el código de la República Dominicana, que en 2026 pasó a seguir al ASCE 7-22."
        },
        {
          "k": "h",
          "t": "Dónde estamos"
        },
        {
          "k": "table",
          "caption": "Las normas de cada familia y su estado.",
          "head": [
            "Familia",
            "Normas",
            "Estado"
          ],
          "rows": [
            [
              "Argentina",
              "CIRSOC 101, 102, 104, 201 y 301, INPRES-CIRSOC 103",
              "En Stabileo hoy"
            ],
            [
              "Estados Unidos",
              "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
              "En desarrollo"
            ],
            [
              "Europa y Reino Unido",
              "EN 1990, 1991, 1992, 1993 y 1998, con los anexos del Reino Unido",
              "En desarrollo"
            ],
            [
              "Turquía",
              "TS 500, TS 498, TBDY 2018",
              "En desarrollo"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Además documentamos lo que rige en el resto de Latinoamérica, Asia, Medio Oriente, África, Canadá y Oceanía: qué norma está vigente, de qué norma madre viene y qué falta para implementarla. Las normas en desarrollo entran a Stabileo a medida que pasan las mismas pruebas que el CIRSOC."
        },
        {
          "k": "h",
          "t": "La verificación la tienen que hacer otros"
        },
        {
          "k": "p",
          "t": "Que una norma esté bien implementada lo tiene que confirmar alguien que no la escribió. Por eso armamos un mismo juego de casos de referencia para todas las normas: una planta de oficinas, el viento sobre un edificio bajo, la nieve sobre una cubierta, un pórtico de hormigón de tres pisos con sismo, una viga y una columna de hormigón, barras de acero y dos uniones."
        },
        {
          "k": "p",
          "t": "Un caso queda verificado cuando lo reproducen dos colaboradores de organizaciones distintas. Un coeficiente o un valor de tabla tiene que coincidir exacto; para el resto, las tolerancias son las de la tabla. Si la diferencia es mayor, buscamos la causa en el dato, en la fórmula, en el ejemplo o en el texto de la norma, en lugar de ampliar la tolerancia."
        },
        {
          "k": "table",
          "caption": "Tolerancias para dar un caso por verificado.",
          "head": [
            "Magnitud",
            "Tolerancia, %"
          ],
          "rows": [
            [
              "Una carga, un esfuerzo o una resistencia",
              "0,5"
            ],
            [
              "Un resultado de toda la estructura",
              "1"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Buscamos sobre todo cátedras universitarias que enseñen la norma de su país, porque tienen ejemplos resueltos y alumnos que pueden repetir los cálculos. También estudios que la usan todos los días y organismos que la redactan. Cada colaboración queda registrada en el test del caso, con la organización como fuente."
        },
        {
          "k": "p",
          "t": "Si enseñás o calculás con alguna de estas normas y querés sumarte, escribinos."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Cómo contrastamos los resultados del solver:"
        },
        {
          "k": "link",
          "slug": "verificacion-flexion-cirsoc-201",
          "t": "Un ejemplo de verificación con el CIRSOC 201:"
        }
      ]
    },
    "en": {
      "title": "Building codes from around the world, verified with the people who use them",
      "excerpt": "For Stabileo to work in other countries it needs each country's building code. This is how we add them, how we check every value, and why we want the final verification done by university chairs and engineers in each country.",
      "blocks": [
        {
          "k": "p",
          "t": "Stabileo generates loads and runs design-code checks with the project's code. Today that code is CIRSOC: dead and live loads, wind, snow, seismic and thermal actions, and member design with CIRSOC 201 and 301. For an engineer in Mexico, Türkiye or Indonesia to use it the same way, Stabileo needs their code, and that is what we have been working on."
        },
        {
          "k": "h",
          "t": "Most codes have a mother code"
        },
        {
          "k": "p",
          "t": "Before writing any code we surveyed which building code is in force in each country and where it comes from. Most derive from a few mother codes: ASCE 7 for loads, ACI 318 for concrete, AISC 360 for steel, and the Eurocodes. CIRSOC 201-2025 follows ACI 318-19, CIRSOC 101 and 102 follow ASCE 7-22, and CIRSOC 301 follows AISC 360."
        },
        {
          "k": "p",
          "t": "That sets the order of the work. Once the engine runs the mother code, each derived code is mostly a profile of data: the factors, tables and procedures that differ. Where a code is silent, the program fills the gap from its mother and says where each value came from."
        },
        {
          "k": "img",
          "base": "blog/codes-lineage",
          "w": 1600,
          "h": 720,
          "alt": "Diagram with five mother codes on the left (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 to 1998 and EN 1992-1-1) and, to the right of each, the national codes derived from it with their country codes, the Argentine CIRSOC codes among them.",
          "caption": "Some national codes and the mother code they derive from, wholly or in part. The Argentine ones are in blue."
        },
        {
          "k": "h",
          "t": "Every value with its clause and three sources"
        },
        {
          "k": "p",
          "t": "Every factor Stabileo uses carries the clause it comes from and is confirmed in three sources, one of them the official text or the legal instrument that puts it in force. Every formula has a test written from the text, with the clause number in its name. When two sources disagree, the value stays marked as provisional until the difference is resolved."
        },
        {
          "k": "p",
          "t": "That review turned up things we did not expect. The 2005 editions of CIRSOC 101, 102, 201 and 301 can be downloaded free from INTI's website. And several codes in other countries changed edition in the last two years, such as Chile's wind code (NCh 432:2025) or the Dominican Republic's code, which in 2026 moved to ASCE 7-22."
        },
        {
          "k": "h",
          "t": "Where we are"
        },
        {
          "k": "table",
          "caption": "The codes in each family and their status.",
          "head": [
            "Family",
            "Codes",
            "Status"
          ],
          "rows": [
            [
              "Argentina",
              "CIRSOC 101, 102, 104, 201 and 301, INPRES-CIRSOC 103",
              "In Stabileo today"
            ],
            [
              "United States",
              "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
              "In development"
            ],
            [
              "Europe and the UK",
              "EN 1990, 1991, 1992, 1993 and 1998, with the UK National Annexes",
              "In development"
            ],
            [
              "Türkiye",
              "TS 500, TS 498, TBDY 2018",
              "In development"
            ]
          ]
        },
        {
          "k": "p",
          "t": "We have also documented what is in force in the rest of Latin America, Asia, the Middle East, Africa, Canada and Oceania: which code applies, which mother code it comes from, and what it would take to implement it. The codes in development join Stabileo as they pass the same tests as CIRSOC."
        },
        {
          "k": "h",
          "t": "The verification has to come from others"
        },
        {
          "k": "p",
          "t": "Whether a code is implemented correctly has to be confirmed by someone who did not write it. So we built one set of reference cases for every code: an office floor, wind on a low-rise building, snow on a roof, a three-storey concrete frame under earthquake, a concrete beam and column, steel members and two joints."
        },
        {
          "k": "p",
          "t": "A case counts as verified when two collaborators from different organisations reproduce it. A factor or a table value has to match exactly; for everything else the tolerances are those in the table. When a difference is larger, we look for its cause in the input, the formula, the worked example or the code text, instead of widening the tolerance."
        },
        {
          "k": "table",
          "caption": "Tolerances for a case to count as verified.",
          "head": [
            "Quantity",
            "Tolerance, %"
          ],
          "rows": [
            [
              "A load, a force or a strength",
              "0.5"
            ],
            [
              "A whole-structure result",
              "1"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Above all we are looking for university chairs that teach their country's code, because they have worked examples and students who can repeat the calculations. Also engineering firms that use it every day, and the bodies that write it. Each collaboration is recorded in the case's test, with the organisation as the source."
        },
        {
          "k": "p",
          "t": "If you teach or design with one of these codes and want to take part, write to us."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "How we check the solver's results:"
        },
        {
          "k": "link",
          "slug": "verificacion-flexion-cirsoc-201",
          "t": "A worked CIRSOC 201 check:"
        }
      ]
    },
    "pt": {
      "title": "Normas de todo o mundo, verificadas com quem as usa",
      "excerpt": "Para o Stabileo calcular em outros países, é preciso a norma de cada um. Contamos como as incorporamos, como verificamos cada valor e por que queremos que a verificação final seja feita por cátedras e engenheiros de cada país.",
      "blocks": [
        {
          "k": "p",
          "t": "O Stabileo gera as cargas e verifica as seções com a norma do projeto. Hoje essa norma é o CIRSOC: cargas permanentes e sobrecargas, vento, neve, sismo e temperatura, e o dimensionamento com o CIRSOC 201 e o 301. Para que um engenheiro do México, da Turquia ou da Indonésia possa usá-lo da mesma forma, é preciso a norma dele, e é nisso que estamos trabalhando."
        },
        {
          "k": "h",
          "t": "A maioria das normas tem uma norma mãe"
        },
        {
          "k": "p",
          "t": "Antes de escrever código, levantamos qual norma está em vigor em cada país e de onde ela vem. A maioria deriva de poucas normas mãe: ASCE 7 para cargas, ACI 318 para concreto, AISC 360 para aço e os Eurocódigos. O CIRSOC 201-2025 segue o ACI 318-19, o CIRSOC 101 e o 102 seguem o ASCE 7-22 e o CIRSOC 301 segue o AISC 360."
        },
        {
          "k": "p",
          "t": "Isso organiza o trabalho. Quando o motor já resolve a norma mãe, cada norma derivada é principalmente um perfil de dados: os coeficientes, as tabelas e os procedimentos que mudam. Onde uma norma não diz nada, o programa completa com a norma mãe e informa de onde saiu cada valor."
        },
        {
          "k": "img",
          "base": "blog/codes-lineage",
          "w": 1600,
          "h": 720,
          "alt": "Diagrama com cinco normas mãe à esquerda (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 a 1998 e EN 1992-1-1) e, à direita de cada uma, as normas nacionais que derivam dela com o código do país, entre elas os CIRSOC argentinos.",
          "caption": "Algumas normas nacionais e a norma mãe da qual derivam, total ou parcialmente. As argentinas, em azul."
        },
        {
          "k": "h",
          "t": "Cada valor com seu artigo e três fontes"
        },
        {
          "k": "p",
          "t": "Cada coeficiente que o Stabileo usa traz o artigo de onde vem e é confirmado em três fontes, uma delas o texto oficial ou o ato legal que o coloca em vigor. Cada fórmula tem um teste escrito a partir do texto, com o número do artigo no nome. Quando duas fontes não coincidem, o valor fica marcado como provisório até que a diferença seja resolvida."
        },
        {
          "k": "p",
          "t": "Essa revisão trouxe coisas que não esperávamos. As edições 2005 dos CIRSOC 101, 102, 201 e 301 podem ser baixadas gratuitamente no site do INTI. E várias normas de outros países mudaram de edição nos últimos dois anos, como a de vento do Chile (NCh 432:2025) ou o código da República Dominicana, que em 2026 passou a seguir o ASCE 7-22."
        },
        {
          "k": "h",
          "t": "Onde estamos"
        },
        {
          "k": "table",
          "caption": "As normas de cada família e sua situação.",
          "head": [
            "Família",
            "Normas",
            "Situação"
          ],
          "rows": [
            [
              "Argentina",
              "CIRSOC 101, 102, 104, 201 e 301, INPRES-CIRSOC 103",
              "No Stabileo hoje"
            ],
            [
              "Estados Unidos",
              "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
              "Em desenvolvimento"
            ],
            [
              "Europa e Reino Unido",
              "EN 1990, 1991, 1992, 1993 e 1998, com os anexos do Reino Unido",
              "Em desenvolvimento"
            ],
            [
              "Turquia",
              "TS 500, TS 498, TBDY 2018",
              "Em desenvolvimento"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Também documentamos o que vigora no resto da América Latina, na Ásia, no Oriente Médio, na África, no Canadá e na Oceania: qual norma está em vigor, de qual norma mãe ela vem e o que falta para implementá-la. As normas em desenvolvimento entram no Stabileo à medida que passam pelos mesmos testes que o CIRSOC."
        },
        {
          "k": "h",
          "t": "A verificação precisa ser feita por outros"
        },
        {
          "k": "p",
          "t": "Que uma norma está bem implementada precisa ser confirmado por alguém que não a escreveu. Por isso montamos um mesmo conjunto de casos de referência para todas as normas: um pavimento de escritórios, o vento sobre um edifício baixo, a neve sobre uma cobertura, um pórtico de concreto de três pavimentos com sismo, uma viga e um pilar de concreto, barras de aço e duas ligações."
        },
        {
          "k": "p",
          "t": "Um caso fica verificado quando dois colaboradores de organizações diferentes o reproduzem. Um coeficiente ou um valor de tabela precisa coincidir exatamente; para o resto, as tolerâncias são as da tabela. Se a diferença for maior, buscamos a causa no dado, na fórmula, no exemplo ou no texto da norma, em vez de ampliar a tolerância."
        },
        {
          "k": "table",
          "caption": "Tolerâncias para considerar um caso verificado.",
          "head": [
            "Grandeza",
            "Tolerância, %"
          ],
          "rows": [
            [
              "Uma carga, um esforço ou uma resistência",
              "0,5"
            ],
            [
              "Um resultado da estrutura inteira",
              "1"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Procuramos sobretudo cátedras universitárias que ensinem a norma do seu país, porque têm exemplos resolvidos e alunos que podem repetir os cálculos. Também escritórios que a usam todos os dias e os órgãos que a redigem. Cada colaboração fica registrada no teste do caso, com a organização como fonte."
        },
        {
          "k": "p",
          "t": "Se você ensina ou calcula com alguma dessas normas e quer participar, escreva para nós."
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Como conferimos os resultados do solver:"
        },
        {
          "k": "link",
          "slug": "verificacion-flexion-cirsoc-201",
          "t": "Um exemplo de verificação com o CIRSOC 201:"
        }
      ]
    }
  }
};
