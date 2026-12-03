/** Dated the day of the presentation. The bar count and steel weight are those of slide 9 (the seven-storey example's bending schedule); the account and analysis counts are the admin panel's on 30 November, as shown on slide 5. */
import type { Post } from '../types';

export const tiic2026Companies: Post = {
  "slug": "tiic-2026-companies",
  "date": "2026-12-02",
  "order": 20,
  "authors": [
    "Bautista Chesta"
  ],
  "tagKeys": [
    "blog.tag.concrete",
    "blog.tag.ai"
  ],
  "i18n": {
    "es": {
      "title": "Presentamos Stabileo ante empresas de la Cámara Argentina de la Construcción",
      "excerpt": "El 2 de diciembre contamos qué es Stabileo ante empresas vinculadas a la Cámara Argentina de la Construcción, el CPAU y el INTI: de dónde viene, cómo se sostiene y qué queremos desarrollar con las constructoras.",
      "blocks": [
        {
          "k": "p",
          "t": "El 2 de diciembre participamos de una jornada del programa TIIC, de la Cámara Argentina de la Construcción, con empresas vinculadas a la Cámara, el CPAU y el INTI. Cada proyecto de la cohorte 2026 tenía ocho minutos para presentarse. Nosotros los usamos para contar qué es Stabileo y qué queremos hacer con la industria."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-room",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta presenta de pie frente al público sentado; en la pantalla, la lámina de las planillas de doblado y cómputo de armaduras.",
          "caption": "La presentación del 2 de diciembre, con la lámina de las planillas de doblado en pantalla."
        },
        {
          "k": "h",
          "t": "Un año en ocho minutos"
        },
        {
          "k": "p",
          "t": "Aprovechamos para resumir lo que fue el año. Stabileo empezó en la Facultad de Ingeniería de la UBA como una herramienta para enseñar: queríamos que un alumno pudiera dibujar un pórtico, resolverlo y entender de dónde sale cada resultado. De ahí salió el modo Básico, que hoy se usa en materias de toda la carrera."
        },
        {
          "k": "p",
          "t": "Con PRO pasó a ser un software profesional que compite con los grandes programas comerciales: un edificio completo modelado sobre los planos de arquitectura, con las cargas del CIRSOC, las combinaciones y la memoria de cálculo. Y con la sección de investigación se volvió también un espacio para investigar en elementos finitos, donde reproducimos artículos publicados con nuestro propio motor."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-users",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta habla junto a la pantalla, que muestra la lámina de primeros usuarios con un mapa de contactos en distintos países.",
          "caption": "La lámina de los primeros usuarios y de los contactos en otros países."
        },
        {
          "k": "p",
          "t": "Cuando contamos que es gratis, la pregunta siguiente es cómo se sostiene. El cálculo sigue siendo gratis, y se cobran los servicios alrededor de él. El primero es un asistente con IA, previsto para principios de 2027, que arma el modelo a partir del plano de arquitectura. El asistente trabaja sobre el programa: los números los sigue calculando el motor, y el proyecto lo firma el ingeniero."
        },
        {
          "k": "h",
          "t": "Del cálculo a la obra"
        },
        {
          "k": "p",
          "t": "La parte que más le interesaba a este público fue la última. Hoy un proyecto estructural suele pasar por varios programas: uno para el análisis, otro para el hormigón armado, otro para las uniones metálicas, y después CAD y planillas. Además de las licencias, eso obliga a cargar varias veces la misma información. Queremos que todo salga del mismo modelo."
        },
        {
          "k": "p",
          "t": "Mostramos el dimensionado de hormigón armado en el que estamos trabajando, que recorre los elementos del edificio calculado y propone las armaduras de cada uno, y la planilla de doblado que sale de ahí. En el edificio de ejemplo de siete pisos, la planilla lista cada barra con su forma, su largo y su peso, y se exporta a Excel, CSV y BVBS, el formato de las máquinas de corte y doblado."
        },
        {
          "k": "img",
          "base": "blog/tiic-2026-rebar-schedule",
          "w": 1600,
          "h": 900,
          "alt": "Lámina de la presentación titulada \"Planillas de doblado y cómputo de armaduras\", con las cifras 9.658 barras de acero y 16,9 t de armaduras y la planilla de Stabileo con los totales por diámetro y por tipo de elemento.",
          "caption": "La lámina de las planillas de armaduras, con la planilla del edificio de ejemplo de siete pisos."
        },
        {
          "k": "table",
          "caption": "Los números que mostramos.",
          "head": [
            "Qué",
            "Cantidad"
          ],
          "rows": [
            [
              "Barras de acero del edificio de ejemplo",
              "9.658"
            ],
            [
              "Peso de las armaduras, t",
              "16,9"
            ],
            [
              "Cuentas registradas en Stabileo al 30 de noviembre",
              "223"
            ],
            [
              "Análisis corridos en los siete días anteriores",
              "1.699"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Una planilla correcta desde el cálculo todavía no es una planilla que le sirva a quien corta, dobla y coloca las barras. Ahí vemos mucho para hacer: optimizar el corte de las barras comerciales para desperdiciar menos, estandarizar formas y diámetros, y actualizar el cómputo cuando cambia el proyecto. El dimensionado y las planillas todavía están en desarrollo y se van a ir sumando por partes."
        },
        {
          "k": "h",
          "t": "El Linux de la ingeniería estructural"
        },
        {
          "k": "p",
          "t": "Después de la presentación, uno de los asistentes nos describió como \"el Linux de la ingeniería estructural\". Es una analogía que nos gusta: un programa gratuito y de código abierto, que cualquiera puede usar, revisar y mejorar."
        },
        {
          "k": "h",
          "t": "Lo que buscamos"
        },
        {
          "k": "p",
          "t": "Estamos en un momento en el que todavía podemos decidir qué desarrollar y cómo, y queremos decidirlo con las constructoras: analizar proyectos reales, comparar con la documentación que ya tienen y entender cómo es hoy el camino desde que llega un plano de estructuras hasta que el hierro está colocado."
        },
        {
          "k": "p",
          "t": "Si trabajás en una constructora y querés probar Stabileo o contarnos cómo resolvés hoy los cómputos, escribinos. El cálculo es gratis y corre en el navegador."
        },
        {
          "k": "link",
          "slug": "tiic-2026-second-place",
          "t": "En octubre, el segundo puesto en el programa TIIC:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Cómo contrastamos los resultados del solver:"
        }
      ]
    },
    "en": {
      "title": "Presenting Stabileo to companies of the Argentine Chamber of Construction",
      "excerpt": "On 2 December we presented Stabileo to companies linked to the Argentine Chamber of Construction, CPAU and INTI: where it comes from, how it pays for itself, and what we want to build with construction companies.",
      "blocks": [
        {
          "k": "p",
          "t": "On 2 December we took part in a session of the TIIC programme of the Argentine Chamber of Construction, with companies linked to the Chamber, CPAU (the Buenos Aires council of architects and planners) and INTI. Each project in the 2026 cohort had eight minutes. We used ours to explain what Stabileo is and what we want to do with the industry."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-room",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta presents standing in front of a seated audience; on the screen, the slide on bending schedules and reinforcement take-off.",
          "caption": "The 2 December presentation, with the bending schedule slide on screen."
        },
        {
          "k": "h",
          "t": "A year in eight minutes"
        },
        {
          "k": "p",
          "t": "We used the time to sum up the year. Stabileo started at the University of Buenos Aires' engineering school as a teaching tool: we wanted a student to be able to draw a frame, solve it and understand where each result comes from. That became Basic mode, which is now used in courses across the whole degree."
        },
        {
          "k": "p",
          "t": "With PRO it became professional software that competes with the big commercial programs: a whole building modelled over the architectural drawings, with CIRSOC loads, the load combinations and the calculation report. And with the research section it also became a place for finite element research, where we reproduce published papers with our own engine."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-users",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta speaks next to the screen, which shows the slide on first users with a map of contacts in several countries.",
          "caption": "The slide on first users and contacts in other countries."
        },
        {
          "k": "p",
          "t": "When we say it is free, the next question is how it pays for itself. The analysis stays free, and the services around it are paid. The first is an AI assistant, planned for early 2027, that builds the model from the architectural drawing. The assistant works on top of the program: the numbers still come from the engine, and the engineer still signs the project."
        },
        {
          "k": "h",
          "t": "From the calculation to the site"
        },
        {
          "k": "p",
          "t": "The part this audience cared about most was the last one. A structural project today usually goes through several programs: one for analysis, another for reinforced concrete, another for steel connections, and then CAD and spreadsheets. Besides the licences, that means entering the same information several times. We want all of it to come from one model."
        },
        {
          "k": "p",
          "t": "We showed the reinforced concrete design we are working on, which goes through the members of the analysed building and proposes the reinforcement of each one, and the bending schedule that comes out of it. For the seven-storey example building, the schedule lists every bar with its shape, length and weight, and exports to Excel, CSV and BVBS, the format read by cutting and bending machines."
        },
        {
          "k": "img",
          "base": "blog/tiic-2026-rebar-schedule",
          "w": 1600,
          "h": 900,
          "alt": "Presentation slide titled \"Bending schedules and reinforcement take-off\" in Spanish, with the figures 9,658 steel bars and 16.9 t of reinforcement, and Stabileo's schedule with totals by bar diameter and by member type.",
          "caption": "The reinforcement schedule slide, with the schedule of the seven-storey example building."
        },
        {
          "k": "table",
          "caption": "The numbers we showed.",
          "head": [
            "What",
            "Count"
          ],
          "rows": [
            [
              "Steel bars in the example building",
              "9,658"
            ],
            [
              "Reinforcement weight, t",
              "16.9"
            ],
            [
              "Accounts registered on Stabileo by 30 November",
              "223"
            ],
            [
              "Analyses run in the previous seven days",
              "1,699"
            ]
          ]
        },
        {
          "k": "p",
          "t": "A schedule that is correct from the calculation is not yet one that works for the people who cut, bend and place the bars. There is a lot to do there: optimising how stock bars are cut to waste less, standardising shapes and diameters, and updating the take-off when the design changes. The concrete design and the schedules are still in development and will arrive in stages."
        },
        {
          "k": "h",
          "t": "The Linux of structural engineering"
        },
        {
          "k": "p",
          "t": "After the presentation, one of the attendees described us as \"the Linux of structural engineering\". It is an analogy we like: a free and open-source program that anyone can use, review and improve."
        },
        {
          "k": "h",
          "t": "What we are looking for"
        },
        {
          "k": "p",
          "t": "We are at a point where we can still decide what to build and how, and we want to decide it with construction companies: look at real projects, compare with the documentation they already have, and understand the path today from the moment a structural drawing arrives until the steel is in place."
        },
        {
          "k": "p",
          "t": "If you work at a construction company and want to try Stabileo, or tell us how you handle quantity take-offs today, write to us. The analysis is free and runs in the browser."
        },
        {
          "k": "link",
          "slug": "tiic-2026-second-place",
          "t": "In October, second place in the TIIC programme:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "How we check the solver's results:"
        }
      ]
    },
    "pt": {
      "title": "Apresentamos o Stabileo a empresas da Câmara Argentina da Construção",
      "excerpt": "Em 2 de dezembro apresentamos o Stabileo a empresas ligadas à Câmara Argentina da Construção, ao CPAU e ao INTI: de onde ele vem, como se sustenta e o que queremos desenvolver com as construtoras.",
      "blocks": [
        {
          "k": "p",
          "t": "Em 2 de dezembro participamos de uma jornada do programa TIIC, da Câmara Argentina da Construção, com empresas ligadas à Câmara, ao CPAU e ao INTI. Cada projeto da coorte 2026 tinha oito minutos para se apresentar. Usamos os nossos para contar o que é o Stabileo e o que queremos fazer com a indústria."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-room",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta apresenta em pé diante do público sentado; na tela, a lâmina das tabelas de dobramento e quantitativo de armaduras.",
          "caption": "A apresentação de 2 de dezembro, com a lâmina das tabelas de dobramento na tela."
        },
        {
          "k": "h",
          "t": "Um ano em oito minutos"
        },
        {
          "k": "p",
          "t": "Aproveitamos para resumir o que foi o ano. O Stabileo começou na Faculdade de Engenharia da UBA como uma ferramenta de ensino: queríamos que um aluno pudesse desenhar um pórtico, resolvê-lo e entender de onde vem cada resultado. Daí saiu o modo Básico, que hoje é usado em disciplinas de todo o curso."
        },
        {
          "k": "p",
          "t": "Com o PRO ele passou a ser um software profissional que compete com os grandes programas comerciais: um edifício completo modelado sobre as plantas de arquitetura, com as cargas do CIRSOC, as combinações e o memorial de cálculo. E com a seção de pesquisa tornou-se também um espaço de pesquisa em elementos finitos, onde reproduzimos artigos publicados com nosso próprio motor."
        },
        {
          "k": "photo",
          "src": "tiic-2026-companies-users",
          "w": 1280,
          "h": 720,
          "alt": "Bautista Chesta fala ao lado da tela, que mostra a lâmina dos primeiros usuários com um mapa de contatos em vários países.",
          "caption": "A lâmina dos primeiros usuários e dos contatos em outros países."
        },
        {
          "k": "p",
          "t": "Quando contamos que é gratuito, a pergunta seguinte é como ele se sustenta. O cálculo continua gratuito, e os serviços em torno dele são pagos. O primeiro é um assistente com IA, previsto para o início de 2027, que monta o modelo a partir da planta de arquitetura. O assistente trabalha sobre o programa: os números continuam sendo calculados pelo motor, e o projeto continua sendo assinado pelo engenheiro."
        },
        {
          "k": "h",
          "t": "Do cálculo à obra"
        },
        {
          "k": "p",
          "t": "A parte que mais interessava a esse público foi a última. Hoje um projeto estrutural costuma passar por vários programas: um para a análise, outro para o concreto armado, outro para as ligações metálicas, e depois CAD e planilhas. Além das licenças, isso obriga a digitar a mesma informação várias vezes. Queremos que tudo saia do mesmo modelo."
        },
        {
          "k": "p",
          "t": "Mostramos o dimensionamento de concreto armado em que estamos trabalhando, que percorre os elementos do edifício calculado e propõe as armaduras de cada um, e a tabela de dobramento que sai daí. No edifício de exemplo de sete pavimentos, a tabela lista cada barra com sua forma, seu comprimento e seu peso, e é exportada para Excel, CSV e BVBS, o formato das máquinas de corte e dobra."
        },
        {
          "k": "img",
          "base": "blog/tiic-2026-rebar-schedule",
          "w": 1600,
          "h": 900,
          "alt": "Lâmina da apresentação com o título \"Planillas de doblado y cómputo de armaduras\" em espanhol, com os números 9.658 barras de aço e 16,9 t de armaduras e a tabela do Stabileo com os totais por diâmetro e por tipo de elemento.",
          "caption": "A lâmina das tabelas de armaduras, com a tabela do edifício de exemplo de sete pavimentos."
        },
        {
          "k": "table",
          "caption": "Os números que mostramos.",
          "head": [
            "O quê",
            "Quantidade"
          ],
          "rows": [
            [
              "Barras de aço do edifício de exemplo",
              "9.658"
            ],
            [
              "Peso das armaduras, t",
              "16,9"
            ],
            [
              "Contas registradas no Stabileo até 30 de novembro",
              "223"
            ],
            [
              "Análises executadas nos sete dias anteriores",
              "1.699"
            ]
          ]
        },
        {
          "k": "p",
          "t": "Uma tabela correta do ponto de vista do cálculo ainda não é uma tabela que sirva para quem corta, dobra e coloca as barras. Ali vemos muito a fazer: otimizar o corte das barras comerciais para desperdiçar menos, padronizar formas e diâmetros, e atualizar o quantitativo quando o projeto muda. O dimensionamento e as tabelas ainda estão em desenvolvimento e vão chegar por partes."
        },
        {
          "k": "h",
          "t": "O Linux da engenharia estrutural"
        },
        {
          "k": "p",
          "t": "Depois da apresentação, um dos participantes nos descreveu como \"o Linux da engenharia estrutural\". É uma analogia de que gostamos: um programa gratuito e de código aberto, que qualquer pessoa pode usar, revisar e melhorar."
        },
        {
          "k": "h",
          "t": "O que buscamos"
        },
        {
          "k": "p",
          "t": "Estamos num momento em que ainda podemos decidir o que desenvolver e como, e queremos decidir isso com as construtoras: analisar projetos reais, comparar com a documentação que elas já têm e entender como é hoje o caminho desde que chega uma planta de estruturas até o aço estar colocado."
        },
        {
          "k": "p",
          "t": "Se você trabalha numa construtora e quer testar o Stabileo ou nos contar como resolve hoje os quantitativos, escreva para nós. O cálculo é gratuito e roda no navegador."
        },
        {
          "k": "link",
          "slug": "tiic-2026-second-place",
          "t": "Em outubro, o segundo lugar no programa TIIC:"
        },
        {
          "k": "link",
          "slug": "how-stabileo-checks-its-results",
          "t": "Como conferimos os resultados do solver:"
        }
      ]
    }
  }
};
