import type { StabileoPaper } from './types';

export const frictionalLimitAnalysis: StabileoPaper = {
  paperId: 'carrone-2026-frictional-limit-analysis',
  folder: 'tier-a/10-frictional-limit-analysis',
  lean: 'FrictionalDuality',
  figure: { base: 'research/stabileo-p10-pier', w: 1600, h: 826 },
  copy: {
    en: {
      headline: 'When more friction makes a safe bound drop',
      summary: 'A standard way to compute a safe collapse load for dry-stone masonry can drop suddenly when friction rises, which cannot happen physically; the paper finds the cause and repairs it with exact, machine-checked certificates.',
      idea: [
        'Old stone piers, walls and arches without mortar stand up thanks to their own weight and the friction between their blocks. To assess one, engineers want a safe lower bound: a load the real collapse load can never be below.',
        'Real stone joints slide without opening, which makes the exact problem hard, so a common route relaxes it into a convex problem that is easy to solve. The paper finds a trap in that route. On a two-block pier the computed safe bound drops by at least 0.3685 exactly where friction reaches 1/√2, although more friction can only make the pier stronger.',
        'The culprit is a joint that can lose all its compression. There, the relaxation lets the joint slide left and right at the same time, at no cost. Checking the two slip directions separately closes the loophole, and exact rational arithmetic with an independent Lean 4 checker turns each result into a certificate anyone can verify.',
      ],
      findings: [
        { value: '≥ 0.3685', text: 'The drop of the standard convex lower bound on a two-block pier where friction reaches 1/√2 ≈ 0.7071.' },
        { value: '1 condition', text: 'A local sign condition on the slip of each joint that can unload removes the drop.' },
        { value: '19', text: 'Planar masonry benchmarks with exact lower-bound certificates, each checked from the raw block coordinates.' },
        { value: '4.8% to 61%', text: 'How far an earlier iterative method overshoots on these benchmarks: on the unsafe side.' },
      ],
      figureAlt: 'Left: a tall stone block leaning on a lower buttress block, pushed sideways by a load. Right: collapse load against the friction coefficient. The exact curve rises smoothly, the standard convex bound drops suddenly at friction 0.7071, and the certified repaired bound lies on the exact curve.',
      figureCaption: 'A two-block pier (left). As friction rises the true collapse load rises too, but the standard convex bound drops at μ = 1/√2; the repaired, certified bound follows the exact curve (right).',
      machine: [
        'The Lean 4 library FrictionalDuality holds 147 proved declarations (41 theorems and 106 lemmas) in 8 files, with 0 sorry.',
        'A compiled Lean 4 checker, certcheck, verifies each exact rational certificate from the raw block coordinates: all 19 planar certificates pass, and 4 deliberately tampered ones are rejected.',
      ],
      numerical: [
        'A standalone Rust solver, using the Clarabel convex solver and exact rational arithmetic, produces the certificates; the checker does not have to trust it.',
      ],
      limits: 'Rigid blocks with dry Coulomb friction and no tensile strength, in planar models. A certified bound for an idealized block model is not an assessment of a real monument.',
    },
    es: {
      headline: 'Cuando más fricción hace caer una cota segura',
      summary: 'Un método habitual para calcular una carga de colapso segura en mampostería de piedra seca puede caer de golpe cuando la fricción aumenta, algo físicamente imposible; el artículo encuentra la causa y lo repara con certificados exactos verificados por máquina.',
      idea: [
        'Los pilares, muros y arcos de piedra antiguos, sin mortero, se sostienen por su propio peso y por la fricción entre sus bloques. Para evaluarlos, los ingenieros buscan una cota inferior segura: una carga por debajo de la cual el colapso real nunca puede estar.',
        'Las juntas de piedra reales deslizan sin abrirse, lo que vuelve difícil el problema exacto, así que un camino habitual lo relaja a un problema convexo fácil de resolver. El artículo encuentra una trampa en ese camino. En un pilar de dos bloques, la cota segura calculada cae al menos 0,3685 justo cuando la fricción llega a 1/√2, aunque más fricción solo puede hacer más resistente al pilar.',
        'El culpable es una junta que puede perder toda su compresión. Ahí, la relajación deja que la junta deslice hacia la izquierda y hacia la derecha a la vez, sin costo. Revisar por separado los dos sentidos de deslizamiento cierra el agujero, y la aritmética racional exacta con un verificador independiente en Lean 4 convierte cada resultado en un certificado que cualquiera puede comprobar.',
      ],
      findings: [
        { value: '≥ 0,3685', text: 'La caída de la cota inferior convexa habitual en un pilar de dos bloques cuando la fricción llega a 1/√2 ≈ 0,7071.' },
        { value: '1 condición', text: 'Una condición local de signo sobre el deslizamiento de cada junta que puede descargarse elimina la caída.' },
        { value: '19', text: 'Casos de prueba planos de mampostería con certificados exactos de cota inferior, cada uno verificado desde las coordenadas originales de los bloques.' },
        { value: '4,8% a 61%', text: 'Cuánto se pasa un método iterativo anterior en estos casos: del lado inseguro.' },
      ],
      figureAlt: 'Izquierda: un bloque de piedra alto apoyado en un contrafuerte más bajo, empujado de costado por una carga. Derecha: carga de colapso contra el coeficiente de fricción. La curva exacta sube suavemente, la cota convexa habitual cae de golpe con fricción 0,7071 y la cota reparada y certificada queda sobre la curva exacta.',
      figureCaption: 'Un pilar de dos bloques (izquierda). Al subir la fricción, la carga de colapso real también sube, pero la cota convexa habitual cae en μ = 1/√2; la cota reparada y certificada sigue la curva exacta (derecha).',
      machine: [
        'La biblioteca de Lean 4 FrictionalDuality reúne 147 declaraciones demostradas (41 teoremas y 106 lemas) en 8 archivos, con 0 sorry.',
        'Un verificador compilado en Lean 4, certcheck, comprueba cada certificado racional exacto desde las coordenadas originales de los bloques: los 19 certificados planos pasan y 4 adulterados a propósito se rechazan.',
      ],
      numerical: [
        'Un solver independiente en Rust, con el solver convexo Clarabel y aritmética racional exacta, produce los certificados; el verificador no necesita confiar en él.',
      ],
      limits: 'Bloques rígidos con fricción de Coulomb seca y sin resistencia a tracción, en modelos planos. Una cota certificada para un modelo idealizado de bloques no es la evaluación de un monumento real.',
    },
    pt: {
      headline: 'Quando mais atrito faz cair um limite seguro',
      summary: 'Um método usual para calcular uma carga de colapso segura em alvenaria de pedra seca pode cair de repente quando o atrito aumenta, o que é fisicamente impossível; o artigo encontra a causa e a corrige com certificados exatos verificados por máquina.',
      idea: [
        'Pilares, muros e arcos de pedra antigos, sem argamassa, ficam de pé graças ao próprio peso e ao atrito entre seus blocos. Para avaliá-los, os engenheiros buscam um limite inferior seguro: uma carga abaixo da qual o colapso real nunca pode estar.',
        'As juntas de pedra reais deslizam sem abrir, o que torna difícil o problema exato, então um caminho usual o relaxa para um problema convexo fácil de resolver. O artigo encontra uma armadilha nesse caminho. Num pilar de dois blocos, o limite seguro calculado cai pelo menos 0,3685 exatamente quando o atrito chega a 1/√2, embora mais atrito só possa tornar o pilar mais resistente.',
        'O culpado é uma junta que pode perder toda a compressão. Ali, a relaxação deixa a junta deslizar para a esquerda e para a direita ao mesmo tempo, sem custo. Verificar separadamente os dois sentidos de deslizamento fecha a brecha, e a aritmética racional exata com um verificador independente em Lean 4 transforma cada resultado num certificado que qualquer pessoa pode conferir.',
      ],
      findings: [
        { value: '≥ 0,3685', text: 'A queda do limite inferior convexo usual num pilar de dois blocos quando o atrito chega a 1/√2 ≈ 0,7071.' },
        { value: '1 condição', text: 'Uma condição local de sinal sobre o deslizamento de cada junta que pode descarregar elimina a queda.' },
        { value: '19', text: 'Casos de teste planos de alvenaria com certificados exatos de limite inferior, cada um verificado a partir das coordenadas originais dos blocos.' },
        { value: '4,8% a 61%', text: 'Quanto um método iterativo anterior ultrapassa nesses casos: do lado inseguro.' },
      ],
      figureAlt: 'Esquerda: um bloco de pedra alto apoiado num contraforte mais baixo, empurrado de lado por uma carga. Direita: carga de colapso contra o coeficiente de atrito. A curva exata sobe suavemente, o limite convexo usual cai de repente com atrito 0,7071 e o limite corrigido e certificado fica sobre a curva exata.',
      figureCaption: 'Um pilar de dois blocos (esquerda). Quando o atrito sobe, a carga de colapso real também sobe, mas o limite convexo usual cai em μ = 1/√2; o limite corrigido e certificado acompanha a curva exata (direita).',
      machine: [
        'A biblioteca em Lean 4 FrictionalDuality reúne 147 declarações provadas (41 teoremas e 106 lemas) em 8 arquivos, com 0 sorry.',
        'Um verificador compilado em Lean 4, o certcheck, confere cada certificado racional exato a partir das coordenadas originais dos blocos: os 19 certificados planos passam e 4 adulterados de propósito são rejeitados.',
      ],
      numerical: [
        'Um solver independente em Rust, com o solver convexo Clarabel e aritmética racional exata, produz os certificados; o verificador não precisa confiar nele.',
      ],
      limits: 'Blocos rígidos com atrito de Coulomb seco e sem resistência à tração, em modelos planos. Um limite certificado para um modelo idealizado de blocos não é a avaliação de um monumento real.',
    },
  },
};
