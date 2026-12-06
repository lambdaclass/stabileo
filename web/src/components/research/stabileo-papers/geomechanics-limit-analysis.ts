import type { StabileoPaper } from './types';

export const geomechanicsLimitAnalysis: StabileoPaper = {
  paperId: 'carrone-2026-geomechanics-limit-analysis',
  folder: 'tier-a/11-geomechanics-limit-analysis',
  lean: 'GeomechanicsLimit',
  figure: { base: 'stabileo-papers/p11-davis', w: 1600, h: 818 },
  copy: {
    en: {
      headline: 'When a trusted soil shortcut turns unsafe',
      summary: 'Engineers often check soil and rock with Davis’s 1968 shortcut, trusting it to err on the safe side; on a reproducible two-block slope the paper proves it can overestimate the collapse load by 16.24%, and certifies the true value with exact, machine-checked arithmetic.',
      idea: [
        'Slopes, retaining walls, footings and rock abutments fail when blocks of ground slide along slip surfaces. As dense sand or rough rock shears, it also swells a little, by the dilation angle ψ, which is usually well below the friction angle φ. Classical limit analysis assumes the two are equal, which overstates that swelling and with it the strength, so its collapse loads land on the unsafe side.',
        'To keep the simple classical tools, practice widely uses Davis’s 1968 reduction: replace friction and cohesion with weaker values that depend on ψ, then run the classical analysis. The paper tests it on a reproducible slope of two blocks over a rock seam dipping at 22.62°, with a friction angle of 36.87° and no cohesion. The true collapse load stays at 31/15 for every dilation angle from 0° up to the dip, while Davis’s estimate climbs with ψ: 12.7% too low at ψ = 0°, but too high for every ψ above 9.16°, by 9.1% at 16.26° and by 16.24% at the dip.',
        'The safe value comes from a lower-bound certificate: a list of exact fractions proving that no collapse can happen below a given load. An independent checker written in Lean 4 rebuilds the problem from the raw block coordinates and accepts or rejects each certificate, so nobody has to trust the solver. Unlike dry masonry, any cohesion or dilation at a joint also blocks the free two-way sliding that can spoil the easy convex version of the problem.',
      ],
      findings: [
        { value: '+16.24%', text: 'How far Davis’s 1968 reduction overestimates the collapse load of the two-block slope when the dilation angle equals the 22.62° dip of the seam: on the unsafe side.' },
        { value: '59.5%', text: 'The share of dilation angles between 0° and the dip of the seam, from 9.16° to 22.62°, where Davis’s reduction is unsafe on this slope.' },
        { value: '+24.3%', text: 'How far classical associative plasticity (ψ = φ) overestimates the same collapse load, for every dilation angle up to the dip.' },
        { value: '16', text: 'Benchmark slopes, retaining walls, strip footings and rock dams with exact lower-bound certificates, each checked from the raw block coordinates in 24 to 112 ms.' },
      ],
      figureAlt: 'Left: a tall rectangular block of weight 3 on flat ground, pushed sideways by a horizontal load, leans against a block of weight 5 that rests on a rock seam dipping at 22.6°; the vertical joint between the two blocks is highlighted. Right: collapse load against the ratio of dilation angle to friction angle. The true collapse load is flat at 31/15 ≈ 2.067 up to the dip of the seam, then jumps to 131/51 ≈ 2.569, the value of the dashed associative line. Davis’s curve rises from 617/342 ≈ 1.804, below the true load, crosses it at 9.16° and stays above it, in a band shaded as unsafe, until the dip at 22.62°.',
      figureCaption: 'A two-block slope on a dipping rock seam (left). The true collapse load stays flat up to the dip of the seam, but Davis’s reduced strength rises with dilation and overshoots it, on the unsafe side, from 9.16° to 22.62° (right).',
      machine: [
        'The Lean 4 library GeomechanicsLimit holds 47 proved declarations (33 theorems and 14 lemmas) in 3 files, with 0 sorry; its 32 core theorems use only Lean’s 3 standard axioms.',
        'A compiled Lean 4 checker, certcheckgeo, verifies each exact rational certificate from the raw block coordinates: all 16 benchmark certificates pass and 4 deliberately tampered ones are rejected.',
      ],
      numerical: [
        'A standalone Python solver, built on the HiGHS linear programming solver and exact fractions, produces the certificates; the checker does not have to trust it.',
      ],
      limits: 'Rigid blocks sliding on straight Mohr–Coulomb joints, in planar models with drained, static loads. A certificate covers the chosen block layout, not a freely curving slip surface: going from 4 to 6 wedges under a footing lowers its certified bearing factor by 8.5%. Changing pore pressures, softening and progressive failure are outside the model.',
    },
    es: {
      headline: 'Cuando un atajo de confianza para suelos se vuelve inseguro',
      summary: 'Los ingenieros suelen verificar suelos y rocas con el atajo de Davis de 1968, confiando en que se equivoca del lado seguro; en un talud reproducible de dos bloques, el artículo demuestra que puede sobrestimar la carga de colapso en 16,24% y certifica el valor real con aritmética exacta verificada por máquina.',
      idea: [
        'Los taludes, muros de contención, zapatas y estribos en roca fallan cuando bloques de terreno deslizan sobre superficies de falla. Al cortarse, la arena densa o la roca rugosa también se hincha un poco, según el ángulo de dilatancia ψ, que suele estar bastante por debajo del ángulo de fricción φ. El análisis límite clásico supone que los dos son iguales, lo que exagera esa hinchazón y con ella la resistencia, así que sus cargas de colapso quedan del lado inseguro.',
        'Para seguir usando las herramientas clásicas simples, la práctica recurre mucho a la reducción de Davis de 1968: reemplazar la fricción y la cohesión por valores más débiles que dependen de ψ y después correr el análisis clásico. El artículo la pone a prueba en un talud reproducible de dos bloques sobre un plano de estratificación de roca inclinado 22,62°, con un ángulo de fricción de 36,87° y sin cohesión. La carga de colapso real se mantiene en 31/15 para todo ángulo de dilatancia desde 0° hasta la inclinación del plano, mientras que la estimación de Davis sube con ψ: queda 12,7% corta en ψ = 0°, pero se pasa para todo ψ por encima de 9,16°, en 9,1% a 16,26° y en 16,24% en la inclinación del plano.',
        'El valor seguro sale de un certificado de cota inferior: una lista de fracciones exactas que demuestra que ningún colapso puede ocurrir por debajo de una carga dada. Un verificador independiente escrito en Lean 4 reconstruye el problema desde las coordenadas originales de los bloques y acepta o rechaza cada certificado, así que nadie necesita confiar en el solver. A diferencia de la mampostería seca, cualquier cohesión o dilatancia en una junta también impide el deslizamiento libre en los dos sentidos que puede arruinar la versión convexa fácil del problema.',
      ],
      findings: [
        { value: '+16,24%', text: 'Cuánto sobrestima la reducción de Davis de 1968 la carga de colapso del talud de dos bloques cuando el ángulo de dilatancia iguala la inclinación de 22,62° del plano: del lado inseguro.' },
        { value: '59,5%', text: 'La parte de los ángulos de dilatancia entre 0° y la inclinación del plano, de 9,16° a 22,62°, en la que la reducción de Davis es insegura en este talud.' },
        { value: '+24,3%', text: 'Cuánto sobrestima la misma carga de colapso la plasticidad asociada clásica (ψ = φ), para todo ángulo de dilatancia hasta la inclinación del plano.' },
        { value: '16', text: 'Taludes, muros de contención, zapatas corridas y presas sobre roca de prueba con certificados exactos de cota inferior, cada uno verificado desde las coordenadas originales de los bloques en 24 a 112 ms.' },
      ],
      figureAlt: 'Izquierda: un bloque rectangular alto de peso 3, sobre terreno plano y empujado de costado por una carga horizontal, se apoya contra un bloque de peso 5 que descansa sobre un plano de roca inclinado 22,6°; la junta vertical entre los dos bloques está resaltada. Derecha: carga de colapso contra el cociente entre el ángulo de dilatancia y el ángulo de fricción. La carga de colapso real es plana en 31/15 ≈ 2,067 hasta la inclinación del plano y luego salta a 131/51 ≈ 2,569, el valor de la línea asociada a trazos. La curva de Davis sube desde 617/342 ≈ 1,804, por debajo de la carga real, la cruza en 9,16° y queda por encima, en una franja sombreada como insegura, hasta la inclinación de 22,62°.',
      figureCaption: 'Un talud de dos bloques sobre un plano de roca inclinado (izquierda). La carga de colapso real se mantiene plana hasta la inclinación del plano, pero la resistencia reducida de Davis sube con la dilatancia y la supera, del lado inseguro, de 9,16° a 22,62° (derecha).',
      machine: [
        'La biblioteca de Lean 4 GeomechanicsLimit reúne 47 declaraciones demostradas (33 teoremas y 14 lemas) en 3 archivos, con 0 sorry; sus 32 teoremas centrales usan solo los 3 axiomas estándar de Lean.',
        'Un verificador compilado en Lean 4, certcheckgeo, comprueba cada certificado racional exacto desde las coordenadas originales de los bloques: los 16 certificados de los casos de prueba pasan y 4 adulterados a propósito se rechazan.',
      ],
      numerical: [
        'Un solver independiente en Python, basado en el solver de programación lineal HiGHS y en fracciones exactas, produce los certificados; el verificador no necesita confiar en él.',
      ],
      limits: 'Bloques rígidos que deslizan sobre juntas rectas de Mohr–Coulomb, en modelos planos con cargas estáticas y drenadas. Un certificado cubre la disposición de bloques elegida, no una superficie de falla curva libre: pasar de 4 a 6 cuñas bajo una zapata baja su factor de capacidad portante certificado en 8,5%. Los cambios de presión de poros, el ablandamiento y la falla progresiva quedan fuera del modelo.',
    },
    pt: {
      headline: 'Quando um atalho confiável para solos se torna inseguro',
      summary: 'Engenheiros costumam verificar solos e rochas com o atalho de Davis de 1968, confiando que ele erra a favor da segurança; num talude reproduzível de dois blocos, o artigo prova que ele pode superestimar a carga de colapso em 16,24% e certifica o valor real com aritmética exata verificada por máquina.',
      idea: [
        'Taludes, muros de arrimo, sapatas e encontros em rocha rompem quando blocos de terreno deslizam ao longo de superfícies de ruptura. Ao ser cisalhada, a areia densa ou a rocha rugosa também se expande um pouco, segundo o ângulo de dilatância ψ, que costuma ficar bem abaixo do ângulo de atrito φ. A análise limite clássica supõe que os dois são iguais, o que exagera essa expansão e, com ela, a resistência, de modo que suas cargas de colapso ficam do lado inseguro.',
        'Para continuar usando as ferramentas clássicas simples, a prática recorre muito à redução de Davis de 1968: substituir o atrito e a coesão por valores mais fracos que dependem de ψ e depois rodar a análise clássica. O artigo a testa num talude reproduzível de dois blocos sobre um plano de estratificação de rocha inclinado 22,62°, com ângulo de atrito de 36,87° e sem coesão. A carga de colapso real fica em 31/15 para todo ângulo de dilatância de 0° até a inclinação do plano, enquanto a estimativa de Davis sobe com ψ: fica 12,7% abaixo em ψ = 0°, mas passa do valor real para todo ψ acima de 9,16°, em 9,1% a 16,26° e em 16,24% na inclinação do plano.',
        'O valor seguro vem de um certificado de limite inferior: uma lista de frações exatas que prova que nenhum colapso pode ocorrer abaixo de uma carga dada. Um verificador independente escrito em Lean 4 reconstrói o problema a partir das coordenadas originais dos blocos e aceita ou rejeita cada certificado, então ninguém precisa confiar no solver. Ao contrário da alvenaria seca, qualquer coesão ou dilatância numa junta também impede o deslizamento livre nos dois sentidos que pode estragar a versão convexa fácil do problema.',
      ],
      findings: [
        { value: '+16,24%', text: 'Quanto a redução de Davis de 1968 superestima a carga de colapso do talude de dois blocos quando o ângulo de dilatância é igual à inclinação de 22,62° do plano: do lado inseguro.' },
        { value: '59,5%', text: 'A parcela dos ângulos de dilatância entre 0° e a inclinação do plano, de 9,16° a 22,62°, em que a redução de Davis é insegura neste talude.' },
        { value: '+24,3%', text: 'Quanto a plasticidade associada clássica (ψ = φ) superestima a mesma carga de colapso, para todo ângulo de dilatância até a inclinação do plano.' },
        { value: '16', text: 'Taludes, muros de arrimo, sapatas corridas e barragens sobre rocha de teste com certificados exatos de limite inferior, cada um verificado a partir das coordenadas originais dos blocos em 24 a 112 ms.' },
      ],
      figureAlt: 'Esquerda: um bloco retangular alto de peso 3, sobre terreno plano e empurrado de lado por uma carga horizontal, apoia-se num bloco de peso 5 que repousa sobre um plano de rocha inclinado 22,6°; a junta vertical entre os dois blocos aparece destacada. Direita: carga de colapso contra a razão entre o ângulo de dilatância e o ângulo de atrito. A carga de colapso real é constante em 31/15 ≈ 2,067 até a inclinação do plano e depois salta para 131/51 ≈ 2,569, o valor da linha associada tracejada. A curva de Davis sobe a partir de 617/342 ≈ 1,804, abaixo da carga real, cruza-a em 9,16° e fica acima dela, numa faixa sombreada como insegura, até a inclinação de 22,62°.',
      figureCaption: 'Um talude de dois blocos sobre um plano de rocha inclinado (esquerda). A carga de colapso real fica constante até a inclinação do plano, mas a resistência reduzida de Davis sobe com a dilatância e a ultrapassa, do lado inseguro, de 9,16° a 22,62° (direita).',
      machine: [
        'A biblioteca em Lean 4 GeomechanicsLimit reúne 47 declarações provadas (33 teoremas e 14 lemas) em 3 arquivos, com 0 sorry; seus 32 teoremas centrais usam apenas os 3 axiomas padrão do Lean.',
        'Um verificador compilado em Lean 4, o certcheckgeo, confere cada certificado racional exato a partir das coordenadas originais dos blocos: os 16 certificados dos casos de teste passam e 4 adulterados de propósito são rejeitados.',
      ],
      numerical: [
        'Um solver independente em Python, baseado no solver de programação linear HiGHS e em frações exatas, produz os certificados; o verificador não precisa confiar nele.',
      ],
      limits: 'Blocos rígidos que deslizam sobre juntas retas de Mohr–Coulomb, em modelos planos com cargas estáticas e drenadas. Um certificado cobre o arranjo de blocos escolhido, não uma superfície de ruptura curva livre: passar de 4 para 6 cunhas sob uma sapata reduz seu fator de capacidade de carga certificado em 8,5%. Variações de poropressão, amolecimento e ruptura progressiva ficam fora do modelo.',
    },
  },
};
