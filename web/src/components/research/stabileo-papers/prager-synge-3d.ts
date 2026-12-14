import type { StabileoPaper } from './types';

export const pragerSynge3d: StabileoPaper = {
  paperId: 'carrone-2026-prager-synge-3d',
  folder: 'tier-a/08-continuum-fem-prager-synge',
  lean: 'ContinuumFEM',
  figure: { base: 'stabileo-papers/p08-hypercircle', w: 1600, h: 634 },
  copy: {
    en: {
      headline: 'A finite-element error bound that does not ask you to trust the solver',
      summary: 'An untrusted solver builds equilibrated stresses for 3D elasticity with every equilibrium residual exactly zero, and a checker proved correct in Lean 4 accepts or rejects them: guaranteed error bounds for meshes of up to 50,400 sub-tetrahedra.',
      idea: [
        'Every finite-element result carries an error, and engineers usually estimate it with heuristics. The Prager–Synge hypercircle turns that into a guarantee: pair the displacement solution with any stress field in exact equilibrium with the loads, and the gap between the two bounds the true error.',
        'The catch is the word exact. This paper lets a fast floating-point solver do the heavy work on 3D quadratic tetrahedra, splitting each one into four (an Alfeld split) and building a piecewise-linear stress field on the pieces. It then repairs that field in exact rational arithmetic until every equilibrium and traction residual is exactly zero.',
        'A checker written and proved correct in Lean 4 then reads the certificate, binds it to an independent description of the problem, rechecks every equation exactly and adds up the energies with outward rounding. If it accepts, the error bound holds without trusting the solver, under the continuum hypotheses the paper states.',
      ],
      findings: [
        { value: '51.39% → 21.38%', text: 'On the Fichera corner, a classic 3D test with a re-entrant corner, adaptive refinement guided by the certified indicators lowers the certified relative error bound from 51.39% to 21.38%, with 1,048 sub-tetrahedra.' },
        { value: '50,400', text: 'Sub-tetrahedra (245,889 degrees of freedom) replayed by the compiled checker in 33.9 s on a clamped cantilever, with near-linear scaling on that family.' },
        { value: '1.007–1.025×', text: 'The certified local stresses stay within 1.007 to 1.025 times the best stress field of an independent global floating-point comparator on the main smoothed cases, while turning its residuals into exact zeros.' },
        { value: 'Alfeld split', text: 'Without the split, the tested stress space on whole tetrahedra is algebraically infeasible on shear-loaded cantilevers and on a thin sliver, and up to 1.707 times worse where it is feasible.' },
      ],
      figureAlt: 'Two diagrams. Left: the Prager–Synge hypercircle, a circle whose diameter joins the finite-element stress and an equilibrated stress, with the exact solution on the circle and the error bounds drawn as distances. Right: two triangles that share an edge, showing traction continuity across the edge and the exact polynomial Green identity the checker uses.',
      figureCaption: 'The geometry behind the guarantee: the true stress lies on a circle whose diameter is the gap between the finite-element stress and an exactly equilibrated one (left), and the exact identities the checker verifies element by element (right).',
      machine: [
        'The Lean 4 library ContinuumFEM holds 213 proved declarations (96 theorems and 117 lemmas), with 0 sorry.',
        'The 3D checker binds each certificate to an independent problem instance; it replays 36/36 committed certificates and rejects 36/36 tampered ones. The continuum error brackets are conditional on an external non-overlapping polyhedral realization of the mesh and on Korn/Sobolev lifting.',
      ],
      numerical: [
        'A head-to-head benchmark against an independent global floating-point equilibrator on the same frozen displacements, across the Fichera corner, a cantilever, a thin-neck sliver and a cubic Navier solution.',
        'At 50,400 sub-tetrahedra the end-to-end run takes 86.08 s with 842.6 MB of peak memory, and the exact rational numbers stay bounded in size across the scaling family.',
      ],
      limits: 'The guarantee covers linear elasticity on the meshes and load cases that were certified. It is conditional on the mesh being a genuine non-overlapping polyhedral partition and on Korn/Sobolev lifting, which are checked outside Lean, and the compiled checker trusts the Lean compiler and runtime, GMP and the JSON parser.',
    },
    es: {
      headline: 'Una cota de error de elementos finitos que no te pide confiar en el solver',
      summary: 'Un solver no confiable construye tensiones equilibradas para elasticidad 3D con cada residuo de equilibrio exactamente igual a cero, y un verificador demostrado correcto en Lean 4 las acepta o las rechaza: cotas de error garantizadas para mallas de hasta 50.400 subtetraedros.',
      idea: [
        'Todo resultado de elementos finitos tiene un error, y los ingenieros suelen estimarlo con heurísticas. El hipercírculo de Prager–Synge lo convierte en una garantía: si combinás la solución en desplazamientos con cualquier campo de tensiones en equilibrio exacto con las cargas, la distancia entre ambos acota el error real.',
        'El problema está en la palabra exacto. Este artículo deja que un solver rápido de punto flotante haga el trabajo pesado sobre tetraedros cuadráticos 3D, dividiendo cada uno en cuatro (una división de Alfeld) y construyendo un campo de tensiones lineal por tramos sobre las piezas. Después repara ese campo en aritmética racional exacta hasta que cada residuo de equilibrio y de tracción es exactamente cero.',
        'Un verificador escrito y demostrado correcto en Lean 4 lee entonces el certificado, lo ata a una descripción independiente del problema, vuelve a comprobar cada ecuación en forma exacta y suma las energías con redondeo hacia afuera. Si acepta, la cota de error vale sin confiar en el solver, bajo las hipótesis del continuo que enuncia el artículo.',
      ],
      findings: [
        { value: '51,39% → 21,38%', text: 'En la esquina de Fichera, un ensayo 3D clásico con una esquina entrante, el refinamiento adaptativo guiado por los indicadores certificados baja la cota certificada de error relativo de 51,39% a 21,38%, con 1.048 subtetraedros.' },
        { value: '50.400', text: 'Subtetraedros (245.889 grados de libertad) que el verificador compilado vuelve a comprobar en 33,9 s sobre una ménsula empotrada, con un escalamiento casi lineal en esa familia.' },
        { value: '1,007–1,025×', text: 'Las tensiones locales certificadas quedan entre 1,007 y 1,025 veces el mejor campo de tensiones de un comparador global independiente de punto flotante en los casos suavizados principales, mientras convierten sus residuos en ceros exactos.' },
        { value: 'División de Alfeld', text: 'Sin la división, el espacio de tensiones ensayado sobre tetraedros enteros es algebraicamente infactible en ménsulas cargadas a corte y en una lámina delgada, y hasta 1,707 veces peor donde es factible.' },
      ],
      figureAlt: 'Dos diagramas. Izquierda: el hipercírculo de Prager–Synge, un círculo cuyo diámetro une la tensión de elementos finitos y una tensión equilibrada, con la solución exacta sobre el círculo y las cotas de error dibujadas como distancias. Derecha: dos triángulos que comparten un lado, que muestran la continuidad de tracciones a través del lado y la identidad de Green polinomial exacta que usa el verificador.',
      figureCaption: 'La geometría detrás de la garantía: la tensión real está sobre un círculo cuyo diámetro es la brecha entre la tensión de elementos finitos y una exactamente equilibrada (izquierda), y las identidades exactas que el verificador comprueba elemento por elemento (derecha).',
      machine: [
        'La biblioteca de Lean 4 ContinuumFEM reúne 213 declaraciones demostradas (96 teoremas y 117 lemas), con 0 sorry.',
        'El verificador 3D ata cada certificado a una instancia independiente del problema; vuelve a comprobar 36/36 certificados registrados y rechaza 36/36 adulterados. Las cotas de error en el continuo están condicionadas a una realización poliédrica externa de la malla sin superposiciones y al levantamiento de Korn/Sobolev.',
      ],
      numerical: [
        'Una comparación directa con un equilibrador global independiente de punto flotante sobre los mismos desplazamientos congelados, en la esquina de Fichera, una ménsula, una lámina con cuello delgado y una solución cúbica de Navier.',
        'Con 50.400 subtetraedros, la corrida completa tarda 86,08 s con 842,6 MB de memoria pico, y los números racionales exactos se mantienen acotados en tamaño en toda la familia de escalamiento.',
      ],
      limits: 'La garantía cubre elasticidad lineal en las mallas y los casos de carga que se certificaron. Está condicionada a que la malla sea una partición poliédrica genuina sin superposiciones y al levantamiento de Korn/Sobolev, que se comprueban fuera de Lean, y el verificador compilado confía en el compilador y el entorno de ejecución de Lean, en GMP y en el lector de JSON.',
    },
    pt: {
      headline: 'Um limite de erro de elementos finitos que não pede para você confiar no solver',
      summary: 'Um solver não confiável constrói tensões equilibradas para elasticidade 3D com cada resíduo de equilíbrio exatamente igual a zero, e um verificador provado correto em Lean 4 as aceita ou rejeita: limites de erro garantidos para malhas de até 50.400 subtetraedros.',
      idea: [
        'Todo resultado de elementos finitos carrega um erro, e os engenheiros costumam estimá-lo com heurísticas. O hipercírculo de Prager–Synge transforma isso numa garantia: combine a solução em deslocamentos com qualquer campo de tensões em equilíbrio exato com as cargas, e a distância entre os dois limita o erro real.',
        'O problema está na palavra exato. Este artigo deixa um solver rápido de ponto flutuante fazer o trabalho pesado em tetraedros quadráticos 3D, dividindo cada um em quatro (uma divisão de Alfeld) e construindo um campo de tensões linear por partes sobre os pedaços. Depois ele repara esse campo em aritmética racional exata até que cada resíduo de equilíbrio e de tração seja exatamente zero.',
        'Um verificador escrito e provado correto em Lean 4 lê então o certificado, o amarra a uma descrição independente do problema, confere de novo cada equação de forma exata e soma as energias com arredondamento para fora. Se ele aceita, o limite de erro vale sem confiar no solver, sob as hipóteses do contínuo que o artigo enuncia.',
      ],
      findings: [
        { value: '51,39% → 21,38%', text: 'No canto de Fichera, um teste 3D clássico com um canto reentrante, o refinamento adaptativo guiado pelos indicadores certificados reduz o limite certificado de erro relativo de 51,39% para 21,38%, com 1.048 subtetraedros.' },
        { value: '50.400', text: 'Subtetraedros (245.889 graus de liberdade) que o verificador compilado confere de novo em 33,9 s numa viga em balanço engastada, com escalonamento quase linear nessa família.' },
        { value: '1,007–1,025×', text: 'As tensões locais certificadas ficam entre 1,007 e 1,025 vez o melhor campo de tensões de um comparador global independente de ponto flutuante nos principais casos suavizados, enquanto transformam seus resíduos em zeros exatos.' },
        { value: 'Divisão de Alfeld', text: 'Sem a divisão, o espaço de tensões testado sobre tetraedros inteiros é algebricamente inviável em vigas em balanço carregadas ao cisalhamento e numa lâmina fina, e até 1,707 vez pior onde é viável.' },
      ],
      figureAlt: 'Dois diagramas. Esquerda: o hipercírculo de Prager–Synge, um círculo cujo diâmetro une a tensão de elementos finitos e uma tensão equilibrada, com a solução exata sobre o círculo e os limites de erro desenhados como distâncias. Direita: dois triângulos que compartilham uma aresta, mostrando a continuidade de trações através da aresta e a identidade de Green polinomial exata que o verificador usa.',
      figureCaption: 'A geometria por trás da garantia: a tensão real está sobre um círculo cujo diâmetro é a distância entre a tensão de elementos finitos e uma exatamente equilibrada (esquerda), e as identidades exatas que o verificador confere elemento por elemento (direita).',
      machine: [
        'A biblioteca em Lean 4 ContinuumFEM reúne 213 declarações provadas (96 teoremas e 117 lemas), com 0 sorry.',
        'O verificador 3D amarra cada certificado a uma instância independente do problema; ele confere de novo 36/36 certificados registrados e rejeita 36/36 adulterados. Os limites de erro no contínuo são condicionados a uma realização poliédrica externa da malha sem sobreposições e ao levantamento de Korn/Sobolev.',
      ],
      numerical: [
        'Uma comparação direta com um equilibrador global independente de ponto flutuante sobre os mesmos deslocamentos congelados, no canto de Fichera, numa viga em balanço, numa lâmina com pescoço fino e numa solução cúbica de Navier.',
        'Com 50.400 subtetraedros, a execução completa leva 86,08 s com 842,6 MB de memória de pico, e os números racionais exatos permanecem limitados em tamanho em toda a família de escalonamento.',
      ],
      limits: 'A garantia cobre elasticidade linear nas malhas e nos casos de carga que foram certificados. Ela é condicionada a que a malha seja uma partição poliédrica genuína sem sobreposições e ao levantamento de Korn/Sobolev, que são conferidos fora do Lean, e o verificador compilado confia no compilador e no ambiente de execução do Lean, no GMP e no leitor de JSON.',
    },
  },
};
