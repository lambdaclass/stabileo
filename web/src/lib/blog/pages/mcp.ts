import type { StandingPage } from './cirsoc';

export const mcpPage: StandingPage = {
  path: '/mcp',
  updated: '2026-12-29',
  i18n: {
    es: {
      title: "Stabileo en tu asistente de IA",
      metaTitle: "Stabileo MCP: cálculo estructural en Claude, Codex y Cursor",
      description: "Pedile a Claude, Codex o Cursor un pórtico, una losa o un galpón. El motor abierto de Stabileo lo calcula en tu computadora y dibuja los diagramas en el chat.",
      eyebrow: "Stabileo MCP · beta",
      lead: "Describí una estructura como se la contarías a un colega. Tu asistente arma el modelo, el motor de Stabileo lo calcula en tu computadora y los diagramas vuelven a la conversación. Un enlace abre el mismo modelo en Stabileo, para seguir trabajándolo.",
      action: {
        label: "Instalar",
        to: "install",
      },
      blocks: [
        {
          k: "h",
          t: "Pedíselo así",
        },
        {
          k: "p",
          t: "Cuatro consultas de todos los días, con los números que da Stabileo en cada una. Lo que el pedido no dice, como la calidad del acero o los arriostramientos, lo resuelve tu asistente y te lo cuenta. Tus números pueden cambiar un poco.",
        },
        {
          k: "ask",
          t: "Un galpón de acero de 20 m de luz, 30 m de largo y 7 m de altura: columnas HEB 240, cordones IPE 200 y correas UPN 140. 0,3 kN/m² de permanente y 0,5 kN/m² de sobrecarga en la cubierta. Combiná 1,2D + 1,6L y mostrame los axiles.",
          answer: "Un modelo de 353 barras, con cerchas, columnas, correas y arriostramientos, calculado y dibujado en el chat.",
          figures: [
            ["20,7 t", "de acero"],
            ["−279,7 kN", "mayor esfuerzo axil, en un cordón superior"],
            ["51,7 mm", "mayor descenso con 1,2D + 1,6L"],
          ],
          shot: {
            base: "mcp-shed",
            w: 1600,
            h: 1371,
            alt: "Diagrama de esfuerzos axiles del galpón en el visor que Stabileo abre dentro del chat",
          },
        },
        {
          k: "ask",
          t: "Un pórtico de 6 m de luz y 4 m de altura, columnas HEB 200 empotradas y viga IPE 300, 15 kN/m de permanente en la viga y 10 kN de viento arriba. Para 1,2D + 1,6W otro programa me da reacciones verticales de 58,5 kN y 52 kN, y 36,3 kN·m en la base derecha. ¿Coincidís?",
          answer: "Cada número recibe su propio veredicto, con la tolerancia que se usó para juzgarlo.",
          figures: [
            ["58,5 kN", "coincide: Stabileo da 58,55 kN"],
            ["36,3 kN·m", "misma magnitud y signo contrario: hay que revisar la convención de signos"],
            ["52 kN", "difiere: Stabileo da 49,4 kN"],
          ],
          shot: {
            base: "mcp-opinion",
            w: 1600,
            h: 1371,
            alt: "Diagrama de momentos flectores del pórtico con 1,2D + 1,6W en el visor que Stabileo abre dentro del chat",
          },
        },
        {
          k: "ask",
          t: "Una cercha de cordones paralelos de 24 m, con cordones HEB 100, que lleva 4 kN/m además de su peso, mitad en cada cordón. Compará alturas de 1,2 a 2,8 m. ¿Cuál es la menor que mantiene la flecha por debajo de L/500?",
          answer: "Calcula las cinco variantes, compara la flecha y el acero de cada una y responde 1,6 m: el límite es 48 mm.",
          figures: [
            ["1,2 m", "60,0 mm · 1,39 t"],
            ["1,6 m", "36,1 mm · 1,46 t"],
            ["2,0 m", "25,3 mm · 1,53 t"],
            ["2,4 m", "19,7 mm · 1,60 t"],
            ["2,8 m", "16,6 mm · 1,68 t"],
          ],
        },
        {
          k: "ask",
          t: "Una losa de 6 × 5 m y 16 cm de espesor, sobre vigas de 30 × 40 cm, con un hueco de escalera de 1 × 2 m y 5 kN/m² además de su peso. ¿Cuánto baja y qué pasa con el momento al lado del hueco?",
          answer: "Con la mitad del tamaño de malla la flecha queda igual y el momento en la esquina del hueco sigue creciendo, como en cualquier modelo de elementos finitos. Stabileo lo avisa: hay que dimensionar con el promedio en una franja y dejar de lado el pico.",
          figures: [
            ["4,8 mm", "de flecha, con malla de 25 cm y con malla de 12,5 cm"],
            ["11,4 kN·m/m", "momento en el centro del tramo, lejos del hueco"],
            ["16,6 → 20,0 kN·m/m", "momento en la esquina, de una malla a la otra"],
          ],
          shot: {
            base: "mcp-slab",
            w: 1600,
            h: 1371,
            alt: "Mapa de colores del momento flector en la losa, con el pico en una esquina del hueco",
          },
        },
        {
          k: "h",
          t: "Instalalo",
          id: "install",
        },
        {
          k: "p",
          t: "Es gratis durante la beta, también para uso comercial. No hace falta cuenta de Stabileo ni claves de IA. Claude Desktop trae todo lo necesario; los demás asistentes necesitan Node.js 20 o posterior.",
        },
        {
          k: "install",
          labels: {
            desktop: [
              "Descargá la extensión.",
              "Abrí el archivo. Si no pasa nada, arrastralo a Configuración › Extensiones en Claude Desktop.",
              "Elegí la carpeta para tus modelos y aceptá.",
            ],
            download: "Descargar para Claude Desktop",
            terminal: "Pegá esto en una terminal:",
            cursor: "Agregar a Cursor",
            file: "O agregá esto en ~/.cursor/mcp.json:",
            copy: "Copiar",
            copied: "Copiado",
            check: "Para comprobar que funciona:",
            other: "Otros asistentes",
            otherText: "Cualquier programa que ejecute servidores MCP locales lo inicia con este comando:",
          },
        },
        {
          k: "h",
          t: "Qué te dice de cada número",
        },
        {
          k: "ul",
          items: [
            "A qué caso o combinación pertenece y si incluye el peso propio.",
            "Si el motor demostró una cota del error de ese número, o por qué no pudo.",
            "Si la iteración convergió. Un resultado que no está en equilibrio queda marcado.",
            "Dónde está el máximo: la barra y la posición a lo largo, o el punto de la losa.",
          ],
        },
        {
          k: "h",
          t: "Qué más hace",
        },
        {
          k: "ul",
          items: [
            "Modos de vibración, pandeo, P-Delta y espectro de respuesta, para el caso o la combinación que nombres.",
            "Modelos de SAP2000, ETABS, STAAD.Pro, SAF e IFC, de ida y de vuelta. También compara un modelo de SAP2000 o ETABS con los resultados de ese programa.",
            "Una memoria de cálculo en PDF y un archivo que repite el cálculo bit a bit en otra computadora con la misma versión.",
            "Un script de OpenSees, para contrastar los resultados con otro motor.",
          ],
        },
        {
          k: "h",
          t: "Adónde va tu modelo",
        },
        {
          k: "p",
          t: "El cálculo corre en tu computadora. El servidor no abre ninguna conexión a internet, no manda datos de uso y escribe solo en la carpeta que elijas.",
        },
        {
          k: "note",
          t: "Tu asistente sí le manda la conversación a su proveedor: lo que escribís, y el modelo y los resultados que recibe de Stabileo. Si un proyecto es confidencial, leé antes las condiciones de ese proveedor.",
        },
        {
          k: "h",
          t: "Qué queda en tus manos",
        },
        {
          k: "p",
          t: "No verifica barras, uniones ni fundaciones según reglamento y no genera cargas de viento ni de sismo. Las verificaciones por reglamento están en Stabileo PRO, sobre el mismo modelo. El criterio de ingeniería y la responsabilidad por el proyecto siguen siendo tuyos.",
        },
        {
          k: "ext",
          href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
          label: "Documentación y código fuente",
          t: "Cada herramienta, sus límites y lo que se probó:",
        },
        {
          k: "link",
          slug: "/integrations",
          t: "Para intercambiar modelos con otros programas desde la app:",
        },
      ],
      faqTitle: "Preguntas frecuentes",
      faq: [
        {
          q: "¿Con qué asistentes funciona?",
          a: "Con los que ejecutan servidores MCP locales: Claude Desktop, Claude Code, Codex, Cursor, VS Code y Gemini CLI, entre otros. ChatGPT, Claude y Gemini en el navegador no pueden iniciar un programa en tu computadora, así que no pueden usarlo.",
        },
        {
          q: "¿Tiene algún costo?",
          a: "No. Es gratis durante la beta, también para uso comercial, y su código es abierto con licencia AGPL-3.0. Tu asistente tiene su propio plan y sus propios límites.",
        },
        {
          q: "¿Hace falta saber programar?",
          a: "No. En Claude Desktop abrís un archivo. Los demás asistentes necesitan un comando, que copiás de esta página.",
        },
        {
          q: "¿Puedo usar los resultados en un proyecto?",
          a: "Igual que con cualquier programa de cálculo: después de revisar el modelo. Abrilo en Stabileo, repasá apoyos, secciones, cargas y combinaciones, y contrastá los resultados que mandan con un cálculo a mano.",
        },
      ],
    },
    en: {
      title: "Stabileo in your AI assistant",
      metaTitle: "Stabileo MCP: structural analysis in Claude, Codex and Cursor",
      description: "Ask Claude, Codex or Cursor for a frame, a slab or a shed. Stabileo’s open-source engine solves it on your computer and draws the diagrams in the chat.",
      eyebrow: "Stabileo MCP · beta",
      lead: "Describe a structure the way you would to a colleague. Your assistant models it, Stabileo’s engine solves it on your computer and the diagrams come back in the conversation. One link opens the same model in Stabileo, to keep working on it.",
      action: {
        label: "Install",
        to: "install",
      },
      blocks: [
        {
          k: "h",
          t: "Ask it like this",
        },
        {
          k: "p",
          t: "Four questions from everyday practice, with the numbers Stabileo gives for each one. Your assistant decides what a prompt leaves out, such as the steel grade or the bracing, and tells you. Your numbers may differ a little.",
        },
        {
          k: "ask",
          t: "A steel shed 20 m wide, 30 m long and 7 m high: HEB 240 columns, IPE 200 chords and UPN 140 purlins. 0.3 kN/m² dead and 0.5 kN/m² live on the roof. Combine 1.2D + 1.6L and show me the axial forces.",
          answer: "A model of 353 members, with trusses, columns, purlins and bracing, solved and drawn in the chat.",
          figures: [
            ["20.7 t", "of steel"],
            ["−279.7 kN", "largest axial force, in a top chord"],
            ["51.7 mm", "largest vertical deflection under 1.2D + 1.6L"],
          ],
          shot: {
            base: "mcp-shed",
            w: 1600,
            h: 1371,
            alt: "Axial force diagram of the shed in the viewer Stabileo opens inside the chat",
          },
        },
        {
          k: "ask",
          t: "A portal 6 m wide and 4 m high, fixed HEB 200 columns and an IPE 300 beam, 15 kN/m dead on the beam and 10 kN of wind at the top. For 1.2D + 1.6W another program gives me vertical reactions of 58.5 kN and 52 kN, and 36.3 kN·m at the right base. Do you agree?",
          answer: "Each number gets its own verdict, with the tolerance used to judge it.",
          figures: [
            ["58.5 kN", "agrees: Stabileo gives 58.55 kN"],
            ["36.3 kN·m", "same magnitude, opposite sign: a sign convention to check"],
            ["52 kN", "differs: Stabileo gives 49.4 kN"],
          ],
          shot: {
            base: "mcp-opinion",
            w: 1600,
            h: 1371,
            alt: "Bending moment diagram of the portal under 1.2D + 1.6W in the viewer Stabileo opens inside the chat",
          },
        },
        {
          k: "ask",
          t: "A 24 m parallel chord truss with HEB 100 chords, carrying 4 kN/m besides its own weight, half on each chord. Compare depths from 1.2 to 2.8 m. Which is the shallowest that keeps the deflection under L/500?",
          answer: "It solves the five variants, compares the deflection and the steel of each, and answers 1.6 m: the limit is 48 mm.",
          figures: [
            ["1.2 m", "60.0 mm · 1.39 t"],
            ["1.6 m", "36.1 mm · 1.46 t"],
            ["2.0 m", "25.3 mm · 1.53 t"],
            ["2.4 m", "19.7 mm · 1.60 t"],
            ["2.8 m", "16.6 mm · 1.68 t"],
          ],
        },
        {
          k: "ask",
          t: "A 6 × 5 m slab, 16 cm thick, on 30 × 40 cm beams, with a 1 × 2 m stair opening and 5 kN/m² besides its own weight. What is the deflection, and what happens with the moment beside the opening?",
          answer: "With half the mesh size the deflection stays put, and the moment at the corner of the opening keeps growing, as in any finite element model. Stabileo warns about it: design with the average over a strip, and leave the peak aside.",
          figures: [
            ["4.8 mm", "deflection, with a 25 cm mesh and with a 12.5 cm one"],
            ["11.4 kN·m/m", "moment at midspan, away from the opening"],
            ["16.6 → 20.0 kN·m/m", "moment at the corner, from one mesh to the next"],
          ],
          shot: {
            base: "mcp-slab",
            w: 1600,
            h: 1371,
            alt: "Colour map of the bending moment in the slab, with its peak at a corner of the opening",
          },
        },
        {
          k: "h",
          t: "Install it",
          id: "install",
        },
        {
          k: "p",
          t: "Free of charge during the beta, commercial use included. It needs no Stabileo account and no AI keys. Claude Desktop brings everything it takes; the other assistants need Node.js 20 or later.",
        },
        {
          k: "install",
          labels: {
            desktop: [
              "Download the extension.",
              "Open the file. If nothing happens, drag it onto Settings › Extensions in Claude Desktop.",
              "Choose the folder for your models and accept.",
            ],
            download: "Download for Claude Desktop",
            terminal: "Paste this in a terminal:",
            cursor: "Add to Cursor",
            file: "Or add this to ~/.cursor/mcp.json:",
            copy: "Copy",
            copied: "Copied",
            check: "To check that it works:",
            other: "Other assistants",
            otherText: "Any program that runs local MCP servers can start it with this command:",
          },
        },
        {
          k: "h",
          t: "What it tells you about each number",
        },
        {
          k: "ul",
          items: [
            "Which load case or combination it belongs to, and whether it includes the self-weight.",
            "Whether the engine proved a bound on the error of that number, or why it could not.",
            "Whether the iteration converged. A result that is not in equilibrium is marked as such.",
            "Where the maximum is: the member and the position along it, or the point of the slab.",
          ],
        },
        {
          k: "h",
          t: "What else it does",
        },
        {
          k: "ul",
          items: [
            "Vibration modes, buckling, P-Delta and response spectrum, for the load case or combination you name.",
            "SAP2000, ETABS, STAAD.Pro, SAF and IFC models, in and out. It can also compare a SAP2000 or ETABS model with the results of that program.",
            "A calculation report in PDF, and a file that repeats the analysis on another computer with the same version, bit for bit.",
            "An OpenSees script, to check the results with another engine.",
          ],
        },
        {
          k: "h",
          t: "Where your model goes",
        },
        {
          k: "p",
          t: "The analysis runs on your computer. The server opens no connection to the internet, sends no usage data and writes only in the folder you choose.",
        },
        {
          k: "note",
          t: "Your assistant does send the conversation to its provider: what you write, and the model and results it gets from Stabileo. If a project is confidential, read that provider’s terms first.",
        },
        {
          k: "h",
          t: "What it leaves to you",
        },
        {
          k: "p",
          t: "It does not check members, connections or foundations against a design code, and it does not generate wind or earthquake loads. Code checks are in Stabileo PRO, on the same model. The engineering judgement and the responsibility for the design are still yours.",
        },
        {
          k: "ext",
          href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
          label: "Documentation and source code",
          t: "Every tool, its limits and what has been tested:",
        },
        {
          k: "link",
          slug: "/integrations",
          t: "To exchange models with other programs from the app:",
        },
      ],
      faqTitle: "Frequently asked questions",
      faq: [
        {
          q: "Which assistants does it work with?",
          a: "With those that run local MCP servers: Claude Desktop, Claude Code, Codex, Cursor, VS Code and Gemini CLI, among others. ChatGPT, Claude and Gemini in the browser cannot start a program on your computer, so they cannot use it.",
        },
        {
          q: "Does it cost anything?",
          a: "No. It is free of charge during the beta, commercial use included, and its code is open under the AGPL-3.0 licence. Your assistant has its own plan and its own limits.",
        },
        {
          q: "Do I need to know how to program?",
          a: "No. In Claude Desktop you open one file. The other assistants need one command, which you copy from this page.",
        },
        {
          q: "Can I use the results in a project?",
          a: "As with any analysis program: once you have reviewed the model. Open it in Stabileo, go over supports, sections, loads and combinations, and compare the results that govern with a hand calculation.",
        },
      ],
    },
    pt: {
      title: "Stabileo no seu assistente de IA",
      metaTitle: "Stabileo MCP: análise estrutural no Claude, Codex e Cursor",
      description: "Peça ao Claude, Codex ou Cursor um pórtico, uma laje ou um galpão. O motor aberto do Stabileo calcula no seu computador e desenha os diagramas na conversa.",
      eyebrow: "Stabileo MCP · beta",
      lead: "Descreva uma estrutura como faria com um colega. Seu assistente monta o modelo, o motor do Stabileo calcula no seu computador e os diagramas voltam para a conversa. Um link abre o mesmo modelo no Stabileo, para você continuar o trabalho.",
      action: {
        label: "Instalar",
        to: "install",
      },
      blocks: [
        {
          k: "h",
          t: "Peça assim",
        },
        {
          k: "p",
          t: "Quatro consultas do dia a dia, com os números que o Stabileo dá em cada uma. O que o pedido não diz, como a classe do aço ou os contraventamentos, seu assistente resolve e informa. Seus números podem mudar um pouco.",
        },
        {
          k: "ask",
          t: "Um galpão de aço com 20 m de vão, 30 m de comprimento e 7 m de altura: pilares HEB 240, banzos IPE 200 e terças UPN 140. 0,3 kN/m² de permanente e 0,5 kN/m² de sobrecarga na cobertura. Combine 1,2D + 1,6L e me mostre os esforços normais.",
          answer: "Um modelo de 353 barras, com treliças, pilares, terças e contraventamentos, calculado e desenhado na conversa.",
          figures: [
            ["20,7 t", "de aço"],
            ["−279,7 kN", "maior esforço normal, em um banzo superior"],
            ["51,7 mm", "maior deslocamento vertical com 1,2D + 1,6L"],
          ],
          shot: {
            base: "mcp-shed",
            w: 1600,
            h: 1371,
            alt: "Diagrama de esforços normais do galpão no visualizador que o Stabileo abre dentro da conversa",
          },
        },
        {
          k: "ask",
          t: "Um pórtico com 6 m de vão e 4 m de altura, pilares HEB 200 engastados e viga IPE 300, 15 kN/m de permanente na viga e 10 kN de vento no topo. Para 1,2D + 1,6W outro programa me dá reações verticais de 58,5 kN e 52 kN, e 36,3 kN·m na base direita. Confere?",
          answer: "Cada número recebe seu próprio veredito, com a tolerância usada para julgá-lo.",
          figures: [
            ["58,5 kN", "confere: o Stabileo dá 58,55 kN"],
            ["36,3 kN·m", "mesma magnitude, sinal oposto: verifique a convenção de sinais"],
            ["52 kN", "difere: o Stabileo dá 49,4 kN"],
          ],
          shot: {
            base: "mcp-opinion",
            w: 1600,
            h: 1371,
            alt: "Diagrama de momentos fletores do pórtico com 1,2D + 1,6W no visualizador que o Stabileo abre dentro da conversa",
          },
        },
        {
          k: "ask",
          t: "Uma treliça de banzos paralelos de 24 m, com banzos HEB 100, que recebe 4 kN/m além do peso próprio, metade em cada banzo. Compare alturas de 1,2 a 2,8 m. Qual é a menor que mantém a flecha abaixo de L/500?",
          answer: "Ele calcula as cinco variantes, compara a flecha e o aço de cada uma e responde 1,6 m: o limite é 48 mm.",
          figures: [
            ["1,2 m", "60,0 mm · 1,39 t"],
            ["1,6 m", "36,1 mm · 1,46 t"],
            ["2,0 m", "25,3 mm · 1,53 t"],
            ["2,4 m", "19,7 mm · 1,60 t"],
            ["2,8 m", "16,6 mm · 1,68 t"],
          ],
        },
        {
          k: "ask",
          t: "Uma laje de 6 × 5 m com 16 cm de espessura, sobre vigas de 30 × 40 cm, com uma abertura de escada de 1 × 2 m e 5 kN/m² além do peso próprio. Qual é a flecha, e o que acontece com o momento ao lado da abertura?",
          answer: "Com metade do tamanho de malha a flecha fica igual e o momento no canto da abertura continua crescendo, como em qualquer modelo de elementos finitos. O Stabileo avisa: dimensione com a média em uma faixa e deixe o pico de lado.",
          figures: [
            ["4,8 mm", "de flecha, com malha de 25 cm e com malha de 12,5 cm"],
            ["11,4 kN·m/m", "momento no meio do vão, longe da abertura"],
            ["16,6 → 20,0 kN·m/m", "momento no canto, de uma malha para a outra"],
          ],
          shot: {
            base: "mcp-slab",
            w: 1600,
            h: 1371,
            alt: "Mapa de cores do momento fletor na laje, com o pico em um canto da abertura",
          },
        },
        {
          k: "h",
          t: "Instale",
          id: "install",
        },
        {
          k: "p",
          t: "Grátis durante a beta, inclusive para uso comercial. Não precisa de conta do Stabileo nem de chaves de IA. O Claude Desktop já traz tudo o que é necessário; os outros assistentes precisam do Node.js 20 ou posterior.",
        },
        {
          k: "install",
          labels: {
            desktop: [
              "Baixe a extensão.",
              "Abra o arquivo. Se nada acontecer, arraste-o para Configurações › Extensões no Claude Desktop.",
              "Escolha a pasta dos seus modelos e aceite.",
            ],
            download: "Baixar para o Claude Desktop",
            terminal: "Cole isto em um terminal:",
            cursor: "Adicionar ao Cursor",
            file: "Ou adicione isto em ~/.cursor/mcp.json:",
            copy: "Copiar",
            copied: "Copiado",
            check: "Para verificar se funciona:",
            other: "Outros assistentes",
            otherText: "Qualquer programa que execute servidores MCP locais pode iniciá-lo com este comando:",
          },
        },
        {
          k: "h",
          t: "O que ele diz sobre cada número",
        },
        {
          k: "ul",
          items: [
            "A que caso ou combinação pertence e se inclui o peso próprio.",
            "Se o motor demonstrou um limite para o erro desse número, ou por que não conseguiu.",
            "Se a iteração convergiu. Um resultado fora de equilíbrio fica marcado.",
            "Onde está o máximo: a barra e a posição ao longo dela, ou o ponto da laje.",
          ],
        },
        {
          k: "h",
          t: "O que mais ele faz",
        },
        {
          k: "ul",
          items: [
            "Modos de vibração, flambagem, P-Delta e espectro de resposta, para o caso ou a combinação que você indicar.",
            "Modelos do SAP2000, ETABS, STAAD.Pro, SAF e IFC, de ida e volta. Também compara um modelo do SAP2000 ou ETABS com os resultados desse programa.",
            "Um memorial de cálculo em PDF e um arquivo que repete o cálculo bit a bit em outro computador com a mesma versão.",
            "Um script do OpenSees, para conferir os resultados com outro motor.",
          ],
        },
        {
          k: "h",
          t: "Para onde vai o seu modelo",
        },
        {
          k: "p",
          t: "O cálculo roda no seu computador. O servidor não abre nenhuma conexão com a internet, não envia dados de uso e grava apenas na pasta que você escolher.",
        },
        {
          k: "note",
          t: "Já o seu assistente envia a conversa ao provedor dele: o que você escreve, e o modelo e os resultados que recebe do Stabileo. Se um projeto for confidencial, leia antes os termos desse provedor.",
        },
        {
          k: "h",
          t: "O que fica com você",
        },
        {
          k: "p",
          t: "Ele não verifica barras, ligações nem fundações segundo normas e não gera cargas de vento nem de sismo. As verificações por norma estão no Stabileo PRO, sobre o mesmo modelo. O critério de engenharia e a responsabilidade pelo projeto continuam sendo seus.",
        },
        {
          k: "ext",
          href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
          label: "Documentação e código-fonte",
          t: "Cada ferramenta, seus limites e o que foi testado:",
        },
        {
          k: "link",
          slug: "/integrations",
          t: "Para trocar modelos com outros programas a partir do app:",
        },
      ],
      faqTitle: "Perguntas frequentes",
      faq: [
        {
          q: "Com quais assistentes funciona?",
          a: "Com os que executam servidores MCP locais: Claude Desktop, Claude Code, Codex, Cursor, VS Code e Gemini CLI, entre outros. ChatGPT, Claude e Gemini no navegador não conseguem iniciar um programa no seu computador, por isso não podem usá-lo.",
        },
        {
          q: "Tem algum custo?",
          a: "Não. É grátis durante a beta, inclusive para uso comercial, e o código é aberto sob a licença AGPL-3.0. Seu assistente tem o próprio plano e os próprios limites.",
        },
        {
          q: "Preciso saber programar?",
          a: "Não. No Claude Desktop você abre um arquivo. Os outros assistentes precisam de um comando, que você copia desta página.",
        },
        {
          q: "Posso usar os resultados em um projeto?",
          a: "Como em qualquer programa de análise: depois de revisar o modelo. Abra-o no Stabileo, confira apoios, seções, cargas e combinações, e compare os resultados determinantes com um cálculo manual.",
        },
      ],
    },
  },
};
