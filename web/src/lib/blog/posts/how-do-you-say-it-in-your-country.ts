import type { Post } from '../types';

export const howDoYouSayItInYourCountry: Post = {
  "slug": "how-do-you-say-it-in-your-country",
  "date": "2026-12-05",
  "order": 23,
  "authors": [
    "Bautista Chesta"
  ],
  "tagKeys": [
    "blog.tag.tools"
  ],
  "i18n": {
    "en": {
      "title": "How do you say it in your country? Regional variants in Stabileo",
      "excerpt": "Concrete is hormigón in Buenos Aires and concreto in Lima. Stabileo now lets you pick your country's variant next to the language, and publishes the glossary behind it, built from each country's official documents.",
      "blocks": [
        {
          "k": "p",
          "t": "Stabileo speaks sixteen languages, but a language is not spoken the same way everywhere. A drawing from Buenos Aires says hormigón, platea and columna; one from Lima says concreto, losa de cimentación and columna; one from Madrid says hormigón, losa de cimentación and pilar. An engineer in London writes storey and centre, one in Chicago story and center. From this version you can choose the variant of your country, and the program names things the way they are named there."
        },
        {
          "k": "img",
          "base": "language-variant-settings",
          "w": 1600,
          "h": 942,
          "alt": "Stabileo settings panel: in the General section, the language selector shows Español and, to its right, the variant selector is open with seven countries, each with its flag: Argentina (default), Uruguay, Chile, Peru, Colombia, Mexico and Spain.",
          "caption": "The variant selector sits to the right of the language, in Settings and in the top bar. It only appears for languages that have variants.",
          "cutout": true
        },
        {
          "k": "h",
          "t": "How to choose it"
        },
        {
          "k": "ul",
          "items": [
            "Open Settings, General section. To the right of the language there is a second selector with the countries of that language, each with its flag. The same selector sits next to the language in the top bar.",
            "Spanish has seven variants: Argentina, which is the default, Uruguay, Chile, Peru, Colombia, Mexico and Spain. English has five: the United States, the default, the United Kingdom, Canada, India and Australia. Portuguese has two: Brazil, the default, and Portugal.",
            "What changes is the name of things: hormigón or concreto, platea or losa de cimentación, British or American spelling, ficheiro or arquivo. Numbers, units, design codes and results stay the same.",
            "The choice is remembered for each language. If you have never made one, Stabileo starts with the country your browser asks for and, if that country is not on the list, with the default variant."
          ]
        },
        {
          "k": "h",
          "t": "The glossary between countries"
        },
        {
          "k": "glossary",
          "t": "Choose a language to see, concept by concept, the term each country uses. The highlighted term is the one that differs from what most countries say; below it, other terms in use.",
          "main": "Main differences",
          "secondary": "Secondary differences",
          "concept": "Concept",
          "sources": "Sources by country",
          "words": "words counted",
          "suggest": "Suggest a term for your country",
          "codes": "code",
          "site": "site document"
        },
        {
          "k": "note",
          "t": "A dash means that the documents gathered so far use none of the candidates. It does not mean the concept has no name there: those are the places where we need help."
        },
        {
          "k": "h",
          "t": "How we built it"
        },
        {
          "k": "p",
          "t": "For each country we gathered official documents in two layers: first the design codes, whose terms are the ones required on drawings and calculation reports; then public specifications, tender documents and price lists, where the everyday site vocabulary appears that codes do not use. We extracted the text and counted every candidate term per country, in occurrences per 100,000 words. A term wins in a country when it dominates its official sources and no secondary source contradicts it."
        },
        {
          "k": "table",
          "caption": "Documents counted so far",
          "head": [
            "Language",
            "Countries",
            "Documents",
            "Words"
          ],
          "rows": [
            [
              "Spanish",
              "7",
              "31",
              "1,869,528"
            ],
            [
              "English",
              "5",
              "8",
              "388,018"
            ],
            [
              "Portuguese",
              "2",
              "8",
              "155,474"
            ],
            [
              "French",
              "3",
              "4",
              "123,225"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Words that change meaning"
        },
        {
          "k": "ul",
          "items": [
            "Zuncho is the spiral reinforcement in the Argentine CIRSOC and the bond beam of a masonry wall in Spain.",
            "Solera is the curb in Chile, the bond beam in Peru and the slab on grade in Spain.",
            "First floor is the floor at street level in the United States and Canada, and the one above it in the United Kingdom.",
            "In French, the documents from France, Senegal and Burkina Faso share almost all of their technical vocabulary, so for now the app keeps a single French. The differences lie in a few site words, such as the concrete block or the gutter."
          ]
        },
        {
          "k": "h",
          "t": "What is missing, and how to help"
        },
        {
          "k": "p",
          "t": "Some countries are still thinly covered. Uruguay has no freely available design code, so its terms come from site documents; Peru relies on the 2019 drafts of its codes; Mexico still lacks its concrete code; and there are no documents yet from Quebec or from Portuguese-speaking Africa. Trades and tools, such as the mason, the foreman or the steel fixer, barely appear in official documents."
        },
        {
          "k": "p",
          "t": "If your country says it differently, use the button under the glossary. Each suggestion is checked against at least two independent sources before it reaches the app, and the glossary is updated with every version."
        },
        {
          "k": "link",
          "slug": "building-codes-worldwide",
          "t": "How Stabileo handles the design codes of each country:"
        }
      ]
    },
    "es": {
      "title": "¿Cómo se dice en tu país? Variantes regionales en Stabileo",
      "excerpt": "En Buenos Aires se dice hormigón y en Lima, concreto. Stabileo ya te deja elegir la variante de tu país al lado del idioma, y publica el glosario que la respalda, armado con documentos oficiales de cada país.",
      "blocks": [
        {
          "k": "p",
          "t": "Stabileo habla dieciséis idiomas, pero un idioma no se habla igual en todos lados. Un plano de Buenos Aires dice hormigón, platea y columna; uno de Lima, concreto, losa de cimentación y columna; uno de Madrid, hormigón, losa de cimentación y pilar. Un ingeniero de Londres escribe storey y centre, y uno de Chicago, story y center. Desde esta versión podés elegir la variante de tu país, y el programa nombra las cosas como se nombran ahí."
        },
        {
          "k": "img",
          "base": "language-variant-settings",
          "w": 1600,
          "h": 942,
          "alt": "Panel de configuración de Stabileo: en la sección General, el selector de idioma muestra Español y, a su derecha, el selector de variante está abierto con siete países, cada uno con su bandera: Argentina (predeterminada), Uruguay, Chile, Perú, Colombia, México y España.",
          "caption": "El selector de variante está a la derecha del idioma, en la configuración y en la barra superior. Sólo aparece en los idiomas que tienen variantes.",
          "cutout": true
        },
        {
          "k": "h",
          "t": "Cómo se elige"
        },
        {
          "k": "ul",
          "items": [
            "Abrí la configuración, sección General. A la derecha del idioma hay un segundo selector con los países de ese idioma, cada uno con su bandera. El mismo selector está junto al idioma en la barra superior.",
            "El español tiene siete variantes: Argentina, que es la predeterminada, Uruguay, Chile, Perú, Colombia, México y España. El inglés tiene cinco: Estados Unidos, la predeterminada, Reino Unido, Canadá, India y Australia. El portugués tiene dos: Brasil, la predeterminada, y Portugal.",
            "Lo que cambia es el nombre de las cosas: hormigón o concreto, platea o losa de cimentación, la ortografía británica o la estadounidense, ficheiro o arquivo. Los números, las unidades, los reglamentos y los resultados no cambian.",
            "La elección se recuerda para cada idioma. Si nunca elegiste una, Stabileo arranca con el país que pide tu navegador y, si ese país no está en la lista, con la variante predeterminada."
          ]
        },
        {
          "k": "h",
          "t": "El glosario entre países"
        },
        {
          "k": "glossary",
          "t": "Elegí un idioma para ver, concepto por concepto, el término que usa cada país. El término resaltado es el que difiere de lo que dice la mayoría; debajo, otros términos en uso.",
          "main": "Diferencias principales",
          "secondary": "Diferencias secundarias",
          "concept": "Concepto",
          "sources": "Fuentes por país",
          "words": "palabras contadas",
          "suggest": "Sugerí un término de tu país",
          "codes": "reglamento",
          "site": "documento de obra"
        },
        {
          "k": "note",
          "t": "Un guion indica que los documentos reunidos hasta ahora no usan ninguno de los candidatos. No quiere decir que el concepto no tenga nombre ahí: son los lugares donde necesitamos ayuda."
        },
        {
          "k": "h",
          "t": "Cómo lo armamos"
        },
        {
          "k": "p",
          "t": "Para cada país reunimos documentos oficiales en dos capas: primero los reglamentos de cálculo, cuyos términos son los que se exigen en planos y memorias; después especificaciones técnicas, pliegos y tablas de precios públicas, donde aparece el vocabulario cotidiano de la obra que los reglamentos no usan. Extrajimos el texto y contamos cada término candidato por país, en ocurrencias cada 100.000 palabras. Un término gana en un país cuando domina en sus fuentes oficiales y ninguna fuente secundaria lo contradice."
        },
        {
          "k": "table",
          "caption": "Documentos contados hasta ahora",
          "head": [
            "Idioma",
            "Países",
            "Documentos",
            "Palabras"
          ],
          "rows": [
            [
              "Español",
              "7",
              "31",
              "1.869.528"
            ],
            [
              "Inglés",
              "5",
              "8",
              "388.018"
            ],
            [
              "Portugués",
              "2",
              "8",
              "155.474"
            ],
            [
              "Francés",
              "3",
              "4",
              "123.225"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Palabras que cambian de sentido"
        },
        {
          "k": "ul",
          "items": [
            "Zuncho es la armadura en espiral en el CIRSOC argentino y la viga de encadenado de un muro de mampostería en España.",
            "Solera es el cordón de vereda en Chile, la viga de encadenado en Perú y el contrapiso sobre terreno en España.",
            "First floor es la planta baja en Estados Unidos y Canadá, y el piso de arriba en el Reino Unido.",
            "En francés, los documentos de Francia, Senegal y Burkina Faso comparten casi todo el vocabulario técnico, así que por ahora la aplicación mantiene un solo francés. Las diferencias están en algunas palabras de obra, como el bloque de hormigón o la canaleta."
          ]
        },
        {
          "k": "h",
          "t": "Lo que falta, y cómo ayudar"
        },
        {
          "k": "p",
          "t": "Algunos países todavía tienen poca cobertura. Uruguay no tiene un reglamento de cálculo de acceso libre, así que sus términos salen de documentos de obra; Perú se apoya en las propuestas de 2019 de sus normas; a México le falta la norma de concreto; y todavía no hay documentos de Quebec ni del África de habla portuguesa. Los oficios y las herramientas, como el albañil, el capataz o el armador, casi no aparecen en documentos oficiales."
        },
        {
          "k": "p",
          "t": "Si en tu país se dice distinto, usá el botón que está debajo del glosario. Cada sugerencia se contrasta con al menos dos fuentes independientes antes de llegar a la aplicación, y el glosario se actualiza con cada versión."
        },
        {
          "k": "link",
          "slug": "building-codes-worldwide",
          "t": "Cómo maneja Stabileo los reglamentos de cada país:"
        }
      ]
    },
    "pt": {
      "title": "Como se diz no seu país? Variantes regionais no Stabileo",
      "excerpt": "Em São Paulo se diz concreto e em Lisboa, betão. O Stabileo agora permite escolher a variante do seu país ao lado do idioma e publica o glossário por trás dela, montado com documentos oficiais de cada país.",
      "blocks": [
        {
          "k": "p",
          "t": "O Stabileo fala dezesseis idiomas, mas um idioma não é falado do mesmo jeito em todo lugar. Uma planta de São Paulo diz concreto, fôrma e arquivo; uma de Lisboa, betão, cofragem e ficheiro. Em espanhol, Buenos Aires diz hormigón e platea, e Lima, concreto e losa de cimentación. Um engenheiro de Londres escreve storey e centre, e um de Chicago, story e center. A partir desta versão você pode escolher a variante do seu país, e o programa nomeia as coisas como elas são nomeadas ali."
        },
        {
          "k": "img",
          "base": "language-variant-settings",
          "w": 1600,
          "h": 942,
          "alt": "Painel de configurações do Stabileo: na seção Geral, o seletor de idioma mostra Español e, à direita, o seletor de variante está aberto com sete países, cada um com sua bandeira: Argentina (padrão), Uruguai, Chile, Peru, Colômbia, México e Espanha.",
          "caption": "O seletor de variante fica à direita do idioma, nas configurações e na barra superior. Ele só aparece nos idiomas que têm variantes.",
          "cutout": true
        },
        {
          "k": "h",
          "t": "Como escolher"
        },
        {
          "k": "ul",
          "items": [
            "Abra as configurações, seção Geral. À direita do idioma há um segundo seletor com os países desse idioma, cada um com sua bandeira. O mesmo seletor fica ao lado do idioma na barra superior.",
            "O espanhol tem sete variantes: Argentina, que é a padrão, Uruguai, Chile, Peru, Colômbia, México e Espanha. O inglês tem cinco: Estados Unidos, a padrão, Reino Unido, Canadá, Índia e Austrália. O português tem duas: Brasil, a padrão, e Portugal.",
            "O que muda é o nome das coisas: concreto ou betão, fôrma ou cofragem, arquivo ou ficheiro, a grafia britânica ou a americana. Os números, as unidades, as normas e os resultados não mudam.",
            "A escolha fica guardada para cada idioma. Se você nunca escolheu, o Stabileo começa pelo país que o seu navegador pede e, se esse país não estiver na lista, pela variante padrão."
          ]
        },
        {
          "k": "h",
          "t": "O glossário entre países"
        },
        {
          "k": "glossary",
          "t": "Escolha um idioma para ver, conceito por conceito, o termo que cada país usa. O termo destacado é o que difere do que diz a maioria; abaixo, outros termos em uso.",
          "main": "Diferenças principais",
          "secondary": "Diferenças secundárias",
          "concept": "Conceito",
          "sources": "Fontes por país",
          "words": "palavras contadas",
          "suggest": "Sugira um termo do seu país",
          "codes": "norma",
          "site": "documento de obra"
        },
        {
          "k": "note",
          "t": "Um traço indica que os documentos reunidos até agora não usam nenhum dos candidatos. Isso não quer dizer que o conceito não tenha nome ali: são os lugares onde precisamos de ajuda."
        },
        {
          "k": "h",
          "t": "Como o montamos"
        },
        {
          "k": "p",
          "t": "Para cada país reunimos documentos oficiais em duas camadas: primeiro as normas de projeto, cujos termos são os exigidos em desenhos e memoriais; depois especificações técnicas, cadernos de encargos e tabelas de preços públicas, onde aparece o vocabulário cotidiano da obra que as normas não usam. Extraímos o texto e contamos cada termo candidato por país, em ocorrências a cada 100.000 palavras. Um termo vence em um país quando domina as suas fontes oficiais e nenhuma fonte secundária o contradiz."
        },
        {
          "k": "table",
          "caption": "Documentos contados até agora",
          "head": [
            "Idioma",
            "Países",
            "Documentos",
            "Palavras"
          ],
          "rows": [
            [
              "Espanhol",
              "7",
              "31",
              "1.869.528"
            ],
            [
              "Inglês",
              "5",
              "8",
              "388.018"
            ],
            [
              "Português",
              "2",
              "8",
              "155.474"
            ],
            [
              "Francês",
              "3",
              "4",
              "123.225"
            ]
          ]
        },
        {
          "k": "h",
          "t": "Palavras que mudam de sentido"
        },
        {
          "k": "ul",
          "items": [
            "Zuncho é a armadura em espiral no CIRSOC argentino e a cinta de amarração de uma parede de alvenaria na Espanha.",
            "Solera é o meio-fio no Chile, a cinta de amarração no Peru e o contrapiso sobre o terreno na Espanha.",
            "First floor é o térreo nos Estados Unidos e no Canadá, e o andar de cima no Reino Unido.",
            "Em francês, os documentos da França, do Senegal e de Burkina Faso compartilham quase todo o vocabulário técnico, então por enquanto o aplicativo mantém um só francês. As diferenças estão em algumas palavras de obra, como o bloco de concreto ou a calha."
          ]
        },
        {
          "k": "h",
          "t": "O que falta, e como ajudar"
        },
        {
          "k": "p",
          "t": "Alguns países ainda têm pouca cobertura. O Uruguai não tem uma norma de projeto de acesso livre, então os seus termos vêm de documentos de obra; o Peru se apoia nas propostas de 2019 das suas normas; ao México falta a norma de concreto; e ainda não há documentos do Quebec nem da África de língua portuguesa. Os ofícios e as ferramentas, como o pedreiro, o mestre de obras ou o armador, quase não aparecem em documentos oficiais."
        },
        {
          "k": "p",
          "t": "Se no seu país se diz diferente, use o botão abaixo do glossário. Cada sugestão é conferida com pelo menos duas fontes independentes antes de chegar ao aplicativo, e o glossário é atualizado a cada versão."
        },
        {
          "k": "link",
          "slug": "building-codes-worldwide",
          "t": "Como o Stabileo trata as normas de cada país:"
        }
      ]
    }
  }
};
