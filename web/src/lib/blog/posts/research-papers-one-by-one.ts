import type { Post } from '../types';

export const researchPapersOneByOne: Post = {
  "slug": "research-papers-one-by-one",
  "date": "2026-12-06",
  "order": 23,
  "authors": [
    "Federico Carrone",
    "Bautista Chesta",
    "Diego Kingston"
  ],
  "tagKeys": [
    "blog.tag.research",
    "blog.tag.verification"
  ],
  "i18n": {
    "es": {
      "title": "Los 19 artículos de investigación de Stabileo, explicados uno por uno",
      "excerpt": "Publicamos 19 artículos sobre mecánica estructural: más de 500 páginas, verificadas con demostraciones en Lean 4, con 149 registros sísmicos reales y, en un caso, con el motor de Stabileo. Acá va cada uno en pocas palabras, con el link al artículo completo.",
      "blocks": [
        {
          "k": "p",
          "t": "El 5 de diciembre publicamos los 19 artículos que veníamos escribiendo Federico Carrone, Bautista Chesta y Diego Kingston, de la Facultad de Ingeniería de la UBA y de Stabileo. Son de acceso abierto, con licencia CC BY 4.0, y cada uno tiene su registro en Zenodo con el PDF, el código y los datos para reproducirlo. En esta nota los presentamos de a uno, en pocas palabras, para que cada cual encuentre el que le interesa."
        },
        {
          "k": "img",
          "base": "blog/research-papers-one-by-one",
          "w": 1600,
          "h": 720,
          "alt": "Diecinueve tarjetas numeradas del 01 al 19 en dos filas, cada una con la figura principal de su artículo; la 04 está resaltada en rojo.",
          "caption": "Los 19 artículos, cada uno con su figura principal. El 04 es el que corrió sobre el solver de Stabileo."
        },
        {
          "k": "h",
          "t": "Qué tan grandes son"
        },
        {
          "k": "p",
          "t": "Entre los 19 suman 441 páginas de manuscrito y 79 de suplementos. El más largo, sobre el colapso de pórticos bajo sacudidas aleatorias, tiene 88 páginas; los más cortos, 6. Cada uno toma una pregunta concreta de la ingeniería estructural y la lleva hasta una respuesta que se puede demostrar y volver a correr."
        },
        {
          "k": "h",
          "t": "Cómo los verificamos"
        },
        {
          "k": "p",
          "t": "Verificación matemática. 15 de los 19 tienen su propia biblioteca de Lean 4, un lenguaje en el que la computadora comprueba cada paso de una demostración. En total son 18 bibliotecas con más de 62.000 líneas, y ninguna deja un paso sin demostrar (cero sorry). Lo que no está formalizado se demuestra a mano en el manuscrito, y cada artículo dice qué parte es cuál."
        },
        {
          "k": "p",
          "t": "Verificación numérica. Los resultados se vuelven a calcular con scripts independientes, en varios casos con aritmética de intervalos de hasta 80 dígitos. La mayoría de los estudios sísmicos usan 149 registros reales de 21 terremotos ocurridos entre 1999 y 2023. Los artículos 04 y 19 se contrastan además con OpenSees, un programa de análisis sísmico independiente y muy usado en investigación."
        },
        {
          "k": "p",
          "t": "Contra el motor de Stabileo. El artículo 04 corrió 99.028 análisis dinámicos no lineales sobre el solver de Stabileo. Ese solver coincidió con OpenSees en 47 de 48 casos de control, y la única diferencia resultó ser un error del propio OpenSees, que reportamos. El solver ya forma parte del motor de Stabileo."
        },
        {
          "k": "table",
          "caption": "Los 19 artículos en números.",
          "head": [
            "Qué",
            "Cantidad"
          ],
          "rows": [
            [
              "Artículos",
              "19"
            ],
            [
              "Páginas de manuscrito",
              "441"
            ],
            [
              "Páginas de suplementos",
              "79"
            ],
            [
              "Bibliotecas de Lean 4",
              "18"
            ],
            [
              "Registros sísmicos reales",
              "149"
            ],
            [
              "Terremotos de los que provienen",
              "21"
            ],
            [
              "Análisis no lineales en el solver de Stabileo (artículo 04)",
              "99.028"
            ]
          ]
        },
        {
          "k": "note",
          "t": "Son preprints: todavía no pasaron por la revisión de pares de una revista. Cada artículo dice a qué revista apunta."
        },
        {
          "k": "h",
          "t": "Los 19, uno por uno"
        },
        {
          "k": "p",
          "t": "Cada uno en pocas palabras. El link lleva a su página en stabileo.com, con la explicación completa, la figura principal y el PDF del artículo; 14 tienen además un simulador para probar el resultado en el navegador."
        },
        {
          "k": "h",
          "t": "Sismo y colapso de pórticos"
        },
        {
          "k": "research",
          "paper": "01",
          "label": "La primera fluencia marca el reloj del colapso",
          "t": "Un pórtico con mucha carga gravitatoria tiene menos reserva de la que le atribuimos a la ductilidad: bajo una sacudida débil y larga, el colapso llega en la misma escala de tiempo que la primera fluencia."
        },
        {
          "k": "research",
          "paper": "03",
          "label": "Una base perfectamente rígida no es una simplificación segura bajo una sacudida",
          "t": "Suponer que la base de un pórtico es perfectamente rígida no siempre está del lado seguro: cambia la energía necesaria para llegar al colapso y hasta puede invertir el mecanismo previsto."
        },
        {
          "k": "research",
          "paper": "04",
          "label": "Cómo evitar que los pórticos de acero colapsen arriba",
          "t": "Los pórticos de acero diseñados con la distribución de fuerzas de ASCE 7-22 tienden a colapsar en los pisos de arriba. Redistribuyendo el corte con una fórmula cerrada, los colapsos en la mitad superior bajan del 73,2% al 3,4%, con 1,3% menos de acero."
        },
        {
          "k": "research",
          "paper": "05",
          "label": "Cuándo la linealización equivalente se equivoca con la energía sísmica, y en qué sentido",
          "t": "Reemplazar un amortiguador no lineal por uno lineal equivalente, como se hace habitualmente, se equivoca en un factor exacto: del lado seguro para la fricción y del lado inseguro para los amortiguadores superlineales."
        },
        {
          "k": "research",
          "paper": "09",
          "label": "Un techo demostrable para el riesgo de colapso por encima de la barrera de energía",
          "t": "Por debajo de cierta energía sísmica una estructura no puede colapsar. Por encima, el artículo acota el riesgo de colapso y muestra que las curvas de fragilidad habituales lo ubican mal."
        },
        {
          "k": "h",
          "t": "Edificios vecinos y torsión"
        },
        {
          "k": "research",
          "paper": "17",
          "label": "Cuánto pueden separarse dos edificios bajo un mismo espectro de diseño",
          "t": "Calcula exactamente cuánto pueden separarse dos edificios vecinos sacudidos por el mismo suelo, y dónde la regla SRSS de ASCE 7-22 y del Eurocódigo 8 para la junta sísmica se queda corta."
        },
        {
          "k": "research",
          "paper": "19",
          "label": "Por qué edificios con el mismo período igual pueden chocar",
          "t": "Dos edificios iguales, uno al lado del otro, se mueven juntos. Pero si uno fluye y el otro no, en el caso estudiado su separación supera la regla SRSS en más de la mitad de 149 sismos registrados."
        },
        {
          "k": "research",
          "paper": "18",
          "label": "Sacudida en dos direcciones y torsión de planta: un borrador de trabajo temprano",
          "t": "Acota la energía sísmica necesaria para llevar al colapso edificios que fluyen en dos direcciones a la vez o giran en planta. Es un borrador temprano, que todavía no pasó nuestra auditoría interna."
        },
        {
          "k": "h",
          "t": "Aislación sísmica y bloques que cabecean"
        },
        {
          "k": "research",
          "paper": "06",
          "label": "Cuando cabecear de un lado a otro le gana a un solo empujón",
          "t": "Busca el sismo que vuelca con menos energía un bloque que cabecea sobre su base. Si cada impacto le saca al menos la mitad de la velocidad, alcanza con un solo empujón; si no, los vaivenes repetidos lo vuelcan con mucho menos."
        },
        {
          "k": "research",
          "paper": "07",
          "label": "El factor de dos que el amortiguamiento equivalente no ve",
          "t": "En un aislador de péndulo friccional, la estimación habitual con amortiguamiento equivalente da cerca de la mitad de la energía sísmica que realmente hace falta para llevarlo a su desplazamiento límite."
        },
        {
          "k": "research",
          "paper": "16",
          "label": "Lo que le cuesta a un aislador ver tarde el terremoto",
          "t": "Un aislador sísmico activo que no puede anticipar el terremoto tiene que frenar mucho más fuerte, y con una demora, aunque sea corta, aparece un ancho de junta por debajo del cual el golpe contra el muro es inevitable."
        },
        {
          "k": "h",
          "t": "Plasticidad, fricción y suelos"
        },
        {
          "k": "research",
          "paper": "02",
          "label": "¿Importa volver rígida una barra antes o después de buscar su peor sacudida?",
          "t": "Estudia si da lo mismo suponer una barra rígido-plástica antes o después de buscar la sacudida más dañina para ella. Demuestra en qué casos coinciden y encuentra un mecanismo que las separa."
        },
        {
          "k": "research",
          "paper": "10",
          "label": "Cuando más fricción hace caer una cota segura",
          "t": "En pilas de piedra seca, un método habitual da una carga de colapso segura que baja cuando aumenta la fricción, algo físicamente imposible. El artículo encuentra la causa y lo corrige con certificados exactos."
        },
        {
          "k": "research",
          "paper": "11",
          "label": "Cuando un atajo de confianza para suelos se vuelve inseguro",
          "t": "La reducción de Davis (1968), muy usada para verificar suelos y rocas, se supone del lado seguro. En un talud de dos bloques puede sobrestimar la carga de colapso en un 16,24%."
        },
        {
          "k": "h",
          "t": "Elementos finitos, reticulados y cables"
        },
        {
          "k": "research",
          "paper": "08",
          "label": "Una cota de error de elementos finitos que no te pide confiar en el solver",
          "t": "Garantiza la cota de error de un modelo de elementos finitos 3D sin tener que confiar en el programa que lo resolvió: un verificador demostrado en Lean acepta o rechaza el resultado."
        },
        {
          "k": "research",
          "paper": "12",
          "label": "El reticulado más liviano cuando las barras pueden pandear, con certificado",
          "t": "Cuando las barras pueden pandear, el reticulado clásico de Michell deja de ser el más liviano. El artículo encuentra el óptimo y lo certifica con un verificador demostrado en Lean."
        },
        {
          "k": "research",
          "paper": "13",
          "label": "Demostrar con exactitud que una tensegridad es estable, y acotar el rebote de sus cables",
          "t": "Una tensegridad se sostiene por el pretensado de sus cables, y un error de redondeo puede declararla estable cuando no lo es. El artículo lo verifica en aritmética exacta y acota el rebote cuando un cable se afloja."
        },
        {
          "k": "h",
          "t": "Pandeo y monitoreo"
        },
        {
          "k": "research",
          "paper": "14",
          "label": "Dónde pandea una viga sobre apoyos dispersos",
          "t": "Una viga larga sobre apoyos con huecos al azar pandea donde está el hueco más largo, una vez corregido por la rigidez de sus vecinos. Mirar sólo el hueco más largo puede llevar al lugar equivocado."
        },
        {
          "k": "research",
          "paper": "15",
          "label": "Qué pueden demostrar los ensayos de vibración sobre la resistencia de un edificio",
          "t": "Medir todas las frecuencias de un edificio no alcanza para saber cuánta carga resiste antes de colapsar. El artículo demuestra qué mediciones de vibración sí lo certifican, y cuántos sensores hacen falta y dónde."
        },
        {
          "k": "h",
          "t": "Dónde está todo"
        },
        {
          "k": "p",
          "t": "En la sección de investigación de Stabileo están los 19 juntos, con su DOI y un filtro por línea de trabajo. El archivo completo, con las bibliotecas de Lean y los scripts de verificación, está en Zenodo y en el repositorio de Stabileo. Algunos resultados van a llegar al programa como verificaciones nuevas para quien diseña."
        },
        {
          "k": "research",
          "label": "Investigación original de Stabileo",
          "t": "Los 19 artículos, en la sección de investigación:"
        },
        {
          "k": "link",
          "slug": "nineteen-papers-verified-structural-engineering",
          "t": "Los resultados en detalle, con las figuras de los artículos:"
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
          "label": "lambdaclass/stabileo/research/papers",
          "t": "Las fuentes, las demostraciones en Lean y los verificadores:"
        },
        {
          "k": "link",
          "slug": "research-tools-and-checking-our-tests",
          "t": "Cómo reproducimos artículos publicados en la sección de investigación:"
        }
      ]
    },
    "en": {
      "title": "Stabileo's 19 research papers, explained one by one",
      "excerpt": "We published 19 papers on structural mechanics: over 500 pages, checked with Lean 4 proofs, against 149 recorded earthquake ground motions and, in one case, on the Stabileo engine. Here is each one in a few words, with a link to the full paper.",
      "blocks": [
        {
          "k": "p",
          "t": "On December 5 we published the 19 papers that Federico Carrone, Bautista Chesta and Diego Kingston, of the University of Buenos Aires' engineering school and Stabileo, had been writing. They are open access under CC BY 4.0, and each has its own Zenodo record with the PDF, the code and the data needed to reproduce it. This post introduces them one at a time, in a few words, so that each reader can find the one they care about."
        },
        {
          "k": "img",
          "base": "blog/research-papers-one-by-one",
          "w": 1600,
          "h": 720,
          "alt": "Nineteen cards numbered 01 to 19 in two rows, each showing the main figure of its paper; card 04 is highlighted in red.",
          "caption": "The 19 papers, each with its main figure. Paper 04 is the one that ran on the Stabileo solver."
        },
        {
          "k": "h",
          "t": "How big they are"
        },
        {
          "k": "p",
          "t": "Together the 19 come to 441 manuscript pages and 79 supplement pages. The longest, on the collapse of frames under random shaking, runs to 88 pages; the shortest, to 6. Each one takes a specific question from structural engineering and carries it to an answer that can be proved and run again."
        },
        {
          "k": "h",
          "t": "How we checked them"
        },
        {
          "k": "p",
          "t": "Mathematical checks. 15 of the 19 have their own Lean 4 library. Lean is a language in which the computer checks every step of a proof. There are 18 libraries in all, with more than 62,000 lines, and none leaves a step unproved (zero sorry). What is not formalized is proved by hand in the manuscript, and each paper says which part is which."
        },
        {
          "k": "p",
          "t": "Numerical checks. The results are computed again with independent scripts, in several cases with interval arithmetic carried to 80 digits. Most of the earthquake studies use 149 recorded ground motions from 21 earthquakes between 1999 and 2023. Papers 04 and 19 are also checked against OpenSees, an independent earthquake analysis program widely used in research."
        },
        {
          "k": "p",
          "t": "Against the Stabileo engine. Paper 04 ran 99,028 nonlinear dynamic analyses on the Stabileo solver. That solver matched OpenSees on 47 of 48 oracle cases, and the one mismatch turned out to be a bug in OpenSees itself, which we reported. The solver is now part of the Stabileo engine."
        },
        {
          "k": "table",
          "caption": "The 19 papers in numbers.",
          "head": [
            "Item",
            "Count"
          ],
          "rows": [
            [
              "Papers",
              "19"
            ],
            [
              "Manuscript pages",
              "441"
            ],
            [
              "Supplement pages",
              "79"
            ],
            [
              "Lean 4 libraries",
              "18"
            ],
            [
              "Recorded ground motions",
              "149"
            ],
            [
              "Earthquakes they come from",
              "21"
            ],
            [
              "Nonlinear analyses on the Stabileo solver (Paper 04)",
              "99,028"
            ]
          ]
        },
        {
          "k": "note",
          "t": "These are preprints: they have not been through journal peer review yet. Each paper names the journal it targets."
        },
        {
          "k": "h",
          "t": "The 19, one by one"
        },
        {
          "k": "p",
          "t": "Each one in a few words. The link goes to its page on stabileo.com, with the full explanation, the main figure and the PDF of the paper; 14 of them also have an explorer to try the result in the browser."
        },
        {
          "k": "h",
          "t": "Earthquakes and frame collapse"
        },
        {
          "k": "research",
          "paper": "01",
          "label": "First yield sets the collapse clock",
          "t": "A frame carrying heavy gravity loads has less reserve than we credit to ductility: under weak, long shaking, collapse comes on the same timescale as first yield."
        },
        {
          "k": "research",
          "paper": "03",
          "label": "A perfectly rigid base is not a safe simplification under shaking",
          "t": "Assuming that a frame sits on a perfectly rigid base is not always on the safe side: it changes the energy needed to reach collapse and can even reverse the predicted mechanism."
        },
        {
          "k": "research",
          "paper": "04",
          "label": "Keeping steel frames from collapsing at the top",
          "t": "Steel moment frames designed with the ASCE 7-22 force distribution tend to collapse in their upper stories. Redistributing the shear with a closed-form envelope cuts collapses in the upper half from 73.2% to 3.4%, with 1.3% less steel."
        },
        {
          "k": "research",
          "paper": "05",
          "label": "When equivalent linearization gets earthquake energy wrong, and in which direction",
          "t": "Replacing a nonlinear damper with an equivalent linear one, as is usually done, is off by an exact factor: on the safe side for friction and on the unsafe side for superlinear dampers."
        },
        {
          "k": "research",
          "paper": "09",
          "label": "A provable ceiling on collapse risk above the energy barrier",
          "t": "Below a certain earthquake energy a structure cannot collapse. Above it, the paper bounds the collapse risk and shows that the usual fragility curves put it in the wrong place."
        },
        {
          "k": "h",
          "t": "Neighboring buildings and torsion"
        },
        {
          "k": "research",
          "paper": "17",
          "label": "How far apart two buildings can sway under one design spectrum",
          "t": "Works out exactly how far apart two neighboring buildings shaken by the same ground can move, and where the SRSS rule of ASCE 7-22 and Eurocode 8 for the seismic joint falls short."
        },
        {
          "k": "research",
          "paper": "19",
          "label": "Why buildings with the same period can still pound",
          "t": "Two identical buildings side by side move together. But when one yields and the other does not, in the case studied their separation exceeds the SRSS rule on more than half of 149 recorded ground motions."
        },
        {
          "k": "research",
          "paper": "18",
          "label": "Two-way shaking and floor torsion: an early working draft",
          "t": "Bounds the earthquake energy needed to bring down buildings that yield in two directions at once or twist in plan. It is an early draft that has not yet been through our internal audit."
        },
        {
          "k": "h",
          "t": "Seismic isolation and rocking blocks"
        },
        {
          "k": "research",
          "paper": "06",
          "label": "When rocking back and forth beats one big push",
          "t": "Looks for the ground motion that overturns a rocking block with the least energy. If each impact takes away at least half of its speed, one push is enough; if not, repeated rocking overturns it with much less."
        },
        {
          "k": "research",
          "paper": "07",
          "label": "The factor of two that equivalent damping misses",
          "t": "For a friction pendulum isolator, the usual equivalent-damping estimate gives about half of the earthquake energy actually needed to drive it to its displacement limit."
        },
        {
          "k": "research",
          "paper": "16",
          "label": "What it costs an isolator to see the earthquake late",
          "t": "An active seismic isolator that cannot see the earthquake coming has to brake much harder, and with any delay, however short, there is a joint width below which hitting the wall cannot be avoided."
        },
        {
          "k": "h",
          "t": "Plasticity, friction and soils"
        },
        {
          "k": "research",
          "paper": "02",
          "label": "Does it matter whether you make a bar rigid before or after finding its worst shaking?",
          "t": "Asks whether it matters if a bar is idealized as rigid-plastic before or after looking for the shaking that harms it most. It proves when the two agree and finds a mechanism that sets them apart."
        },
        {
          "k": "research",
          "paper": "10",
          "label": "When more friction makes a safe bound drop",
          "t": "For dry-stone piers, a standard method gives a safe collapse load that drops when friction increases, which is physically impossible. The paper finds the cause and fixes it with exact certificates."
        },
        {
          "k": "research",
          "paper": "11",
          "label": "When a trusted soil shortcut turns unsafe",
          "t": "Davis's 1968 reduction, widely used to check soils and rock, is assumed to err on the safe side. On a two-block slope it can overestimate the collapse load by 16.24%."
        },
        {
          "k": "h",
          "t": "Finite elements, trusses and cables"
        },
        {
          "k": "research",
          "paper": "08",
          "label": "A finite-element error bound that does not ask you to trust the solver",
          "t": "Guarantees the error bound of a 3D finite-element model without having to trust the program that solved it: a checker proved correct in Lean accepts or rejects the result."
        },
        {
          "k": "research",
          "paper": "12",
          "label": "The lightest truss once bars can buckle, with a certificate",
          "t": "Once bars can buckle, Michell's classic layout is no longer the lightest truss. The paper finds the optimum and certifies it with a checker proved in Lean."
        },
        {
          "k": "research",
          "paper": "13",
          "label": "Proving tensegrities stable, exactly, and bounding cable snap-back",
          "t": "A tensegrity stays rigid only because its cables are prestressed, and a rounding error can call one stable when it is not. The paper checks it in exact arithmetic and bounds the snap-back when a cable goes slack."
        },
        {
          "k": "h",
          "t": "Buckling and monitoring"
        },
        {
          "k": "research",
          "paper": "14",
          "label": "Where a beam on scattered supports buckles",
          "t": "A long beam on supports with random gaps buckles at its longest gap, once each gap is corrected for the stiffness of its neighbors. Looking only at the longest raw gap can point to the wrong place."
        },
        {
          "k": "research",
          "paper": "15",
          "label": "What vibration tests can prove about a building’s strength",
          "t": "Measuring every natural frequency of a building is not enough to know how much load it carries before collapse. The paper proves which vibration measurements do certify it, and how many sensors are needed, and where."
        },
        {
          "k": "h",
          "t": "Where everything is"
        },
        {
          "k": "p",
          "t": "Stabileo's research section lists all 19 together, with their DOIs and a filter by track. The full archive, with the Lean libraries and the verification scripts, is on Zenodo and in the Stabileo repository. Some of the results will reach the program as new checks for designers."
        },
        {
          "k": "research",
          "label": "Original research by Stabileo",
          "t": "The 19 papers in the research section:"
        },
        {
          "k": "link",
          "slug": "nineteen-papers-verified-structural-engineering",
          "t": "The results in detail, with the papers’ figures:"
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
          "label": "lambdaclass/stabileo/research/papers",
          "t": "The sources, the Lean proofs and the verifiers:"
        },
        {
          "k": "link",
          "slug": "research-tools-and-checking-our-tests",
          "t": "How we reproduce published papers in the research section:"
        }
      ]
    },
    "pt": {
      "title": "Os 19 artigos de pesquisa do Stabileo, explicados um a um",
      "excerpt": "Publicamos 19 artigos sobre mecânica estrutural: mais de 500 páginas, verificadas com provas em Lean 4, com 149 registros sísmicos reais e, em um caso, com o motor do Stabileo. Aqui vai cada um em poucas palavras, com o link para o artigo completo.",
      "blocks": [
        {
          "k": "p",
          "t": "Em 5 de dezembro publicamos os 19 artigos que Federico Carrone, Bautista Chesta e Diego Kingston, da Faculdade de Engenharia da UBA e do Stabileo, vinham escrevendo. São de acesso aberto, com licença CC BY 4.0, e cada um tem seu registro no Zenodo com o PDF, o código e os dados para reproduzi-lo. Neste post nós os apresentamos um a um, em poucas palavras, para que cada leitor encontre o que lhe interessa."
        },
        {
          "k": "img",
          "base": "blog/research-papers-one-by-one",
          "w": 1600,
          "h": 720,
          "alt": "Dezenove cartões numerados de 01 a 19 em duas fileiras, cada um com a figura principal do seu artigo; o 04 está destacado em vermelho.",
          "caption": "Os 19 artigos, cada um com sua figura principal. O 04 é o que rodou no solver do Stabileo."
        },
        {
          "k": "h",
          "t": "Qual é o tamanho deles"
        },
        {
          "k": "p",
          "t": "Juntos, os 19 somam 441 páginas de manuscrito e 79 de suplementos. O mais longo, sobre o colapso de pórticos sob vibração aleatória, tem 88 páginas; os mais curtos, 6. Cada um pega uma pergunta concreta da engenharia estrutural e a leva até uma resposta que pode ser provada e executada de novo."
        },
        {
          "k": "h",
          "t": "Como os verificamos"
        },
        {
          "k": "p",
          "t": "Verificação matemática. 15 dos 19 têm sua própria biblioteca em Lean 4, uma linguagem em que o computador confere cada passo de uma prova. No total são 18 bibliotecas com mais de 62.000 linhas, e nenhuma deixa um passo sem prova (zero sorry). O que não está formalizado é provado à mão no manuscrito, e cada artigo diz qual parte é qual."
        },
        {
          "k": "p",
          "t": "Verificação numérica. Os resultados são calculados de novo com scripts independentes, em vários casos com aritmética intervalar de até 80 dígitos. A maioria dos estudos sísmicos usa 149 registros reais de 21 terremotos ocorridos entre 1999 e 2023. Os artigos 04 e 19 também são comparados com o OpenSees, um programa de análise sísmica independente e muito usado em pesquisa."
        },
        {
          "k": "p",
          "t": "Com o motor do Stabileo. O artigo 04 rodou 99.028 análises dinâmicas não lineares no solver do Stabileo. Esse solver coincidiu com o OpenSees em 47 de 48 casos de controle, e a única diferença acabou sendo um erro do próprio OpenSees, que reportamos. O solver já faz parte do motor do Stabileo."
        },
        {
          "k": "table",
          "caption": "Os 19 artigos em números.",
          "head": [
            "Item",
            "Quantidade"
          ],
          "rows": [
            [
              "Artigos",
              "19"
            ],
            [
              "Páginas de manuscrito",
              "441"
            ],
            [
              "Páginas de suplementos",
              "79"
            ],
            [
              "Bibliotecas em Lean 4",
              "18"
            ],
            [
              "Registros sísmicos reais",
              "149"
            ],
            [
              "Terremotos de onde vêm",
              "21"
            ],
            [
              "Análises não lineares no solver do Stabileo (artigo 04)",
              "99.028"
            ]
          ]
        },
        {
          "k": "note",
          "t": "São preprints: ainda não passaram pela revisão por pares de uma revista. Cada artigo diz a qual revista se destina."
        },
        {
          "k": "h",
          "t": "Os 19, um a um"
        },
        {
          "k": "p",
          "t": "Cada um em poucas palavras. O link leva à sua página em stabileo.com, com a explicação completa, a figura principal e o PDF do artigo; 14 também têm um simulador para testar o resultado no navegador."
        },
        {
          "k": "h",
          "t": "Sismo e colapso de pórticos"
        },
        {
          "k": "research",
          "paper": "01",
          "label": "O primeiro escoamento marca o relógio do colapso",
          "t": "Um pórtico com muita carga gravitacional tem menos reserva do que atribuímos à ductilidade: sob uma vibração fraca e longa, o colapso chega na mesma escala de tempo do primeiro escoamento."
        },
        {
          "k": "research",
          "paper": "03",
          "label": "Uma base perfeitamente rígida não é uma simplificação segura sob vibração",
          "t": "Supor que a base de um pórtico é perfeitamente rígida nem sempre está a favor da segurança: muda a energia necessária para chegar ao colapso e pode até inverter o mecanismo previsto."
        },
        {
          "k": "research",
          "paper": "04",
          "label": "Como evitar que pórticos de aço colapsem no topo",
          "t": "Pórticos de aço resistentes a momento dimensionados com a distribuição de forças da ASCE 7-22 tendem a colapsar nos andares de cima. Redistribuindo o cortante com uma fórmula fechada, os colapsos na metade superior caem de 73,2% para 3,4%, com 1,3% menos aço."
        },
        {
          "k": "research",
          "paper": "05",
          "label": "Quando a linearização equivalente erra a energia sísmica, e em que sentido",
          "t": "Trocar um amortecedor não linear por um linear equivalente, como se costuma fazer, erra por um fator exato: a favor da segurança para o atrito e contra a segurança para amortecedores superlineares."
        },
        {
          "k": "research",
          "paper": "09",
          "label": "Um teto demonstrável para o risco de colapso acima da barreira de energia",
          "t": "Abaixo de certa energia sísmica uma estrutura não pode colapsar. Acima dela, o artigo limita o risco de colapso e mostra que as curvas de fragilidade usuais o posicionam mal."
        },
        {
          "k": "h",
          "t": "Edifícios vizinhos e torção"
        },
        {
          "k": "research",
          "paper": "17",
          "label": "Quanto dois edifícios podem se afastar sob um mesmo espectro de projeto",
          "t": "Calcula exatamente quanto dois edifícios vizinhos sacudidos pelo mesmo solo podem se afastar, e onde a regra SRSS da ASCE 7-22 e do Eurocódigo 8 para a junta sísmica fica aquém."
        },
        {
          "k": "research",
          "paper": "19",
          "label": "Por que edifícios com o mesmo período ainda podem colidir",
          "t": "Dois edifícios iguais, lado a lado, se movem juntos. Mas quando um escoa e o outro não, no caso estudado a separação entre eles supera a regra SRSS em mais da metade de 149 sismos registrados."
        },
        {
          "k": "research",
          "paper": "18",
          "label": "Vibração em duas direções e torção do pavimento: um rascunho de trabalho inicial",
          "t": "Limita a energia sísmica necessária para levar ao colapso edifícios que escoam em duas direções ao mesmo tempo ou giram em planta. É um rascunho inicial, que ainda não passou pela nossa auditoria interna."
        },
        {
          "k": "h",
          "t": "Isolamento sísmico e blocos que balançam"
        },
        {
          "k": "research",
          "paper": "06",
          "label": "Quando balançar de um lado para o outro vence um único empurrão",
          "t": "Procura o sismo que tomba com menos energia um bloco que balança sobre sua base. Se cada impacto tira pelo menos metade da velocidade, basta um só empurrão; se não, o balanço repetido o tomba com muito menos."
        },
        {
          "k": "research",
          "paper": "07",
          "label": "O fator de dois que o amortecimento equivalente não enxerga",
          "t": "Num isolador de pêndulo de atrito, a estimativa usual com amortecimento equivalente dá cerca de metade da energia sísmica realmente necessária para levá-lo ao seu deslocamento limite."
        },
        {
          "k": "research",
          "paper": "16",
          "label": "O que custa a um isolador ver o terremoto tarde",
          "t": "Um isolador sísmico ativo que não consegue antecipar o terremoto tem de frear com muito mais força, e com um atraso, mesmo curto, surge uma largura de junta abaixo da qual o choque contra o muro é inevitável."
        },
        {
          "k": "h",
          "t": "Plasticidade, atrito e solos"
        },
        {
          "k": "research",
          "paper": "02",
          "label": "Importa tornar uma barra rígida antes ou depois de procurar sua pior vibração?",
          "t": "Pergunta se faz diferença idealizar uma barra como rígido-plástica antes ou depois de procurar a vibração mais danosa para ela. Prova em que casos os dois coincidem e encontra um mecanismo que os separa."
        },
        {
          "k": "research",
          "paper": "10",
          "label": "Quando mais atrito faz cair um limite seguro",
          "t": "Em pilares de pedra seca, um método usual dá uma carga de colapso segura que cai quando o atrito aumenta, algo fisicamente impossível. O artigo encontra a causa e a corrige com certificados exatos."
        },
        {
          "k": "research",
          "paper": "11",
          "label": "Quando um atalho confiável para solos se torna inseguro",
          "t": "A redução de Davis (1968), muito usada para verificar solos e rochas, é tida como a favor da segurança. Num talude de dois blocos ela pode superestimar a carga de colapso em 16,24%."
        },
        {
          "k": "h",
          "t": "Elementos finitos, treliças e cabos"
        },
        {
          "k": "research",
          "paper": "08",
          "label": "Um limite de erro de elementos finitos que não pede para você confiar no solver",
          "t": "Garante o limite de erro de um modelo de elementos finitos 3D sem precisar confiar no programa que o resolveu: um verificador provado em Lean aceita ou rejeita o resultado."
        },
        {
          "k": "research",
          "paper": "12",
          "label": "A treliça mais leve quando as barras podem flambar, com certificado",
          "t": "Quando as barras podem flambar, o traçado clássico de Michell deixa de ser a treliça mais leve. O artigo encontra o ótimo e o certifica com um verificador provado em Lean."
        },
        {
          "k": "research",
          "paper": "13",
          "label": "Provar com exatidão que uma tensegridade é estável, e limitar o rebote dos seus cabos",
          "t": "Uma tensegridade se mantém rígida só porque seus cabos estão protendidos, e um erro de arredondamento pode declará-la estável quando não é. O artigo a verifica em aritmética exata e limita o rebote quando um cabo afrouxa."
        },
        {
          "k": "h",
          "t": "Flambagem e monitoramento"
        },
        {
          "k": "research",
          "paper": "14",
          "label": "Onde flamba uma viga sobre apoios espaçados",
          "t": "Uma viga longa sobre apoios com vãos aleatórios flamba no vão mais longo, depois de corrigir cada vão pela rigidez dos vizinhos. Olhar só o vão bruto mais longo pode apontar o lugar errado."
        },
        {
          "k": "research",
          "paper": "15",
          "label": "O que ensaios de vibração podem provar sobre a resistência de um edifício",
          "t": "Medir todas as frequências de um edifício não basta para saber quanta carga ele suporta antes do colapso. O artigo prova quais medições de vibração a certificam, e quantos sensores são necessários, e onde."
        },
        {
          "k": "h",
          "t": "Onde está tudo"
        },
        {
          "k": "p",
          "t": "Na seção de pesquisa do Stabileo estão os 19 juntos, com seus DOIs e um filtro por linha de trabalho. O arquivo completo, com as bibliotecas em Lean e os scripts de verificação, está no Zenodo e no repositório do Stabileo. Alguns resultados vão chegar ao programa como novas verificações para quem projeta."
        },
        {
          "k": "research",
          "label": "Pesquisa original do Stabileo",
          "t": "Os 19 artigos, na seção de pesquisa:"
        },
        {
          "k": "link",
          "slug": "nineteen-papers-verified-structural-engineering",
          "t": "Os resultados em detalhe, com as figuras dos artigos:"
        },
        {
          "k": "ext",
          "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
          "label": "lambdaclass/stabileo/research/papers",
          "t": "As fontes, as provas em Lean e os verificadores:"
        },
        {
          "k": "link",
          "slug": "research-tools-and-checking-our-tests",
          "t": "Como reproduzimos artigos publicados na seção de pesquisa:"
        }
      ]
    }
  }
};
