import type { StabileoPaper } from './types';

export const tensegrityCables: StabileoPaper = {
  paperId: 'carrone-2026-tensegrity-cables',
  folder: 'tier-b/13-tensegrity-cables',
  lean: 'TensegrityCables',
  figure: { base: 'stabileo-papers/p13-snapback', w: 1600, h: 770 },
  copy: {
    en: {
      headline: 'Proving tensegrities stable, exactly, and bounding cable snap-back',
      summary: 'Tensegrities stay stiff only because their cables are prestressed, so a rounding error can call a floppy one stable. The paper checks their stability in exact rational arithmetic with a checker proved in Lean 4, and bounds what happens when a pair of cables goes slack during shaking.',
      idea: [
        'A tensegrity is a web of struts in compression held together by cables in tension. Many have too few members to be rigid by counting alone: they stay stiff only through their prestress, which lives in a matrix of member forces called the stress matrix. Checking its rank and eigenvalues in floating point can misclassify a structure because of roundoff.',
        'The first part checks Connelly’s superstability theorem straight from rational node coordinates, with exact factorizations and witnesses and no rounding anywhere. Classical 3D tensegrities, usually written with irrational angles, get exact rational versions, and a small checker proved in Lean 4 accepts or rejects each certificate.',
        'The second part is about dynamics. A cable cannot push: when shaking moves the structure past its prestress, one cable of an opposing pair goes slack and the pair loses half its stiffness. The paper proves how much shaking energy that takes, and what tension builds up when the slack cable snaps taut again.',
      ],
      findings: [
        { value: '8 of 8', text: 'The certificate checker certchecktensegrity accepts 8/8 canonical 2D and 3D tensegrity and cable-dome benchmarks, straight from rational coordinates, in 67–119 ms.' },
        { value: '4 of 4', text: 'It rejects 4/4 tampered certificates: a moved node, a negated pivot, a cable with the wrong sign and a rank-deficient witness.' },
        { value: 'Up to 2×', text: 'Linear taut-cable formulas exceed the proved energy lower bounds for a slackening cable pair by factors between 1 and 2 that approach 2×, so they can overstate the energy needed.' },
        { value: '−50%', text: 'When one cable of a symmetric opposing pair goes slack, the tangent stiffness drops by 50%, which breaks the usual linear taut-cable disturbance bounds.' },
      ],
      figureAlt: 'Two plots. Left: restoring force against displacement for a pair of opposing cables: a straight line if the cables stayed taut, and the real law, whose stiffness drops by 50% once one cable goes slack at the prestress displacement. Right: the tension of the slack cable over time: it pulls taut again and rebounds, peaking below the Lean bound of 4.50 times the prestress at Δ/δ0 = 3.5, in RK4 runs with damping ratios 0, 0.02 and 0.05.',
      figureCaption: 'Past the prestress one cable goes slack and the pair loses half its stiffness (left). When the slack cable pulls taut again its tension rebounds, staying below the bound proved in Lean (right).',
      machine: [
        'The Lean 4 library TensegrityCables holds 53 proved declarations (33 theorems and 20 lemmas), with 0 sorry, including Maxwell’s load-path theorem and Connelly’s superstability theorem in every dimension.',
        'The snap-back bounds of the second part are proved analytically in Lean 4 and checked numerically with RK4; the certificate checker does not cover them.',
      ],
      numerical: [
        'Re-tensioning velocity and single-cable dynamic amplification bounds checked by step-halving RK4 audits on four idealized one-degree-of-freedom cases.',
      ],
      limits: 'The static part certifies superstability of the listed benchmarks; the dynamic part is an idealized single-degree-of-freedom cable pair. Coupling static superstability to snap-back waves in structures with many degrees of freedom remains an open problem.',
    },
    es: {
      headline: 'Demostrar con exactitud que una tensegridad es estable, y acotar el rebote de sus cables',
      summary: 'Las tensegridades se mantienen rígidas solo porque sus cables están pretensados, así que un error de redondeo puede declarar estable una que no lo es. El artículo verifica su estabilidad en aritmética racional exacta, con un verificador demostrado en Lean 4, y acota qué pasa cuando un par de cables se afloja durante una sacudida.',
      idea: [
        'Una tensegridad es una trama de puntales comprimidos que sostienen cables traccionados. Muchas tienen menos barras de las necesarias para ser rígidas por simple conteo: se mantienen rígidas solo gracias al pretensado, que vive en una matriz de fuerzas de las barras llamada matriz de tensiones. Verificar su rango y sus autovalores en punto flotante puede clasificar mal una estructura por el redondeo.',
        'La primera parte verifica el teorema de superestabilidad de Connelly directamente a partir de coordenadas racionales de los nudos, con factorizaciones y testigos exactos y sin redondeo en ningún paso. Las tensegridades 3D clásicas, que suelen escribirse con ángulos irracionales, reciben versiones racionales exactas, y un pequeño verificador demostrado en Lean 4 acepta o rechaza cada certificado.',
        'La segunda parte trata de la dinámica. Un cable no puede empujar: cuando la sacudida lleva la estructura más allá de su pretensado, uno de los cables de un par opuesto se afloja y el par pierde la mitad de su rigidez. El artículo demuestra cuánta energía de sacudida hace falta para eso y qué tracción aparece cuando el cable flojo vuelve a tensarse de golpe.',
      ],
      findings: [
        { value: '8 de 8', text: 'El verificador de certificados certchecktensegrity acepta 8/8 casos de referencia canónicos de tensegridades 2D y 3D y de cúpulas de cables, directamente desde coordenadas racionales, en 67–119 ms.' },
        { value: '4 de 4', text: 'Rechaza 4/4 certificados adulterados: un nudo desplazado, un pivote con el signo cambiado, un cable con el signo equivocado y un testigo con rango deficiente.' },
        { value: 'Hasta 2×', text: 'Las fórmulas lineales de cable tenso superan las cotas inferiores de energía demostradas para un par de cables que se afloja por factores entre 1 y 2 que tienden a 2×, así que pueden sobrestimar la energía necesaria.' },
        { value: '−50 %', text: 'Cuando uno de los cables de un par opuesto simétrico se afloja, la rigidez tangente cae un 50%, lo que invalida las cotas lineales habituales de perturbación con cables tensos.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: fuerza restitutiva contra desplazamiento para un par de cables opuestos: una recta si los cables siguieran tensos, y la ley real, cuya rigidez cae un 50% cuando un cable se afloja en el desplazamiento del pretensado. Derecha: la tracción del cable flojo en el tiempo: vuelve a tensarse y rebota, con un pico por debajo de la cota de Lean de 4,50 veces el pretensado para Δ/δ0 = 3,5, en corridas RK4 con razones de amortiguamiento 0, 0,02 y 0,05.',
      figureCaption: 'Más allá del pretensado, un cable se afloja y el par pierde la mitad de su rigidez (izquierda). Cuando el cable flojo vuelve a tensarse, su tracción rebota y queda por debajo de la cota demostrada en Lean (derecha).',
      machine: [
        'La biblioteca de Lean 4 TensegrityCables reúne 53 declaraciones demostradas (33 teoremas y 20 lemas), con 0 sorry, entre ellas el teorema de caminos de carga de Maxwell y el teorema de superestabilidad de Connelly en cualquier dimensión.',
        'Las cotas de rebote de la segunda parte se demuestran analíticamente en Lean 4 y se comprueban numéricamente con RK4; el verificador de certificados no las cubre.',
      ],
      numerical: [
        'Cotas de velocidad de retensado y de amplificación dinámica de un solo cable comprobadas con auditorías RK4 de paso dividido a la mitad en cuatro casos idealizados de un grado de libertad.',
      ],
      limits: 'La parte estática certifica la superestabilidad de los casos de referencia listados; la parte dinámica es un par de cables idealizado de un solo grado de libertad. Acoplar la superestabilidad estática con ondas de rebote en estructuras de muchos grados de libertad sigue siendo un problema abierto.',
    },
    pt: {
      headline: 'Provar com exatidão que uma tensegridade é estável, e limitar o rebote dos seus cabos',
      summary: 'As tensegridades só ficam rígidas porque seus cabos estão protendidos, então um erro de arredondamento pode declarar estável uma que não é. O artigo verifica sua estabilidade em aritmética racional exata, com um verificador provado em Lean 4, e limita o que acontece quando um par de cabos afrouxa durante uma vibração.',
      idea: [
        'Uma tensegridade é uma trama de escoras comprimidas sustentadas por cabos tracionados. Muitas têm menos barras do que o necessário para serem rígidas por simples contagem: só ficam rígidas graças à protensão, que vive numa matriz de forças das barras chamada matriz de tensões. Verificar seu posto e seus autovalores em ponto flutuante pode classificar mal uma estrutura por causa do arredondamento.',
        'A primeira parte verifica o teorema de superestabilidade de Connelly diretamente a partir de coordenadas racionais dos nós, com fatorações e testemunhas exatas e sem arredondamento em nenhuma etapa. As tensegridades 3D clássicas, que costumam ser escritas com ângulos irracionais, ganham versões racionais exatas, e um pequeno verificador provado em Lean 4 aceita ou rejeita cada certificado.',
        'A segunda parte trata da dinâmica. Um cabo não consegue empurrar: quando a vibração leva a estrutura além da sua protensão, um dos cabos de um par oposto afrouxa e o par perde metade da rigidez. O artigo prova quanta energia de vibração isso exige e que tração surge quando o cabo frouxo volta a se esticar de repente.',
      ],
      findings: [
        { value: '8 de 8', text: 'O verificador de certificados certchecktensegrity aceita 8/8 casos de referência canônicos de tensegridades 2D e 3D e de cúpulas de cabos, diretamente das coordenadas racionais, em 67–119 ms.' },
        { value: '4 de 4', text: 'Ele rejeita 4/4 certificados adulterados: um nó deslocado, um pivô com o sinal trocado, um cabo com o sinal errado e uma testemunha com posto deficiente.' },
        { value: 'Até 2×', text: 'As fórmulas lineares de cabo esticado superam os limites inferiores de energia provados para um par de cabos que afrouxa por fatores entre 1 e 2 que tendem a 2×, então podem superestimar a energia necessária.' },
        { value: '−50 %', text: 'Quando um dos cabos de um par oposto simétrico afrouxa, a rigidez tangente cai 50%, o que invalida os limites lineares usuais de perturbação com cabos esticados.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: força restauradora contra deslocamento para um par de cabos opostos: uma reta se os cabos continuassem esticados, e a lei real, cuja rigidez cai 50% quando um cabo afrouxa no deslocamento da protensão. Direita: a tração do cabo frouxo ao longo do tempo: ele volta a se esticar e rebate, com pico abaixo do limite de Lean de 4,50 vezes a protensão para Δ/δ0 = 3,5, em simulações RK4 com razões de amortecimento 0, 0,02 e 0,05.',
      figureCaption: 'Além da protensão, um cabo afrouxa e o par perde metade da rigidez (esquerda). Quando o cabo frouxo volta a se esticar, sua tração rebate e fica abaixo do limite provado em Lean (direita).',
      machine: [
        'A biblioteca em Lean 4 TensegrityCables reúne 53 declarações provadas (33 teoremas e 20 lemas), com 0 sorry, entre elas o teorema dos caminhos de carga de Maxwell e o teorema de superestabilidade de Connelly em qualquer dimensão.',
        'Os limites de rebote da segunda parte são provados analiticamente em Lean 4 e conferidos numericamente com RK4; o verificador de certificados não os cobre.',
      ],
      numerical: [
        'Limites de velocidade de retensionamento e de amplificação dinâmica de um único cabo conferidos com auditorias RK4 com passo dividido ao meio em quatro casos idealizados de um grau de liberdade.',
      ],
      limits: 'A parte estática certifica a superestabilidade dos casos de referência listados; a parte dinâmica é um par de cabos idealizado de um único grau de liberdade. Acoplar a superestabilidade estática a ondas de rebote em estruturas com muitos graus de liberdade continua sendo um problema em aberto.',
    },
  },
};
