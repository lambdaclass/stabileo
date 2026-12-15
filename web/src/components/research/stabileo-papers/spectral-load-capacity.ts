import type { StabileoPaper } from './types';

export const spectralLoadCapacity: StabileoPaper = {
  paperId: 'carrone-2026-spectral-load-capacity',
  folder: 'tier-a/15-spectral-load-capacity-certification',
  lean: 'SpectralLoadCapacity',
  figure: { base: 'stabileo-papers/p15-sensors', w: 1600, h: 739 },
  copy: {
    en: {
      headline: 'What vibration tests can prove about a building’s strength',
      summary: 'Knowing every natural frequency of a building does not fix how much load it can carry before it collapses. The paper proves exactly which vibration measurements do certify the plastic collapse load, and how many sensors, placed where, are enough.',
      idea: [
        'Ambient vibration testing is a common way to monitor aging structures: sensors record how a building sways and the frequencies and mode shapes are extracted. The paper asks what those measurements can certify about safety, for an idealized fixed-base shear building whose stories behave elastic–perfectly plastic, with strength tied to stiffness by a stated law.',
        'A complete list of natural frequencies is not enough. Different buildings share exactly the same frequencies and still collapse under different loads, and the paper bounds that ambiguity exactly.',
        'Mode shapes help, and where the sensors sit matters. Sensors on the first and the top floor fix every stiffness and mass ratio up to one common scale. A block of sensors starting at the base or at the roof works only from an exact number of instrumented floors on: below it, a whole family of different buildings produces the same measurements.',
      ],
      findings: [
        { value: 'Same frequencies', text: 'A complete vibration spectrum does not fix the plastic collapse load. With unit masses and strength proportional to stiffness, two-story buildings with identical frequencies can differ by a factor of exactly 2 in roof-load capacity, and the possible spread grows with the number of stories.' },
        { value: 'Two sensors', text: 'Full mode shapes measured at the first and the top floors fix every stiffness and mass ratio up to scale, with no mass prior; one known mass then fixes them all.' },
        { value: 'Sharp thresholds', text: 'A contiguous array from the base reconstructs every stiffness from max(2, ⌊N/2⌋) instrumented floors, one from the roof from ⌊N/2⌋ + 1, given known masses: the instrumented masses and the total mass above a base array, the instrumented masses of a roof array. Below those numbers (for a base array, from 6 stories up) the reconstruction fails.' },
        { value: 'Two modes', text: 'With two measured modes and known masses, the collapse load can be certified under a stated condition even when the upper-story stiffnesses cannot be recovered.' },
      ],
      figureAlt: 'Two panels. Left: a shear building of N stories fixed at the base, with floor masses and story springs, and a diagram of four measurement models: M1 the complete spectrum, M2 plus static compliance, M3 uncalibrated mode shapes and M4 calibrated frequency responses. Right: the minimum number of output-only sensors against the number of stories, from 2 to 20: a staircase for a contiguous roof array, ⌊N/2⌋ + 1, just above one for a contiguous base array, max(2, ⌊N/2⌋), and a flat line at 2 for sensors at the two ends; markers show exact witnesses and 55-digit Krawczyk witnesses up to N = 9.',
      figureCaption: 'Four measurement models, from the bare spectrum to calibrated frequency responses (left). A contiguous sensor array needs about half the floors, and from 4 stories up a roof array needs one sensor more than a base array; sensors at the two ends need only 2 for any number of stories (right).',
      machine: [
        'The Lean 4 library SpectralLoadCapacity holds 41 proved declarations (38 theorems and 3 lemmas), with 0 sorry.',
        'Several fixed-mass boundary cases, base arrays at N = 7, 8 and 9 and odd roof arrays at N = 5, 7 and 9, are settled by Krawczyk interval proofs carried to 55 digits; N = 6 has an exact integer witness.',
      ],
      numerical: [
        'A first-order analysis of measurement noise, posed as second-order cone programs, gives an O(N²) versus O(1) mode-shape conditioning law on uniform chains, illustrated on synthetic 2D finite-element frames and viaduct piers.',
      ],
      limits: 'The model is an idealized fixed-base shear chain with elastic–perfectly plastic stories and a specified stiffness–strength law. The sensor thresholds are for stiffness reconstruction under the stated mass priors; with every mass fixed, failure just below the threshold is proved for every even-N roof array and otherwise up to N = 9; it remains open for base arrays at N ≥ 10 and odd roof arrays at N ≥ 11. The finite-element frames and viaduct piers are synthetic illustrations, not field data.',
    },
    es: {
      headline: 'Qué pueden demostrar los ensayos de vibración sobre la resistencia de un edificio',
      summary: 'Conocer todas las frecuencias naturales de un edificio no fija cuánta carga puede soportar antes de colapsar. El artículo demuestra con exactitud qué mediciones de vibración sí certifican la carga de colapso plástico, y cuántos sensores, y dónde, alcanzan.',
      idea: [
        'Los ensayos de vibración ambiental son una forma habitual de monitorear estructuras envejecidas: unos sensores registran cómo se mece el edificio y de ahí se extraen las frecuencias y las formas modales. El artículo pregunta qué pueden certificar esas mediciones sobre la seguridad, para un edificio de corte idealizado con base fija, cuyos pisos se comportan como elásticos–perfectamente plásticos, con la resistencia atada a la rigidez por una ley dada.',
        'Una lista completa de frecuencias naturales no alcanza. Edificios distintos comparten exactamente las mismas frecuencias y aun así colapsan con cargas diferentes, y el artículo acota esa ambigüedad con exactitud.',
        'Las formas modales ayudan, y dónde se ponen los sensores importa. Sensores en el primer piso y en el último fijan cada cociente de rigideces y de masas salvo una escala común. Un bloque de sensores que arranca en la base o en la azotea funciona solo a partir de un número exacto de pisos instrumentados: por debajo, una familia entera de edificios distintos produce las mismas mediciones.',
      ],
      findings: [
        { value: 'Mismas frecuencias', text: 'Un espectro de vibración completo no fija la carga de colapso plástico. Con masas unitarias y resistencia proporcional a la rigidez, edificios de dos pisos con frecuencias idénticas pueden diferir en un factor de exactamente 2 en su capacidad ante carga en la azotea, y la dispersión posible crece con el número de pisos.' },
        { value: 'Dos sensores', text: 'Las formas modales completas medidas en el primer piso y en el último fijan cada cociente de rigideces y de masas salvo la escala, sin ningún dato previo de masas; una sola masa conocida las fija todas.' },
        { value: 'Umbrales exactos', text: 'Un arreglo contiguo desde la base reconstruye cada rigidez a partir de max(2, ⌊N/2⌋) pisos instrumentados, y uno desde la azotea a partir de ⌊N/2⌋ + 1, con masas conocidas: las masas instrumentadas y la masa total por encima de un arreglo en la base, las masas instrumentadas de un arreglo en la azotea. Por debajo de esos números (para un arreglo en la base, desde 6 pisos) la reconstrucción falla.' },
        { value: 'Dos modos', text: 'Con dos modos medidos y masas conocidas, la carga de colapso puede certificarse bajo una condición explícita aun cuando las rigideces de los pisos superiores no puedan recuperarse.' },
      ],
      figureAlt: 'Dos paneles. Izquierda: un edificio de corte de N pisos empotrado en la base, con masas de piso y resortes de piso, y un diagrama de cuatro modelos de medición: M1 el espectro completo, M2 más la flexibilidad estática, M3 formas modales sin calibrar y M4 respuestas en frecuencia calibradas. Derecha: el número mínimo de sensores de solo salida contra el número de pisos, de 2 a 20: una escalera para un arreglo contiguo en la azotea, ⌊N/2⌋ + 1, apenas por encima de la de un arreglo contiguo en la base, max(2, ⌊N/2⌋), y una línea plana en 2 para sensores en los dos extremos; los marcadores señalan testigos exactos y testigos de Krawczyk de 55 dígitos hasta N = 9.',
      figureCaption: 'Cuatro modelos de medición, desde el espectro solo hasta respuestas en frecuencia calibradas (izquierda). Un arreglo contiguo de sensores necesita alrededor de la mitad de los pisos, y desde 4 pisos un arreglo en la azotea necesita un sensor más que uno en la base; los sensores en los dos extremos necesitan solo 2 para cualquier número de pisos (derecha).',
      machine: [
        'La biblioteca de Lean 4 SpectralLoadCapacity reúne 41 declaraciones demostradas (38 teoremas y 3 lemas), con 0 sorry.',
        'Varios casos de borde con masas fijas, arreglos en la base con N = 7, 8 y 9 y arreglos impares en la azotea con N = 5, 7 y 9, se resuelven con demostraciones por intervalos de Krawczyk llevadas a 55 dígitos; N = 6 tiene un testigo entero exacto.',
      ],
      numerical: [
        'Un análisis de primer orden del ruido de medición, planteado como programas cónicos de segundo orden, da una ley de condicionamiento de las formas modales O(N²) frente a O(1) en cadenas uniformes, ilustrada con pórticos 2D sintéticos de elementos finitos y pilas de viaducto.',
      ],
      limits: 'El modelo es una cadena de corte idealizada con base fija, pisos elásticos–perfectamente plásticos y una ley rigidez–resistencia dada. Los umbrales de sensores valen para reconstruir rigideces con los supuestos de masas indicados; con todas las masas fijas, la falla justo por debajo del umbral está demostrada para todo arreglo en la azotea con N par y, en los demás casos, hasta N = 9; sigue abierta para arreglos en la base con N ≥ 10 y arreglos impares en la azotea con N ≥ 11. Los pórticos de elementos finitos y las pilas de viaducto son ilustraciones sintéticas, no datos de campo.',
    },
    pt: {
      headline: 'O que ensaios de vibração podem provar sobre a resistência de um edifício',
      summary: 'Conhecer todas as frequências naturais de um edifício não fixa quanta carga ele suporta antes de colapsar. O artigo prova exatamente quais medições de vibração certificam a carga de colapso plástico, e quantos sensores, e onde, bastam.',
      idea: [
        'Os ensaios de vibração ambiente são uma forma comum de monitorar estruturas envelhecidas: sensores registram como o edifício balança e daí se extraem as frequências e as formas modais. O artigo pergunta o que essas medições podem certificar sobre a segurança, para um edifício de cisalhamento idealizado com base engastada, cujos andares se comportam como elásticos–perfeitamente plásticos, com a resistência ligada à rigidez por uma lei dada.',
        'Uma lista completa de frequências naturais não basta. Edifícios diferentes compartilham exatamente as mesmas frequências e ainda assim colapsam sob cargas diferentes, e o artigo limita essa ambiguidade com exatidão.',
        'As formas modais ajudam, e onde os sensores ficam importa. Sensores no primeiro andar e no último fixam cada razão de rigidezes e de massas a menos de uma escala comum. Um bloco de sensores que começa na base ou na cobertura funciona só a partir de um número exato de andares instrumentados: abaixo dele, uma família inteira de edifícios diferentes produz as mesmas medições.',
      ],
      findings: [
        { value: 'Mesmas frequências', text: 'Um espectro de vibração completo não fixa a carga de colapso plástico. Com massas unitárias e resistência proporcional à rigidez, edifícios de dois andares com frequências idênticas podem diferir por um fator de exatamente 2 na capacidade sob carga na cobertura, e a dispersão possível cresce com o número de andares.' },
        { value: 'Dois sensores', text: 'As formas modais completas medidas no primeiro andar e no último fixam cada razão de rigidezes e de massas a menos da escala, sem nenhuma informação prévia de massas; uma única massa conhecida fixa todas.' },
        { value: 'Limiares exatos', text: 'Um arranjo contíguo a partir da base reconstrói cada rigidez a partir de max(2, ⌊N/2⌋) andares instrumentados, e um a partir da cobertura com ⌊N/2⌋ + 1, com massas conhecidas: as massas instrumentadas e a massa total acima de um arranjo na base, as massas instrumentadas de um arranjo na cobertura. Abaixo desses números (para um arranjo na base, a partir de 6 andares) a reconstrução falha.' },
        { value: 'Dois modos', text: 'Com dois modos medidos e massas conhecidas, a carga de colapso pode ser certificada sob uma condição explícita mesmo quando as rigidezes dos andares superiores não podem ser recuperadas.' },
      ],
      figureAlt: 'Dois painéis. Esquerda: um edifício de cisalhamento de N andares engastado na base, com massas de andar e molas de andar, e um diagrama de quatro modelos de medição: M1 o espectro completo, M2 mais a flexibilidade estática, M3 formas modais não calibradas e M4 respostas em frequência calibradas. Direita: o número mínimo de sensores só de saída contra o número de andares, de 2 a 20: uma escada para um arranjo contíguo na cobertura, ⌊N/2⌋ + 1, logo acima da de um arranjo contíguo na base, max(2, ⌊N/2⌋), e uma linha plana em 2 para sensores nas duas extremidades; os marcadores indicam testemunhas exatas e testemunhas de Krawczyk de 55 dígitos até N = 9.',
      figureCaption: 'Quatro modelos de medição, do espectro puro a respostas em frequência calibradas (esquerda). Um arranjo contíguo de sensores precisa de cerca de metade dos andares, e a partir de 4 andares um arranjo na cobertura precisa de um sensor a mais que um na base; sensores nas duas extremidades precisam de só 2 para qualquer número de andares (direita).',
      machine: [
        'A biblioteca em Lean 4 SpectralLoadCapacity reúne 41 declarações provadas (38 teoremas e 3 lemas), com 0 sorry.',
        'Vários casos de fronteira com massas fixas, arranjos na base com N = 7, 8 e 9 e arranjos ímpares na cobertura com N = 5, 7 e 9, são resolvidos por provas intervalares de Krawczyk levadas a 55 dígitos; N = 6 tem uma testemunha inteira exata.',
      ],
      numerical: [
        'Uma análise de primeira ordem do ruído de medição, formulada como programas cônicos de segunda ordem, dá uma lei de condicionamento das formas modais O(N²) contra O(1) em cadeias uniformes, ilustrada em pórticos 2D sintéticos de elementos finitos e pilares de viaduto.',
      ],
      limits: 'O modelo é uma cadeia de cisalhamento idealizada com base engastada, andares elásticos–perfeitamente plásticos e uma lei rigidez–resistência dada. Os limiares de sensores valem para reconstruir rigidezes sob as hipóteses de massa indicadas; com todas as massas fixas, a falha logo abaixo do limiar está provada para todo arranjo na cobertura com N par e, nos demais casos, até N = 9; continua em aberto para arranjos na base com N ≥ 10 e arranjos ímpares na cobertura com N ≥ 11. Os pórticos de elementos finitos e os pilares de viaduto são ilustrações sintéticas, não dados de campo.',
    },
  },
};
