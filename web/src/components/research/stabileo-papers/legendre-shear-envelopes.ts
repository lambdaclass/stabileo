import type { StabileoPaper } from './types';

export const legendreShearEnvelopes: StabileoPaper = {
  paperId: 'carrone-2026-legendre-shear-envelopes',
  folder: 'tier-a/04-legendre-anti-inversion-stabileo',
  lean: null,
  figure: { base: 'stabileo-papers/p04-legendre', w: 1600, h: 494 },
  copy: {
    en: {
      headline: 'Keeping steel frames from collapsing at the top',
      summary: 'Steel moment frames designed with the usual code force profile tend to collapse in their upper stories; a closed-form shear envelope built from Legendre polynomials puts strength back where higher vibration modes need it.',
      idea: [
        'Building codes spread earthquake forces up a building with a simple profile that shrinks toward the roof. In mid-rise and tall steel moment frames that leaves the top stories with a thin margin, right where the higher vibration modes whip hardest, and frames designed that way often collapse in their upper stories.',
        'The paper models the frame as a shear beam whose stiffness tapers like a parabola. Its vibration shapes are then exactly the odd Legendre polynomials, which gives a closed formula for how much extra shear each upper story needs.',
        'The formula was tested the hard way: nonlinear time-history analyses of 4- to 20-story frames under 149 recorded ground motions from 21 earthquakes, run on Stabileo’s own nonlinear solver and checked against OpenSeesPy.',
      ],
      findings: [
        { value: '73.2% → 3.4%', text: 'In the 8-story frame with modal damping, redistributing the shear cuts upper-half collapses from 73.2% to 3.4%, with 1.3% less steel.' },
        { value: '+24.4%', text: 'The same 8-story redistribution raises the collapse intensity by 24.4%.' },
        { value: '0 of 149', text: 'The upper-story envelope removes governing top-story collapses from 8 to 20 stories, with at most about 5% more steel.' },
        { value: '99,028', text: 'Primary-suite trials on Stabileo behind these numbers. The envelope clearly beats the Chao–Goel–Lee distribution at 8 and 12 stories; at 20 stories the comparison is unresolved.' },
      ],
      figureAlt: 'Three panels. Left: relative to the first mode, the story shear of the second and third vibration modes grows toward the roof, to 4 and 8 times that ratio at the base. Middle: where the 8-story frame collapses; the code profile puts 108 of 149 collapses at the top story and both Legendre profiles put none there. Right: collapse capacity gains for 4- to 20-story frames.',
      figureCaption: 'Higher modes load the top of a building far more than the code profile assumes (left). In the 8-story frame, the code profile collapses at the top story under 108 of 149 records; both Legendre profiles cut that to zero (middle).',
      machine: [
        'This paper has no Lean 4 library: its closed-form modal results are proved by hand in the manuscript.',
      ],
      numerical: [
        '149 recorded ground motions from 21 earthquakes between 1999 and 2023, and 99,028 primary-suite trials (99,082 with 54 refined-step trials) on Stabileo’s nonlinear dynamic solver, with banded factorization and Woodbury updates.',
        'Cross-checked against an independent solver, OpenSeesPy 3.8.0. Stabileo matches it on 47 of 48 oracle cases; the one mismatch traced to a bug in OpenSees itself, IMKBilin::revertToLastCommit(), which we reported.',
      ],
      limits: 'The archetypes are idealized planar bare steel frames. They omit the ASCE 7-22 minimum base shear, and every 20-story archetype exceeds the stability-coefficient limit, so they are research models, not code-compliant designs. The nonlinear dynamic solver is in the Stabileo engine and its stabileo_ida command-line tool (pull request #2740); the web app does not run these analyses.',
    },
    es: {
      headline: 'Cómo evitar que los pórticos de acero colapsen arriba',
      summary: 'Los pórticos de acero resistentes a momento diseñados con el perfil de fuerzas habitual del reglamento tienden a colapsar en los pisos superiores; una envolvente de corte en forma cerrada, construida con polinomios de Legendre, devuelve resistencia adonde la necesitan los modos de vibración altos.',
      idea: [
        'Los reglamentos reparten las fuerzas sísmicas en altura con un perfil simple que se achica hacia la azotea. En pórticos de acero de altura media y alta, eso deja a los pisos superiores con un margen delgado, justo donde los modos de vibración altos sacuden más fuerte, y los pórticos diseñados así suelen colapsar en sus pisos de arriba.',
        'El artículo modela el pórtico como una viga de corte cuya rigidez se afina como una parábola. Sus formas de vibración son entonces exactamente los polinomios de Legendre impares, lo que da una fórmula cerrada para el corte adicional que necesita cada piso superior.',
        'La fórmula se puso a prueba en serio: análisis no lineales en el tiempo de pórticos de 4 a 20 pisos bajo 149 registros sísmicos de 21 terremotos, corridos en el solver no lineal propio de Stabileo y contrastados con OpenSeesPy.',
      ],
      findings: [
        { value: '73,2% → 3,4%', text: 'En el pórtico de 8 pisos con amortiguamiento modal, redistribuir el corte baja los colapsos en la mitad superior del 73,2% al 3,4%, con 1,3% menos de acero.' },
        { value: '+24,4%', text: 'La misma redistribución en 8 pisos eleva la intensidad de colapso un 24,4%.' },
        { value: '0 de 149', text: 'La envolvente de los pisos superiores elimina los colapsos determinantes en el último piso de 8 a 20 pisos, con a lo sumo alrededor de un 5% más de acero.' },
        { value: '99.028', text: 'Corridas del conjunto principal en Stabileo detrás de estos números. La envolvente supera con claridad a la distribución de Chao–Goel–Lee en 8 y 12 pisos; en 20 pisos la comparación no se resuelve.' },
      ],
      figureAlt: 'Tres paneles. Izquierda: en relación con el primer modo, el corte de piso del segundo y del tercer modo de vibración crece hacia la azotea, hasta 4 y 8 veces esa relación en la base. Centro: dónde colapsa el pórtico de 8 pisos; el perfil del reglamento pone 108 de 149 colapsos en el último piso y los dos perfiles de Legendre no ponen ninguno ahí. Derecha: ganancias de capacidad de colapso en pórticos de 4 a 20 pisos.',
      figureCaption: 'Los modos altos cargan la parte superior del edificio mucho más de lo que supone el perfil del reglamento (izquierda). En el pórtico de 8 pisos, el perfil del reglamento colapsa en el último piso con 108 de 149 registros; los dos perfiles de Legendre lo llevan a cero (centro).',
      machine: [
        'Este artículo no tiene biblioteca de Lean 4: sus resultados modales en forma cerrada se demuestran a mano en el manuscrito.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos entre 1999 y 2023, y 99.028 corridas del conjunto principal (99.082 con 54 corridas de paso refinado) en el solver dinámico no lineal de Stabileo, con factorización en banda y actualizaciones de Woodbury.',
        'Contrastado con un solver independiente, OpenSeesPy 3.8.0. Stabileo coincide en 47 de 48 casos de referencia; la única diferencia vino de un error en el propio OpenSees, IMKBilin::revertToLastCommit(), que reportamos.',
      ],
      limits: 'Los arquetipos son pórticos planos de acero idealizados, sin otros elementos. Omiten el corte basal mínimo de ASCE 7-22, y todos los arquetipos de 20 pisos superan el límite del coeficiente de estabilidad: son modelos de investigación, no diseños que cumplan el reglamento. El solver dinámico no lineal está en el motor de Stabileo y en su herramienta de línea de comandos stabileo_ida (pull request #2740); la aplicación web no corre estos análisis.',
    },
    pt: {
      headline: 'Como evitar que pórticos de aço colapsem no topo',
      summary: 'Pórticos de aço resistentes a momento dimensionados com o perfil de forças usual da norma tendem a colapsar nos andares superiores; uma envoltória de cortante em forma fechada, construída com polinômios de Legendre, devolve resistência onde os modos de vibração altos precisam dela.',
      idea: [
        'As normas distribuem as forças sísmicas ao longo da altura com um perfil simples que diminui em direção à cobertura. Em pórticos de aço de altura média e alta, isso deixa os andares superiores com uma margem pequena, justamente onde os modos de vibração altos sacodem mais forte, e pórticos dimensionados assim costumam colapsar nos andares de cima.',
        'O artigo modela o pórtico como uma viga de cisalhamento cuja rigidez se afina como uma parábola. Suas formas de vibração são então exatamente os polinômios de Legendre ímpares, o que dá uma fórmula fechada para o cortante adicional de que cada andar superior precisa.',
        'A fórmula foi posta à prova para valer: análises não lineares no tempo de pórticos de 4 a 20 andares sob 149 registros sísmicos de 21 terremotos, rodadas no solver não linear do próprio Stabileo e comparadas com o OpenSeesPy.',
      ],
      findings: [
        { value: '73,2% → 3,4%', text: 'No pórtico de 8 andares com amortecimento modal, redistribuir o cortante reduz os colapsos na metade superior de 73,2% para 3,4%, com 1,3% menos aço.' },
        { value: '+24,4%', text: 'A mesma redistribuição em 8 andares eleva a intensidade de colapso em 24,4%.' },
        { value: '0 de 149', text: 'A envoltória dos andares superiores elimina os colapsos determinantes no último andar de 8 a 20 andares, com no máximo cerca de 5% mais aço.' },
        { value: '99.028', text: 'Simulações do conjunto principal no Stabileo por trás desses números. A envoltória supera com clareza a distribuição de Chao–Goel–Lee em 8 e 12 andares; em 20 andares a comparação fica indefinida.' },
      ],
      figureAlt: 'Três painéis. Esquerda: em relação ao primeiro modo, o cortante de andar do segundo e do terceiro modo de vibração cresce em direção à cobertura, até 4 e 8 vezes essa razão na base. Centro: onde o pórtico de 8 andares colapsa; o perfil da norma põe 108 de 149 colapsos no último andar e os dois perfis de Legendre não põem nenhum ali. Direita: ganhos de capacidade de colapso em pórticos de 4 a 20 andares.',
      figureCaption: 'Os modos altos carregam o topo do edifício muito mais do que supõe o perfil da norma (esquerda). No pórtico de 8 andares, o perfil da norma colapsa no último andar com 108 de 149 registros; os dois perfis de Legendre levam isso a zero (centro).',
      machine: [
        'Este artigo não tem biblioteca em Lean 4: seus resultados modais em forma fechada são provados à mão no manuscrito.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos entre 1999 e 2023, e 99.028 simulações do conjunto principal (99.082 com 54 simulações de passo refinado) no solver dinâmico não linear do Stabileo, com fatoração em banda e atualizações de Woodbury.',
        'Comparado com um solver independente, o OpenSeesPy 3.8.0. O Stabileo coincide em 47 de 48 casos de referência; a única diferença veio de um erro no próprio OpenSees, IMKBilin::revertToLastCommit(), que reportamos.',
      ],
      limits: 'Os arquétipos são pórticos planos de aço idealizados, sem outros elementos. Omitem o cortante basal mínimo da ASCE 7-22, e todos os arquétipos de 20 andares excedem o limite do coeficiente de estabilidade: são modelos de pesquisa, não projetos conformes à norma. O solver dinâmico não linear está no motor do Stabileo e na sua ferramenta de linha de comando stabileo_ida (pull request #2740); o aplicativo web não roda essas análises.',
    },
  },
};
