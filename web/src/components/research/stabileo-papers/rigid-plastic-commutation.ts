import type { StabileoPaper } from './types';

export const rigidPlasticCommutation: StabileoPaper = {
  paperId: 'carrone-2026-rigid-plastic-commutation',
  folder: 'tier-b/02-continuum-rigid-plastic-commutation',
  lean: null,
  figure: { base: 'stabileo-papers/p02-commutation', w: 1600, h: 644 },
  copy: {
    en: {
      headline: 'Does it matter whether you make a bar rigid before or after finding its worst shaking?',
      summary: 'In a damped shear bar with a plastic fuse, the least shaking energy that causes permanent slip may or may not approach the rigid-plastic prediction as the bar stiffens. The paper proves where it does, finds a tricritical point near α = 0.3873, and isolates a radiation gap that breaks the match in a reduced model.',
      idea: [
        'Classical limit analysis says the collapse load of a perfectly plastic structure does not depend on its elastic stiffness: make it infinitely stiff, the rigid-plastic idealization, and the answer stays the same. Under shaking the question is subtler, above all when the shaking itself is chosen as the worst possible one.',
        'The paper studies a damped bar, clamped at the base and free at the top, that deforms in shear like a soil column or a building, with a perfectly plastic fuse at a fraction α of its height. It looks for the least shaking energy per unit of permanent slip and asks whether that minimum tends to the rigid-plastic value as the bar becomes rigid: whether minimizing first and stiffening first give the same answer.',
        'Every slip at the fuse sends elastic waves along the bar. A bar clamped at one end vibrates at exact odd multiples of its fundamental frequency, so those waves feed every higher odd mode, where damping takes energy out. That radiated energy is why the order of the two steps can matter, and it depends on where the fuse sits.',
      ],
      findings: [
        { value: 'α ≤ 0.1894', text: 'With the fuse low in the bar, α ≤ 1 − 8/π² ≈ 0.1894, broadband shaking commutes: for every finite reverse yield stress, the least shaking energy tends to the rigid-plastic value as the bar stiffens, on the horizons and periodic orbits the paper specifies.' },
        { value: 'α ≈ 0.3873', text: 'A tricritical point, proved for the continuum: below α = 0.3873 the commutation boundary is crossed smoothly, above it with a sudden jump.' },
        { value: 'Radiation gap', text: 'For a fuse higher up, the paper isolates what breaks commutation in a reduced stationary contact model: the odd-harmonic structure of the bar imposes a strictly positive radiation gap. The corresponding result for the full continuum equations remains open.' },
        { value: '0.253×', text: 'At α = 0.80 the best reduced candidate needs only 0.253 times the rigid-plastic energy floor (10.1080 against 40), and reduced candidates undercut that floor whenever α ≳ 0.2494.' },
      ],
      figureAlt: 'Two plots. Left: a map with the fuse position α on the horizontal axis and the commutation parameter β on the vertical axis, showing the proved commutation regions, a yellow unresolved band, the unproved region below, and the tricritical point at (0.3873, 0.6083). Right: a slice at α = 0.80 comparing normalized shaking cost against β with the rigid-plastic floor of 40, the proved lower bounds and the reduced candidate.',
      figureCaption: 'Where the paper proves that minimizing the shaking and stiffening the bar commute, and where the question stays open (left), and a slice through the map with the fuse at 80% of the height (right).',
      machine: [
        'This paper has no Lean 4 library: its theorems are proved by hand in the manuscript.',
        'Commutation is proved above explicit thresholds. Below them, noncommutation remains open at the level of the continuum equations, and the radiation gap that breaks commutation is proved for the reduced stationary contact model.',
      ],
      numerical: [
        'A deterministic verification suite of six modules, with stored datasets, covers spectral passivity, the reduced radiation curves, adversarial L-BFGS-B optimization, finite-stiffness recovery, tapered bars and symmetric and stepped bars; every figure is rendered from those datasets.',
        'Exact closed-form benchmarks check the reduced model, including the mid-bar value 32/3 and the value 10 as the fuse approaches the free end, both in units of γM·σy.',
      ],
      limits: 'A one-dimensional damped shear bar, clamped at the base and free at the top, with a single perfectly plastic interface. The commutation theorems hold on the horizon and orbit classes the paper states; below the proved thresholds the continuum question remains open, and the radiation gap is proved only for the reduced stationary contact model.',
    },
    es: {
      headline: '¿Importa volver rígida una barra antes o después de buscar su peor sacudida?',
      summary: 'En una barra de corte amortiguada con un fusible plástico, la mínima energía de sacudida que produce un deslizamiento permanente puede o no acercarse a la predicción rígido-plástica a medida que la barra se rigidiza. El artículo demuestra dónde sí, encuentra un punto tricrítico cerca de α = 0,3873 y aísla una brecha de radiación que rompe la coincidencia en un modelo reducido.',
      idea: [
        'El análisis límite clásico dice que la carga de colapso de una estructura perfectamente plástica no depende de su rigidez elástica: si la volvés infinitamente rígida, la idealización rígido-plástica, la respuesta no cambia. Bajo una sacudida la pregunta es más sutil, sobre todo cuando la sacudida misma se elige como la peor posible.',
        'El artículo estudia una barra amortiguada, empotrada en la base y libre arriba, que se deforma por corte como una columna de suelo o un edificio, con un fusible perfectamente plástico a una fracción α de su altura. Busca la mínima energía de sacudida por unidad de deslizamiento permanente y pregunta si ese mínimo tiende al valor rígido-plástico cuando la barra se vuelve rígida: si minimizar primero y rigidizar primero dan la misma respuesta.',
        'Cada deslizamiento en el fusible manda ondas elásticas a lo largo de la barra. Una barra empotrada en un extremo vibra en múltiplos impares exactos de su frecuencia fundamental, así que esas ondas alimentan todos los modos impares superiores, donde el amortiguamiento saca energía. Esa energía radiada es la razón por la que el orden de los dos pasos puede importar, y depende de dónde está el fusible.',
      ],
      findings: [
        { value: 'α ≤ 0,1894', text: 'Con el fusible abajo en la barra, α ≤ 1 − 8/π² ≈ 0,1894, la sacudida de banda ancha conmuta: para toda tensión de fluencia inversa finita, la mínima energía de sacudida tiende al valor rígido-plástico cuando la barra se rigidiza, en los horizontes y órbitas periódicas que el artículo especifica.' },
        { value: 'α ≈ 0,3873', text: 'Un punto tricrítico, demostrado para el continuo: por debajo de α = 0,3873 la frontera de conmutación se cruza en forma suave, por encima con un salto brusco.' },
        { value: 'Brecha de radiación', text: 'Con el fusible más arriba, el artículo aísla lo que rompe la conmutación en un modelo reducido de contacto estacionario: la estructura de armónicos impares de la barra impone una brecha de radiación estrictamente positiva. El resultado correspondiente para las ecuaciones completas del continuo sigue abierto.' },
        { value: '0,253×', text: 'Con α = 0,80, el mejor candidato reducido necesita solo 0,253 veces el piso de energía rígido-plástico (10,1080 contra 40), y los candidatos reducidos quedan por debajo de ese piso siempre que α ≳ 0,2494.' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: un mapa con la posición del fusible α en el eje horizontal y el parámetro de conmutación β en el vertical, que muestra las regiones de conmutación demostradas, una franja amarilla sin resolver, la región no demostrada debajo y el punto tricrítico en (0,3873; 0,6083). Derecha: un corte en α = 0,80 que compara el costo normalizado de la sacudida contra β con el piso rígido-plástico de 40, las cotas inferiores demostradas y el candidato reducido.',
      figureCaption: 'Dónde el artículo demuestra que minimizar la sacudida y rigidizar la barra conmutan, y dónde la pregunta sigue abierta (izquierda), y un corte del mapa con el fusible al 80% de la altura (derecha).',
      machine: [
        'Este artículo no tiene biblioteca de Lean 4: sus teoremas se demuestran a mano en el manuscrito.',
        'La conmutación está demostrada por encima de umbrales explícitos. Por debajo de ellos, la no conmutación sigue abierta a nivel de las ecuaciones del continuo, y la brecha de radiación que rompe la conmutación está demostrada para el modelo reducido de contacto estacionario.',
      ],
      numerical: [
        'Una suite de verificación determinista de seis módulos, con datos guardados, cubre la pasividad espectral, las curvas de radiación reducidas, la optimización adversaria L-BFGS-B, la recuperación con rigidez finita, las barras ahusadas y las barras simétricas y escalonadas; cada figura se dibuja a partir de esos datos.',
        'Referencias exactas en forma cerrada controlan el modelo reducido, entre ellas el valor 32/3 a media barra y el valor 10 cuando el fusible se acerca al extremo libre, ambos en unidades de γM·σy.',
      ],
      limits: 'Una barra de corte amortiguada unidimensional, empotrada en la base y libre arriba, con una sola interfaz perfectamente plástica. Los teoremas de conmutación valen en las clases de horizontes y órbitas que el artículo enuncia; por debajo de los umbrales demostrados la pregunta en el continuo sigue abierta, y la brecha de radiación está demostrada solo para el modelo reducido de contacto estacionario.',
    },
    pt: {
      headline: 'Importa tornar uma barra rígida antes ou depois de procurar sua pior vibração?',
      summary: 'Numa barra de cisalhamento amortecida com um fusível plástico, a menor energia de vibração que causa um deslizamento permanente pode ou não se aproximar da previsão rígido-plástica à medida que a barra enrijece. O artigo prova onde isso acontece, encontra um ponto tricrítico perto de α = 0,3873 e isola uma lacuna de radiação que quebra a coincidência num modelo reduzido.',
      idea: [
        'A análise limite clássica diz que a carga de colapso de uma estrutura perfeitamente plástica não depende de sua rigidez elástica: torne-a infinitamente rígida, a idealização rígido-plástica, e a resposta não muda. Sob vibração a pergunta é mais sutil, sobretudo quando a própria vibração é escolhida como a pior possível.',
        'O artigo estuda uma barra amortecida, engastada na base e livre no topo, que se deforma por cisalhamento como uma coluna de solo ou um edifício, com um fusível perfeitamente plástico a uma fração α de sua altura. Ele procura a menor energia de vibração por unidade de deslizamento permanente e pergunta se esse mínimo tende ao valor rígido-plástico quando a barra fica rígida: se minimizar primeiro e enrijecer primeiro dão a mesma resposta.',
        'Cada deslizamento no fusível envia ondas elásticas ao longo da barra. Uma barra engastada numa extremidade vibra em múltiplos ímpares exatos de sua frequência fundamental, então essas ondas alimentam todos os modos ímpares superiores, onde o amortecimento retira energia. Essa energia irradiada é o motivo pelo qual a ordem dos dois passos pode importar, e ela depende de onde fica o fusível.',
      ],
      findings: [
        { value: 'α ≤ 0,1894', text: 'Com o fusível na parte baixa da barra, α ≤ 1 − 8/π² ≈ 0,1894, a vibração de banda larga comuta: para toda tensão de escoamento reversa finita, a menor energia de vibração tende ao valor rígido-plástico quando a barra enrijece, nos horizontes e órbitas periódicas que o artigo especifica.' },
        { value: 'α ≈ 0,3873', text: 'Um ponto tricrítico, provado para o contínuo: abaixo de α = 0,3873 a fronteira de comutação é cruzada de forma suave, acima dele com um salto brusco.' },
        { value: 'Lacuna de radiação', text: 'Com o fusível mais alto, o artigo isola o que quebra a comutação num modelo reduzido de contato estacionário: a estrutura de harmônicos ímpares da barra impõe uma lacuna de radiação estritamente positiva. O resultado correspondente para as equações completas do contínuo continua em aberto.' },
        { value: '0,253×', text: 'Com α = 0,80, o melhor candidato reduzido precisa de apenas 0,253 vez o piso de energia rígido-plástico (10,1080 contra 40), e os candidatos reduzidos ficam abaixo desse piso sempre que α ≳ 0,2494.' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: um mapa com a posição do fusível α no eixo horizontal e o parâmetro de comutação β no vertical, mostrando as regiões de comutação provadas, uma faixa amarela não resolvida, a região não provada abaixo e o ponto tricrítico em (0,3873; 0,6083). Direita: um corte em α = 0,80 que compara o custo normalizado da vibração contra β com o piso rígido-plástico de 40, os limites inferiores provados e o candidato reduzido.',
      figureCaption: 'Onde o artigo prova que minimizar a vibração e enrijecer a barra comutam, e onde a pergunta continua em aberto (esquerda), e um corte do mapa com o fusível a 80% da altura (direita).',
      machine: [
        'Este artigo não tem biblioteca em Lean 4: seus teoremas são provados à mão no manuscrito.',
        'A comutação é provada acima de limiares explícitos. Abaixo deles, a não comutação continua em aberto no nível das equações do contínuo, e a lacuna de radiação que quebra a comutação é provada para o modelo reduzido de contato estacionário.',
      ],
      numerical: [
        'Uma suíte de verificação determinística de seis módulos, com dados armazenados, cobre a passividade espectral, as curvas de radiação reduzidas, a otimização adversária L-BFGS-B, a recuperação com rigidez finita, as barras afuniladas e as barras simétricas e escalonadas; cada figura é desenhada a partir desses dados.',
        'Referências exatas em forma fechada controlam o modelo reduzido, entre elas o valor 32/3 no meio da barra e o valor 10 quando o fusível se aproxima da extremidade livre, ambos em unidades de γM·σy.',
      ],
      limits: 'Uma barra de cisalhamento amortecida unidimensional, engastada na base e livre no topo, com uma única interface perfeitamente plástica. Os teoremas de comutação valem nas classes de horizontes e órbitas que o artigo enuncia; abaixo dos limiares provados a pergunta no contínuo continua em aberto, e a lacuna de radiação é provada apenas para o modelo reduzido de contato estacionário.',
    },
  },
};
