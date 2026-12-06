import type { StabileoPaper } from './types';

export const noPreviewIsolation: StabileoPaper = {
  paperId: 'carrone-2026-no-preview-isolation',
  folder: 'tier-a/16-price-of-no-preview-isolation',
  lean: 'NoPreviewIsolation',
  figure: { base: 'stabileo-papers/p16-no-preview', w: 1600, h: 743 },
  copy: {
    en: {
      headline: 'What it costs an isolator to see the earthquake late',
      summary: 'An active base isolator that cannot see the ground motion ahead must brake much harder to stay inside its gap, and with even a short delay there is a sharp gap width below which no force at all can keep it off the wall.',
      idea: [
        'Base-isolated hospitals and data centers rest on flexible bearings inside a moat, a gap that lets the building slide during an earthquake without striking the retaining wall. Engineers hope that actuators at the isolation level, pushing on the building as the shaking unfolds, could let them build a narrower moat.',
        'The catch is information. A ground pulse can keep pushing or reverse at any moment, and a controller that sees only the past has to hedge. The paper measures that hedge against an oracle that knows the whole record in advance. For an idealized isolator with no preview and a 0.25 m gap, an exact rational certificate shows that when the pulse may reverse at any time in a window, the worst-case effort ratio is at least 19.80% higher than when only the two extreme pulses are possible.',
        'A delay makes it worse. If the controller sees the ground motion even slightly late, two pulses that have started to differ still get the same command, and their paths drift apart in a way no force can undo. Below a gap width set by that drift, hitting the wall is unavoidable. Just above it, the braking effort grows like 1/δ, where δ is the extra clearance: over the continuum of pulses the constant is exactly v²/4, with v the speed at which the two paths separate, twice the v²/8 of the two extreme pulses.',
      ],
      findings: [
        { value: '≥ 19.80%', text: 'How much higher the worst-case effort ratio against the oracle is when the pulse may reverse at any time in its window rather than only at the two extremes, with no preview and a 0.25 m gap.' },
        { value: 'Hard floor', text: 'With an observation delay that meets the paper’s conditions, there is a gap width below which no finite force keeps the isolator off the wall.' },
        { value: 'Exactly twice', text: 'Just above that floor, the braking effort grows like v²/(4δ) over the continuum of pulses, exactly twice the v²/(8δ) of the two extreme pulses.' },
        { value: '8.6 → 1.5', text: 'Median ratio of peak actuator force to the oracle’s on the strongly shaken records among 83 held-out ground motions, with a 0.30 m gap: about 8.6 with no preview and about 1.5 with a 2-second preview. A numerical result for the tested controllers, not a theorem.' },
      ],
      figureAlt: 'Two plots for three test cases: two idealized pure-inertia isolators, with no spring and no damping, with observation delays of 0.15 and 0.20 seconds, and a damped isolator with a 2.5-second period, 5% damping and a 0.15-second delay. Left: on logarithmic axes, the certified braking effort against the clearance margin above the blind threshold. Every case approaches straight lines of slope −1, so the effort grows like one over the margin, and the line for the full continuum of pulses sits a factor of 2 above the line for the two extreme pulses. Right: the margin times the effort ratio against the oracle, which levels off at the two-pulse limit, with the continuum bounds marked at least 2.028, 2.044 and 2.084 times higher.',
      figureCaption: 'Just above the hard threshold set by a short observation delay, the braking effort grows like one over the clearance margin, and over the full continuum of pulses it is exactly twice the two-pulse value (left). The effort ratio against the oracle grows by a factor above 2 as well, given numerical bounds on the oracle (right).',
      machine: [
        'The Lean 4 library NoPreviewIsolation holds 76 proved theorems in 4 files, with 0 sorry.',
        'It checks the exact rational certificate behind the 19.80% (a ratio above 1.9118793735), that every pulse in the family carries the same energy, the exact blind thresholds of the pure-inertia test cases and the algebra of the factor of 2. Analytic steps such as weak-* compactness are proved by hand in the manuscript.',
      ],
      numerical: [
        'The 83 held-out records come from 11 earthquakes, in a catalog of 149 records from 21 earthquakes; the controllers were tuned on 66 records from 10 other earthquakes, and the preview is the exact future ground motion. The drop from about 8.6 to about 1.5 is numerical and conditional: it holds for these controller configurations, whose horizon and tuning change together with the preview, and it is not a theorem.',
      ],
      limits: 'A linear single-degree-of-freedom isolator between rigid walls, without impact, superstructure flexibility or bearing nonlinearity. The theorems use an idealized family of smooth pulses identified without noise, and the earthquake study feeds exact preview from processed records rather than real sensor arrays. The exact constants hold for delayed observation; for actuator delay and sampled control they are lower bounds.',
    },
    es: {
      headline: 'Lo que le cuesta a un aislador ver tarde el terremoto',
      summary: 'Un aislador sísmico activo que no puede ver de antemano el movimiento del suelo tiene que frenar mucho más fuerte para mantenerse dentro de su junta, y con una demora aunque sea corta aparece un ancho de junta preciso por debajo del cual ninguna fuerza evita el golpe contra el muro.',
      idea: [
        'Los hospitales y centros de datos con aislación sísmica se apoyan en aisladores flexibles dentro de un foso, una junta que deja deslizar al edificio durante un terremoto sin que golpee el muro de contención. Los ingenieros esperan que unos actuadores en el nivel de aislación, que empujan al edificio mientras transcurre el sismo, permitan construir un foso más angosto.',
        'El problema es la información. Un pulso del suelo puede seguir empujando o invertirse en cualquier momento, y un controlador que solo ve el pasado tiene que cubrirse. El artículo mide ese costo frente a un oráculo que conoce todo el registro de antemano. Para un aislador idealizado sin anticipación y con una junta de 0,25 m, un certificado racional exacto muestra que, cuando el pulso puede invertirse en cualquier instante de una ventana, el cociente de esfuerzo en el peor caso es al menos 19,80% mayor que cuando solo son posibles los dos pulsos extremos.',
        'Una demora lo empeora. Si el controlador ve el movimiento del suelo aunque sea un poco tarde, dos pulsos que ya empezaron a diferir reciben la misma orden, y sus trayectorias se separan de un modo que ninguna fuerza puede deshacer. Por debajo de un ancho de junta fijado por esa deriva, el golpe contra el muro es inevitable. Justo por encima, el esfuerzo de frenado crece como 1/δ, donde δ es la holgura adicional: sobre el continuo de pulsos la constante es exactamente v²/4, con v la velocidad a la que se separan las dos trayectorias, el doble del v²/8 de los dos pulsos extremos.',
      ],
      findings: [
        { value: '≥ 19,80%', text: 'Cuánto sube el cociente de esfuerzo en el peor caso frente al oráculo cuando el pulso puede invertirse en cualquier instante de su ventana y no solo en los dos extremos, sin anticipación y con una junta de 0,25 m.' },
        { value: 'Piso duro', text: 'Con una demora de observación que cumple las condiciones del artículo, hay un ancho de junta por debajo del cual ninguna fuerza finita mantiene al aislador lejos del muro.' },
        { value: 'Exactamente el doble', text: 'Justo por encima de ese piso, el esfuerzo de frenado crece como v²/(4δ) sobre el continuo de pulsos, exactamente el doble del v²/(8δ) de los dos pulsos extremos.' },
        { value: '8,6 → 1,5', text: 'Mediana del cociente entre la fuerza pico del actuador y la del oráculo en los registros de sacudida fuerte entre 83 movimientos del suelo reservados, con una junta de 0,30 m: cerca de 8,6 sin anticipación y cerca de 1,5 con 2 segundos de anticipación. Un resultado numérico para los controladores probados, no un teorema.' },
      ],
      figureAlt: 'Dos gráficos para tres casos de prueba: dos aisladores idealizados de inercia pura, sin resorte ni amortiguamiento, con demoras de observación de 0,15 y 0,20 segundos, y un aislador amortiguado con período de 2,5 segundos, 5% de amortiguamiento y una demora de 0,15 segundos. Izquierda: en ejes logarítmicos, el esfuerzo de frenado certificado contra la holgura por encima del umbral ciego. Cada caso se acerca a rectas de pendiente −1, así que el esfuerzo crece como uno sobre la holgura, y la recta del continuo completo de pulsos queda un factor 2 por encima de la de los dos pulsos extremos. Derecha: la holgura por el cociente de esfuerzo frente al oráculo, que se estabiliza en el límite de dos pulsos, con las cotas del continuo marcadas al menos 2,028, 2,044 y 2,084 veces más arriba.',
      figureCaption: 'Justo por encima del umbral duro que fija una demora de observación corta, el esfuerzo de frenado crece como uno sobre la holgura, y sobre el continuo completo de pulsos es exactamente el doble del valor de dos pulsos (izquierda). El cociente de esfuerzo frente al oráculo también crece por un factor mayor que 2, dadas cotas numéricas del oráculo (derecha).',
      machine: [
        'La biblioteca de Lean 4 NoPreviewIsolation reúne 76 teoremas demostrados en 4 archivos, con 0 sorry.',
        'Verifica el certificado racional exacto detrás del 19,80% (un cociente mayor que 1,9118793735), que todos los pulsos de la familia llevan la misma energía, los umbrales ciegos exactos de los casos de inercia pura y el álgebra del factor 2. Los pasos analíticos, como la compacidad débil-*, se demuestran a mano en el manuscrito.',
      ],
      numerical: [
        'Los 83 registros reservados vienen de 11 terremotos, dentro de un catálogo de 149 registros de 21 terremotos; los controladores se ajustaron con 66 registros de otros 10 terremotos, y la anticipación es el movimiento futuro exacto del suelo. La caída de cerca de 8,6 a cerca de 1,5 es numérica y condicional: vale para estas configuraciones de controlador, cuyo horizonte y ajuste cambian junto con la anticipación, y no es un teorema.',
      ],
      limits: 'Un aislador lineal de un grado de libertad entre muros rígidos, sin impacto, sin flexibilidad de la superestructura ni no linealidad de los aisladores. Los teoremas usan una familia idealizada de pulsos suaves identificados sin ruido, y el estudio con terremotos da una anticipación exacta a partir de registros procesados, no de redes reales de sensores. Las constantes exactas valen para observación demorada; para demora del actuador y control muestreado son cotas inferiores.',
    },
    pt: {
      headline: 'O que custa a um isolador ver o terremoto tarde',
      summary: 'Um isolador sísmico ativo que não consegue ver o movimento do solo com antecedência precisa frear com muito mais força para ficar dentro da sua folga, e com qualquer atraso, mesmo curto, surge uma largura de folga precisa abaixo da qual nenhuma força evita a batida contra o muro.',
      idea: [
        'Hospitais e centros de dados com isolamento sísmico se apoiam em aparelhos flexíveis dentro de um fosso, uma folga que deixa o edifício deslizar durante um terremoto sem bater no muro de contenção. Os engenheiros esperam que atuadores no nível do isolamento, empurrando o edifício enquanto o sismo acontece, permitam construir um fosso mais estreito.',
        'O problema é a informação. Um pulso do solo pode continuar empurrando ou se inverter a qualquer momento, e um controlador que só vê o passado precisa se proteger. O artigo mede esse custo contra um oráculo que conhece o registro inteiro de antemão. Para um isolador idealizado sem antecipação e com folga de 0,25 m, um certificado racional exato mostra que, quando o pulso pode se inverter em qualquer instante de uma janela, a razão de esforço no pior caso é pelo menos 19,80% maior do que quando só os dois pulsos extremos são possíveis.',
        'Um atraso piora tudo. Se o controlador vê o movimento do solo mesmo um pouco tarde, dois pulsos que já começaram a diferir recebem o mesmo comando, e suas trajetórias se afastam de um jeito que nenhuma força consegue desfazer. Abaixo de uma largura de folga fixada por essa deriva, a batida no muro é inevitável. Logo acima, o esforço de frenagem cresce como 1/δ, onde δ é a folga extra: sobre o contínuo de pulsos a constante é exatamente v²/4, com v a velocidade com que as duas trajetórias se separam, o dobro do v²/8 dos dois pulsos extremos.',
      ],
      findings: [
        { value: '≥ 19,80%', text: 'Quanto sobe a razão de esforço no pior caso contra o oráculo quando o pulso pode se inverter em qualquer instante da sua janela, e não só nos dois extremos, sem antecipação e com folga de 0,25 m.' },
        { value: 'Piso rígido', text: 'Com um atraso de observação que cumpre as condições do artigo, existe uma largura de folga abaixo da qual nenhuma força finita mantém o isolador longe do muro.' },
        { value: 'Exatamente o dobro', text: 'Logo acima desse piso, o esforço de frenagem cresce como v²/(4δ) sobre o contínuo de pulsos, exatamente o dobro do v²/(8δ) dos dois pulsos extremos.' },
        { value: '8,6 → 1,5', text: 'Mediana da razão entre a força de pico do atuador e a do oráculo nos registros de forte agitação entre 83 movimentos do solo reservados, com folga de 0,30 m: cerca de 8,6 sem antecipação e cerca de 1,5 com 2 segundos de antecipação. Um resultado numérico para os controladores testados, não um teorema.' },
      ],
      figureAlt: 'Dois gráficos para três casos de teste: dois isoladores idealizados de inércia pura, sem mola e sem amortecimento, com atrasos de observação de 0,15 e 0,20 segundo, e um isolador amortecido com período de 2,5 segundos, 5% de amortecimento e atraso de 0,15 segundo. Esquerda: em eixos logarítmicos, o esforço de frenagem certificado contra a folga acima do limiar cego. Cada caso se aproxima de retas de inclinação −1, então o esforço cresce como um sobre a folga, e a reta do contínuo completo de pulsos fica um fator 2 acima da reta dos dois pulsos extremos. Direita: a folga vezes a razão de esforço contra o oráculo, que se estabiliza no limite de dois pulsos, com as cotas do contínuo marcadas pelo menos 2,028, 2,044 e 2,084 vezes mais acima.',
      figureCaption: 'Logo acima do limiar rígido fixado por um atraso de observação curto, o esforço de frenagem cresce como um sobre a folga, e sobre o contínuo completo de pulsos é exatamente o dobro do valor de dois pulsos (esquerda). A razão de esforço contra o oráculo também cresce por um fator maior que 2, dadas cotas numéricas do oráculo (direita).',
      machine: [
        'A biblioteca em Lean 4 NoPreviewIsolation reúne 76 teoremas provados em 4 arquivos, com 0 sorry.',
        'Ela verifica o certificado racional exato por trás dos 19,80% (uma razão acima de 1,9118793735), que todos os pulsos da família carregam a mesma energia, os limiares cegos exatos dos casos de inércia pura e a álgebra do fator 2. Passos analíticos como a compacidade fraca-* são provados à mão no manuscrito.',
      ],
      numerical: [
        'Os 83 registros reservados vêm de 11 terremotos, num catálogo de 149 registros de 21 terremotos; os controladores foram ajustados com 66 registros de outros 10 terremotos, e a antecipação é o movimento futuro exato do solo. A queda de cerca de 8,6 para cerca de 1,5 é numérica e condicional: vale para essas configurações de controlador, cujo horizonte e ajuste mudam junto com a antecipação, e não é um teorema.',
      ],
      limits: 'Um isolador linear de um grau de liberdade entre muros rígidos, sem impacto, sem flexibilidade da superestrutura nem não linearidade dos aparelhos. Os teoremas usam uma família idealizada de pulsos suaves identificados sem ruído, e o estudo com terremotos fornece antecipação exata a partir de registros processados, não de redes reais de sensores. As constantes exatas valem para observação atrasada; para atraso do atuador e controle amostrado são cotas inferiores.',
    },
  },
};
