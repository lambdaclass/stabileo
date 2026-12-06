import type { StabileoPaper } from './types';

export const certifiedTrussOptimization: StabileoPaper = {
  paperId: 'carrone-2026-certified-truss-optimization',
  folder: 'tier-a/12-certified-truss-opt',
  lean: 'CertifiedTrussOpt',
  figure: { base: 'stabileo-papers/p12-michell', w: 1600, h: 916 },
  copy: {
    en: {
      headline: 'The lightest truss once bars can buckle, with a certificate',
      summary: 'When slender bars can buckle, the classic Michell layout is no longer the lightest truss, and simply rescaling it can cost up to 39.7% extra weight. This paper certifies global optima and checks every certificate with a verifier proved in Lean 4.',
      idea: [
        'The classic way to find the lightest truss for a load, Michell layout optimization, is a linear program that only checks yield. Real compressed bars also buckle, and buckling makes the problem nonconvex: with geometrically similar cross-sections, the weight a compressed bar needs grows with the square root of its force and the square of its length. Long struts become expensive, and the best layout changes.',
        'The paper certifies global optimality anyway. A chain of lower bounds, from the Michell linear program through a quadratic conic dual to branch-and-bound trees of Positivstellensatz certificates, limits the weight of any feasible truss from below, and an exact rational check of the best design limits it from above. A checker proved in Lean 4 replays every certificate from raw rational coordinates.',
        'A second, separate model class covers elastic trusses, where a stress limit applies only to bars that exist. In Kirsch’s classic 3-bar truss the global optimum sits on a thin branch where one bar vanishes, detached from the interior of the design space, so an optimizer started inside never reaches it.',
      ],
      findings: [
        { value: '+39.7%', text: 'Rescaling the plastic Michell solution until it survives buckling gives designs up to 39.7% heavier than the certified feasible designs, on the 36-bar Michell cantilever.' },
        { value: '11 of 11', text: 'All 11/11 benchmarks, from a single strut to 36-bar cantilevers and Warren and Pratt bridges, are certified to within 0.40% between the lower bound and a feasible design, with 40 to 65 ms of Lean checking each.' },
        { value: '40/7 vs 4', text: 'In Kirsch’s elastic 3-bar truss, the global optimum W* = 4 lies on the branch where the third bar vanishes. The best design with all bars present only reaches 40/7, 42.86% heavier, at a distance of at least √6.' },
        { value: '+48.3%', text: 'Without any branching, the quadratic conic dual alone raises the Michell lower bound by up to 48.3%.' },
      ],
      figureAlt: 'Four truss drawings. Top: a slender 10-bar cantilever, first as the classical Michell layout and then as the certified design with Euler buckling, where a long compressed diagonal gives way to a shorter vertical post. Bottom: a 25-bar Michell cantilever, where buckling splits the long compressed bottom strut into braced shorter segments.',
      figureCaption: 'Once buckling counts, the lightest truss changes shape. Rescaling the Michell layout instead is 7.2% heavier than the certified design on the 10-bar cantilever (top) and 16.8% heavier on the 25-bar one (bottom).',
      machine: [
        'The Lean 4 library CertifiedTrussOpt holds 41 proved declarations (28 theorems and 13 lemmas), with 0 sorry.',
        'Its compiled exact-rational verifier, certchecktruss, accepts all 11 valid certificates and rejects 5/5 tampered ones.',
      ],
      numerical: [
        'Every design is audited in exact rational arithmetic with conservative bar lengths; the floating-point and exact feasible weights agree to within 3.9 × 10⁻⁷.',
        'An interior-started smooth optimizer stalls 15% to 116.6% above the certified weight on 8 of 11 benchmarks, and 63.14% above the exact optimum of the 3-4-5 Kirsch truss.',
      ],
      limits: 'The certified results cover planar trusses under a single load with yield and local Euler buckling, without elastic compatibility, and, as a separate model class, Kirsch’s 3-bar elastic benchmark. Several load cases, elastic compatibility coupled with buckling, global buckling of the whole structure and 3D space trusses are left for future work.',
    },
    es: {
      headline: 'El reticulado más liviano cuando las barras pueden pandear, con certificado',
      summary: 'Cuando las barras esbeltas pueden pandear, el clásico trazado de Michell deja de ser el reticulado más liviano, y reescalarlo sin más puede costar hasta un 39,7% de peso extra. Este artículo certifica óptimos globales y verifica cada certificado con un verificador demostrado en Lean 4.',
      idea: [
        'La forma clásica de encontrar el reticulado más liviano para una carga, la optimización de trazado de Michell, es un programa lineal que solo controla la fluencia. Las barras comprimidas reales también pandean, y el pandeo vuelve el problema no convexo: con secciones geométricamente semejantes, el peso que necesita una barra comprimida crece con la raíz cuadrada de su fuerza y con el cuadrado de su longitud. Los puntales largos se encarecen y el mejor trazado cambia.',
        'Aun así, el artículo certifica la optimalidad global. Una cadena de cotas inferiores, desde el programa lineal de Michell, pasando por un dual cónico cuadrático, hasta árboles de ramificación y acotamiento con certificados Positivstellensatz, acota por debajo el peso de cualquier reticulado factible, y un control racional exacto del mejor diseño lo acota por arriba. Un verificador demostrado en Lean 4 repite cada certificado desde las coordenadas racionales crudas.',
        'Una segunda clase de modelos, separada, cubre los reticulados elásticos, donde un límite de tensión solo se aplica a las barras que existen. En el clásico reticulado de 3 barras de Kirsch, el óptimo global está en una rama delgada donde una barra desaparece, separada del interior del espacio de diseño, así que un optimizador que arranca adentro nunca llega.',
      ],
      findings: [
        { value: '+39,7%', text: 'Reescalar la solución plástica de Michell hasta que resista el pandeo da diseños hasta un 39,7% más pesados que los diseños factibles certificados, en el voladizo de Michell de 36 barras.' },
        { value: '11 de 11', text: 'Los 11/11 casos de prueba, desde un único puntal hasta voladizos de 36 barras y puentes Warren y Pratt, quedan certificados con una diferencia de a lo sumo 0,40% entre la cota inferior y un diseño factible, con 40 a 65 ms de verificación en Lean cada uno.' },
        { value: '40/7 frente a 4', text: 'En el reticulado elástico de 3 barras de Kirsch, el óptimo global W* = 4 está en la rama donde la tercera barra desaparece. El mejor diseño con todas las barras presentes solo llega a 40/7, un 42,86% más pesado, a una distancia de al menos √6.' },
        { value: '+48,3%', text: 'Sin ninguna ramificación, el dual cónico cuadrático por sí solo eleva la cota inferior de Michell hasta un 48,3%.' },
      ],
      figureAlt: 'Cuatro dibujos de reticulados. Arriba: un voladizo esbelto de 10 barras, primero con el trazado clásico de Michell y después con el diseño certificado con pandeo de Euler, donde una diagonal comprimida larga deja lugar a un montante vertical más corto. Abajo: un voladizo de Michell de 25 barras, donde el pandeo divide el largo puntal inferior comprimido en tramos más cortos y arriostrados.',
      figureCaption: 'Cuando cuenta el pandeo, el reticulado más liviano cambia de forma. Reescalar el trazado de Michell en su lugar resulta un 7,2% más pesado que el diseño certificado en el voladizo de 10 barras (arriba) y un 16,8% más pesado en el de 25 (abajo).',
      machine: [
        'La biblioteca de Lean 4 CertifiedTrussOpt reúne 41 declaraciones demostradas (28 teoremas y 13 lemas), con 0 sorry.',
        'Su verificador compilado en aritmética racional exacta, certchecktruss, acepta los 11 certificados válidos y rechaza 5/5 certificados adulterados.',
      ],
      numerical: [
        'Cada diseño se audita en aritmética racional exacta con longitudes de barra conservadoras; los pesos factibles en punto flotante y exactos coinciden dentro de 3,9 × 10⁻⁷.',
        'Un optimizador suave que arranca desde el interior se estanca entre un 15% y un 116,6% por encima del peso certificado en 8 de 11 casos de prueba, y un 63,14% por encima del óptimo exacto del reticulado de Kirsch 3-4-5.',
      ],
      limits: 'Los resultados certificados cubren reticulados planos bajo una sola carga, con fluencia y pandeo local de Euler, sin compatibilidad elástica, y, como clase de modelos aparte, el caso elástico de 3 barras de Kirsch. Varios estados de carga, la compatibilidad elástica acoplada con el pandeo, el pandeo global de toda la estructura y los reticulados espaciales en 3D quedan para trabajos futuros.',
    },
    pt: {
      headline: 'A treliça mais leve quando as barras podem flambar, com certificado',
      summary: 'Quando as barras esbeltas podem flambar, o clássico traçado de Michell deixa de ser a treliça mais leve, e simplesmente reescaloná-lo pode custar até 39,7% de peso extra. Este artigo certifica ótimos globais e confere cada certificado com um verificador provado em Lean 4.',
      idea: [
        'A forma clássica de encontrar a treliça mais leve para uma carga, a otimização de traçado de Michell, é um programa linear que só verifica o escoamento. Barras comprimidas reais também flambam, e a flambagem torna o problema não convexo: com seções geometricamente semelhantes, o peso de que uma barra comprimida precisa cresce com a raiz quadrada de sua força e com o quadrado de seu comprimento. Escoras longas ficam caras e o melhor traçado muda.',
        'Mesmo assim, o artigo certifica a otimalidade global. Uma cadeia de limites inferiores, do programa linear de Michell, passando por um dual cônico quadrático, até árvores de ramificação e poda com certificados Positivstellensatz, limita por baixo o peso de qualquer treliça viável, e uma verificação racional exata do melhor projeto o limita por cima. Um verificador provado em Lean 4 refaz cada certificado a partir das coordenadas racionais brutas.',
        'Uma segunda classe de modelos, separada, cobre treliças elásticas, em que um limite de tensão só vale para as barras que existem. Na clássica treliça de 3 barras de Kirsch, o ótimo global fica num ramo fino em que uma barra desaparece, separado do interior do espaço de projeto, então um otimizador que parte de dentro nunca chega lá.',
      ],
      findings: [
        { value: '+39,7%', text: 'Reescalonar a solução plástica de Michell até ela resistir à flambagem dá projetos até 39,7% mais pesados que os projetos viáveis certificados, no balanço de Michell de 36 barras.' },
        { value: '11 de 11', text: 'Todos os 11/11 casos de teste, de uma única escora a balanços de 36 barras e pontes Warren e Pratt, são certificados com diferença de no máximo 0,40% entre o limite inferior e um projeto viável, com 40 a 65 ms de verificação em Lean cada um.' },
        { value: '40/7 contra 4', text: 'Na treliça elástica de 3 barras de Kirsch, o ótimo global W* = 4 fica no ramo em que a terceira barra desaparece. O melhor projeto com todas as barras presentes só chega a 40/7, 42,86% mais pesado, a uma distância de pelo menos √6.' },
        { value: '+48,3%', text: 'Sem nenhuma ramificação, o dual cônico quadrático sozinho eleva o limite inferior de Michell em até 48,3%.' },
      ],
      figureAlt: 'Quatro desenhos de treliças. Em cima: um balanço esbelto de 10 barras, primeiro com o traçado clássico de Michell e depois com o projeto certificado com flambagem de Euler, em que uma diagonal comprimida longa dá lugar a um montante vertical mais curto. Embaixo: um balanço de Michell de 25 barras, em que a flambagem divide a longa escora inferior comprimida em trechos mais curtos e contraventados.',
      figureCaption: 'Quando a flambagem conta, a treliça mais leve muda de forma. Reescalonar o traçado de Michell no lugar dela fica 7,2% mais pesado que o projeto certificado no balanço de 10 barras (em cima) e 16,8% mais pesado no de 25 (embaixo).',
      machine: [
        'A biblioteca em Lean 4 CertifiedTrussOpt reúne 41 declarações provadas (28 teoremas e 13 lemas), com 0 sorry.',
        'Seu verificador compilado em aritmética racional exata, certchecktruss, aceita os 11 certificados válidos e rejeita 5/5 certificados adulterados.',
      ],
      numerical: [
        'Cada projeto é auditado em aritmética racional exata com comprimentos de barra conservadores; os pesos viáveis em ponto flutuante e exatos coincidem dentro de 3,9 × 10⁻⁷.',
        'Um otimizador suave que parte do interior estaciona entre 15% e 116,6% acima do peso certificado em 8 de 11 casos de teste, e 63,14% acima do ótimo exato da treliça de Kirsch 3-4-5.',
      ],
      limits: 'Os resultados certificados cobrem treliças planas sob uma única carga, com escoamento e flambagem local de Euler, sem compatibilidade elástica, e, como classe de modelos à parte, o caso elástico de 3 barras de Kirsch. Vários casos de carga, a compatibilidade elástica acoplada à flambagem, a flambagem global da estrutura inteira e treliças espaciais em 3D ficam para trabalhos futuros.',
    },
  },
};
