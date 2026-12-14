import type { StabileoPaper } from './types';

export const singularStiffnessLimits: StabileoPaper = {
  paperId: 'carrone-2026-singular-stiffness-limits',
  folder: 'tier-a/03-dynamic-drucker-prager',
  lean: null,
  figure: { base: 'stabileo-papers/p03-flywheel', w: 1600, h: 739 },
  copy: {
    en: {
      headline: 'A perfectly rigid base is not a safe simplification under shaking',
      summary: 'Under shaking of bounded energy, letting the base of a frame become rigid is a singular limit: the energy needed to reach a displacement jumps by at least a mass ratio, and the predicted collapse mechanism can reverse.',
      idea: [
        'Static limit analysis has a reassuring rule: the collapse load does not depend on elastic stiffness, so stiff parts can be treated as rigid. Frame models do this all the time with stiff bases and lower stories.',
        'This paper asks what happens when the shaking is the worst possible for a given energy, measured by Arias intensity. On a two-mass frame, an elastic base carrying a rigid-plastic top, it proves that a base with any finite stiffness acts as a flywheel: the shaking pumps energy through the base into the top. As the base stiffens, the energy needed to push the top a given distance tends to a value set by the total mass, while a truly rigid base needs at least the value set by the top mass alone.',
        'So the rigid model asks for more energy than any slightly flexible one, by at least the ratio (m1 + m2)/m2, which can be as large as you like. The same flywheel effect can move collapse from a weak base to the upper stories, the opposite of what a rigid-plastic model of a base-weak frame predicts, because in that model the upper stories stay locked.',
      ],
      findings: [
        { value: 'Mass ratio', text: 'The jump at a rigid base, proved exactly for the two-mass frame: the limiting energy with a stiffening elastic base sits below the rigid-plastic value by at least the factor (m1 + m2)/m2, which is unbounded.' },
        { value: '11.23×', text: 'From rest, elastoplastic trajectories of code-tapered shear frames of up to 15 stories undercut the proved rigid-plastic energy floors by up to 11.23 times (3.87 times with symmetric yield), and 2D walls by 1.80 and 1.28 times.' },
        { value: '6.53×', text: 'Collapse confined to the upper stories, the reverse of the base mechanism the rigid-plastic model locks in, at up to 6.53 times below that model’s proved floor; it is certified in continuous time on the 2-story specimen.' },
        { value: '69.8%', text: 'Across 149 scaled historical records from 21 earthquakes, top-story plastic drift exceeds base drift on 69.8% of records in a base-weak 10-story frame (73.2% at a common first-yield ductility of 2.50), and on 37.6% (61.1%) even in a frame weaker at the base than the ASCE 7-22 lateral force distributions.' },
      ],
      figureAlt: 'Two panels. Left: a two-mass frame drawn twice, once with a rigid base where only the top mass slides, and once with a spring-and-damper base that acts as a flywheel and pumps the top slider, with the proved energy jump (m1 + m2)/m2 between them. Right: a stiffening sweep on a 5-story shear frame in which the normalized energy stays 3.97 to 4.03 times below the proved rigid-plastic floor of 8, with an inset showing the exact two-mass cycle.',
      figureCaption: 'A perfectly rigid base lets only the top slide; any finite stiffness turns the base into a flywheel that feeds the top, so the rigid model overstates the energy needed by the mass ratio (left). A stiffening sweep on a 5-story frame stays about 4 times below the rigid-plastic floor (right).',
      machine: [
        'This paper has no Lean 4 library: its theorems are proved by hand in the manuscript, which states which results are complete proofs and which remain open.',
      ],
      numerical: [
        'Code-tapered shear frames of up to 15 stories, 12-DOF Timoshenko walls and 36-DOF Q4 plane-stress walls certified in exact arithmetic over ℚ(√3); the 2-story inversion is certified to continuous-time machine precision by exact piecewise-analytic event-driven integration.',
        '149 scaled historical accelerograms from 21 earthquakes, under mass-proportional and Rayleigh damping (67.1% against 69.8% for the base-weak 10-story frame).',
      ],
      limits: 'The proofs cover multi-degree-of-freedom and finite-element models with perfect plasticity. The base-locking theorem assumes mass-proportional damping, and the singular limit relies on growing durations and unrestricted frequencies, so a fixed duration cap breaks it. Extending the exact two-mass result to general frames with a finite top stiffness remains open, and the paper does not claim to explain specific historical collapses.',
    },
    es: {
      headline: 'Una base perfectamente rígida no es una simplificación segura bajo una sacudida',
      summary: 'Bajo una sacudida de energía acotada, dejar que la base de un pórtico se vuelva rígida es un límite singular: la energía necesaria para alcanzar un desplazamiento salta al menos en un cociente de masas, y el mecanismo de colapso previsto puede invertirse.',
      idea: [
        'El análisis límite estático tiene una regla tranquilizadora: la carga de colapso no depende de la rigidez elástica, así que las partes rígidas pueden tratarse como infinitamente rígidas. Los modelos de pórticos lo hacen todo el tiempo con bases y pisos inferiores muy rígidos.',
        'Este artículo pregunta qué pasa cuando la sacudida es la peor posible para una energía dada, medida con la intensidad de Arias. En un pórtico de dos masas, una base elástica que carga una parte superior rígido-plástica, demuestra que una base con cualquier rigidez finita actúa como un volante de inercia: la sacudida bombea energía a través de la base hacia arriba. A medida que la base se rigidiza, la energía necesaria para empujar la parte superior una distancia dada tiende a un valor fijado por la masa total, mientras que una base realmente rígida necesita al menos el valor fijado solo por la masa superior.',
        'Entonces el modelo rígido pide más energía que cualquiera apenas flexible, al menos en el cociente (m1 + m2)/m2, que puede ser tan grande como quieras. El mismo efecto de volante puede llevar el colapso desde una base débil hacia los pisos superiores, lo contrario de lo que predice un modelo rígido-plástico de un pórtico débil en la base, porque en ese modelo los pisos superiores quedan trabados.',
      ],
      findings: [
        { value: 'Cociente de masas', text: 'El salto en una base rígida, demostrado en forma exacta para el pórtico de dos masas: la energía límite con una base elástica que se rigidiza queda por debajo del valor rígido-plástico al menos en el factor (m1 + m2)/m2, que no está acotado.' },
        { value: '11,23×', text: 'Desde el reposo, las trayectorias elastoplásticas de pórticos de corte con disminución reglamentaria de hasta 15 pisos quedan hasta 11,23 veces por debajo de los pisos de energía rígido-plásticos demostrados (3,87 veces con fluencia simétrica), y los muros 2D, 1,80 y 1,28 veces.' },
        { value: '6,53×', text: 'Colapso confinado a los pisos superiores, lo inverso del mecanismo de base que el modelo rígido-plástico deja fijo, hasta 6,53 veces por debajo del piso demostrado de ese modelo; está certificado en tiempo continuo en el ejemplar de 2 pisos.' },
        { value: '69,8%', text: 'En 149 registros históricos escalados de 21 terremotos, la deriva plástica del último piso supera a la de la base en el 69,8% de los registros en un pórtico de 10 pisos débil en la base (73,2% con una ductilidad común de primera fluencia de 2,50), y en el 37,6% (61,1%) incluso en un pórtico más débil en la base que las distribuciones de fuerza lateral de ASCE 7-22.' },
      ],
      figureAlt: 'Dos paneles. Izquierda: un pórtico de dos masas dibujado dos veces, una con base rígida donde solo desliza la masa superior, y otra con una base de resorte y amortiguador que actúa como volante de inercia y bombea al deslizador superior, con el salto de energía demostrado (m1 + m2)/m2 entre ambas. Derecha: un barrido de rigidización en un pórtico de corte de 5 pisos donde la energía normalizada queda entre 3,97 y 4,03 veces por debajo del piso rígido-plástico demostrado de 8, con un recuadro que muestra el ciclo exacto de dos masas.',
      figureCaption: 'Una base perfectamente rígida deja deslizar solo la parte superior; cualquier rigidez finita convierte la base en un volante que alimenta la parte de arriba, así que el modelo rígido exagera la energía necesaria en el cociente de masas (izquierda). Un barrido de rigidez en un pórtico de 5 pisos queda unas 4 veces por debajo del piso rígido-plástico (derecha).',
      machine: [
        'Este artículo no tiene biblioteca de Lean 4: sus teoremas se demuestran a mano en el manuscrito, que indica cuáles resultados son demostraciones completas y cuáles siguen abiertos.',
      ],
      numerical: [
        'Pórticos de corte con disminución reglamentaria de hasta 15 pisos, muros de Timoshenko de 12 grados de libertad y muros Q4 en tensión plana de 36 grados de libertad certificados en aritmética exacta sobre ℚ(√3); la inversión en 2 pisos está certificada con precisión de máquina en tiempo continuo mediante integración exacta por eventos, analítica por tramos.',
        '149 acelerogramas históricos escalados de 21 terremotos, con amortiguamiento proporcional a la masa y de Rayleigh (67,1% contra 69,8% para el pórtico de 10 pisos débil en la base).',
      ],
      limits: 'Las demostraciones cubren modelos de varios grados de libertad y de elementos finitos con plasticidad perfecta. El teorema de traba en la base supone amortiguamiento proporcional a la masa, y el límite singular depende de duraciones crecientes y frecuencias sin restricción, así que un tope fijo de duración lo rompe. Extender el resultado exacto de dos masas a pórticos generales con rigidez superior finita sigue abierto, y el artículo no pretende explicar colapsos históricos concretos.',
    },
    pt: {
      headline: 'Uma base perfeitamente rígida não é uma simplificação segura sob vibração',
      summary: 'Sob vibração de energia limitada, deixar a base de um pórtico ficar rígida é um limite singular: a energia necessária para atingir um deslocamento salta pelo menos por uma razão de massas, e o mecanismo de colapso previsto pode se inverter.',
      idea: [
        'A análise limite estática tem uma regra tranquilizadora: a carga de colapso não depende da rigidez elástica, então partes rígidas podem ser tratadas como infinitamente rígidas. Os modelos de pórticos fazem isso o tempo todo com bases e andares inferiores muito rígidos.',
        'Este artigo pergunta o que acontece quando a vibração é a pior possível para uma energia dada, medida pela intensidade de Arias. Num pórtico de duas massas, uma base elástica que carrega um topo rígido-plástico, ele prova que uma base com qualquer rigidez finita age como um volante de inércia: a vibração bombeia energia pela base até o topo. À medida que a base enrijece, a energia necessária para empurrar o topo por uma distância dada tende a um valor fixado pela massa total, enquanto uma base realmente rígida precisa de pelo menos o valor fixado apenas pela massa do topo.',
        'Então o modelo rígido pede mais energia que qualquer um levemente flexível, pelo menos pela razão (m1 + m2)/m2, que pode ser tão grande quanto se queira. O mesmo efeito de volante pode levar o colapso de uma base fraca para os andares superiores, o oposto do que prevê um modelo rígido-plástico de um pórtico fraco na base, porque nesse modelo os andares superiores ficam travados.',
      ],
      findings: [
        { value: 'Razão de massas', text: 'O salto numa base rígida, provado de forma exata para o pórtico de duas massas: a energia limite com uma base elástica que enrijece fica abaixo do valor rígido-plástico pelo menos pelo fator (m1 + m2)/m2, que é ilimitado.' },
        { value: '11,23×', text: 'A partir do repouso, trajetórias elastoplásticas de pórticos de cisalhamento com redução normativa de até 15 andares ficam até 11,23 vezes abaixo dos pisos de energia rígido-plásticos provados (3,87 vezes com escoamento simétrico), e paredes 2D, 1,80 e 1,28 vez.' },
        { value: '6,53×', text: 'Colapso confinado aos andares superiores, o inverso do mecanismo de base que o modelo rígido-plástico fixa, até 6,53 vezes abaixo do piso provado desse modelo; ele é certificado em tempo contínuo no exemplar de 2 andares.' },
        { value: '69,8%', text: 'Em 149 registros históricos escalados de 21 terremotos, a deriva plástica do último andar supera a da base em 69,8% dos registros num pórtico de 10 andares fraco na base (73,2% com uma ductilidade comum de primeiro escoamento de 2,50), e em 37,6% (61,1%) mesmo num pórtico mais fraco na base que as distribuições de força lateral da ASCE 7-22.' },
      ],
      figureAlt: 'Dois painéis. Esquerda: um pórtico de duas massas desenhado duas vezes, uma com base rígida em que só desliza a massa do topo, e outra com uma base de mola e amortecedor que age como volante de inércia e bombeia o deslizador do topo, com o salto de energia provado (m1 + m2)/m2 entre elas. Direita: uma varredura de enrijecimento num pórtico de cisalhamento de 5 andares em que a energia normalizada fica entre 3,97 e 4,03 vezes abaixo do piso rígido-plástico provado de 8, com um detalhe que mostra o ciclo exato de duas massas.',
      figureCaption: 'Uma base perfeitamente rígida deixa deslizar só o topo; qualquer rigidez finita transforma a base num volante que alimenta o topo, então o modelo rígido exagera a energia necessária pela razão de massas (esquerda). Uma varredura de rigidez num pórtico de 5 andares fica cerca de 4 vezes abaixo do piso rígido-plástico (direita).',
      machine: [
        'Este artigo não tem biblioteca em Lean 4: seus teoremas são provados à mão no manuscrito, que indica quais resultados são provas completas e quais continuam em aberto.',
      ],
      numerical: [
        'Pórticos de cisalhamento com redução normativa de até 15 andares, paredes de Timoshenko com 12 graus de liberdade e paredes Q4 em estado plano de tensão com 36 graus de liberdade certificadas em aritmética exata sobre ℚ(√3); a inversão em 2 andares é certificada com precisão de máquina em tempo contínuo por integração exata por eventos, analítica por trechos.',
        '149 acelerogramas históricos escalados de 21 terremotos, com amortecimento proporcional à massa e de Rayleigh (67,1% contra 69,8% para o pórtico de 10 andares fraco na base).',
      ],
      limits: 'As provas cobrem modelos com vários graus de liberdade e de elementos finitos com plasticidade perfeita. O teorema de travamento na base supõe amortecimento proporcional à massa, e o limite singular depende de durações crescentes e frequências sem restrição, então um teto fixo de duração o quebra. Estender o resultado exato de duas massas a pórticos gerais com rigidez finita no topo continua em aberto, e o artigo não pretende explicar colapsos históricos específicos.',
    },
  },
};
