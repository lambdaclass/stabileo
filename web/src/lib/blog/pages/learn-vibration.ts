import { EXPECTED } from '../../learn/expected';
import type { StandingPage } from './cirsoc';
import { lessonPage } from './learn-parts';

const e = EXPECTED.vibration;

export const learnVibrationPage: StandingPage = {
  path: '/learn/vibration',
  updated: '2026-12-26',
  kind: 'lesson',
  i18n: lessonPage('vibration', [`${e.f1} Hz`, `${e.period} s`], {
    en: {
      title: 'Natural frequency and vibration modes of a beam',
      description: 'Solved exercise: the natural frequencies and mode shapes of a 6 m steel beam in Stabileo, compared with the exact formula.',
      lead: 'Every structure has frequencies at which it prefers to vibrate. You compute those of a beam from its own mass, see the mode shapes move and check the first one with the exact formula.',
      statement: [
        'A simply supported beam of 6 m, IPN 300, steel A36 (specific weight 78.5 kN/m³).',
        'The only mass is that of the beam. No loads are needed.',
        'Find the first natural frequency and its period.',
      ],
      steps: [
        'In "Node", create (0, 0) and (6, 0). In "Member", create 1–2. In "Support", put "Pin." at node 1 and "Roller" at node 2.',
        'Open "Advanced", then "Dynamic" under "Structural analysis". The first mode appears moving.',
        'Leave "Elements per member" at 4, the recommended value: the program divides the member inside, so its mass can move between the two nodes you drew.',
        'Read f and T of mode 1. Use the arrows to see the other modes: the second has a still point at midspan.',
      ],
      pictures: [
        { base: 'learn-vibration-mode', alt: 'Stabileo showing the first vibration mode of the beam, with its frequency and period', caption: 'The first mode is a half wave. The green line gives a certified interval for its frequency.' },
      ],
      rows: [
        ['Frequency of mode 1', 'π/(2·L²)·√(EI/m) = 26.0 Hz'],
        ['Period of mode 1', '1/26.0 = 0.038 s'],
      ],
      hand: [
        'The mass per meter is ρ·A/g = 78.5·0.0069/9.81 = 0.0552 t/m, and EI = 19 600 kN·m². The formula of a simply supported beam gives 26.0 Hz for the first mode.',
        'Mode n vibrates n² times faster: about 104 Hz the second and 234 Hz the third. With 4 elements the program gives 104.3 and 209.6 Hz: the third mode needs 8 to come out right.',
      ],
      next: [
        'Set "Elements per member" to 1 and see the warning: the first frequency rises to 28.8 Hz and the higher modes go missing, because one element cannot take the shape of a sine wave.',
        'Double the span and predict the frequency before you run it: it depends on 1/L².',
        'Open "Point masses" in the same panel and add a 1 t mass at a new node at midspan. The frequency drops.',
      ],
    },
    es: {
      title: 'Frecuencia natural y modos de vibración de una viga',
      description: 'Ejercicio resuelto: las frecuencias naturales y los modos de vibración de una viga de acero de 6 m en Stabileo, comparados con la fórmula exacta.',
      lead: 'Toda estructura tiene frecuencias a las que prefiere vibrar. Calculás las de una viga con su propia masa, ves moverse los modos y verificás el primero con la fórmula exacta.',
      statement: [
        'Una viga simplemente apoyada de 6 m, IPN 300, acero A36 (peso específico 78.5 kN/m³).',
        'La única masa es la de la viga. No hacen falta cargas.',
        'Hallar la primera frecuencia natural y su período.',
      ],
      steps: [
        'En "Nodo", creá (0, 0) y (6, 0). En "Barra", creá 1–2. En "Apoyo", poné "Artic." en el nodo 1 y "Móvil" en el nodo 2.',
        'Abrí "Avanzado", después "Dinámico" dentro de "Análisis de la estructura". Aparece el primer modo en movimiento.',
        'Dejá "Elementos por barra" en 4, el valor recomendado: el programa divide la barra por dentro para que su masa pueda moverse entre los dos nodos que dibujaste.',
        'Leé f y T del modo 1. Con las flechas ves los otros modos: el segundo tiene un punto quieto en el centro.',
      ],
      pictures: [
        { base: 'learn-vibration-mode', alt: 'Stabileo mostrando el primer modo de vibración de la viga, con su frecuencia y su período', caption: 'El primer modo es una media onda. La línea verde da un intervalo certificado para su frecuencia.' },
      ],
      rows: [
        ['Frecuencia del modo 1', 'π/(2·L²)·√(EI/m) = 26.0 Hz'],
        ['Período del modo 1', '1/26.0 = 0.038 s'],
      ],
      hand: [
        'La masa por metro es ρ·A/g = 78.5·0.0069/9.81 = 0.0552 t/m, y EI = 19 600 kN·m². La fórmula de la viga simplemente apoyada da 26.0 Hz para el primer modo.',
        'El modo n vibra n² veces más rápido: unos 104 Hz el segundo y 234 Hz el tercero. Con 4 elementos el programa da 104.3 y 209.6 Hz: el tercer modo necesita 8 para salir bien.',
      ],
      next: [
        'Poné "Elementos por barra" en 1 y mirá el aviso: la primera frecuencia sube a 28.8 Hz y faltan los modos más altos, porque un solo elemento no puede tomar la forma de una senoide.',
        'Duplicá la luz y predecí la frecuencia antes de calcular: depende de 1/L².',
        'Abrí "Masas puntuales" en el mismo panel y agregá una masa de 1 t en un nodo nuevo en el centro. La frecuencia baja.',
      ],
    },
    pt: {
      title: 'Frequência natural e modos de vibração de uma viga',
      description: 'Exercício resolvido: as frequências naturais e os modos de vibração de uma viga de aço de 6 m no Stabileo, comparados com a fórmula exata.',
      lead: 'Toda estrutura tem frequências em que prefere vibrar. Você calcula as de uma viga com a própria massa, vê os modos em movimento e confere o primeiro com a fórmula exata.',
      statement: [
        'Uma viga biapoiada de 6 m, IPN 300, aço A36 (peso específico 78.5 kN/m³).',
        'A única massa é a da viga. Não são necessárias cargas.',
        'Determinar a primeira frequência natural e o seu período.',
      ],
      steps: [
        'Em "Nó", crie (0, 0) e (6, 0). Em "Barra", crie 1–2. Em "Apoio", coloque "Art." no nó 1 e "Móvel" no nó 2.',
        'Abra "Avançado", depois "Dinâmica" em "Análise da estrutura". Aparece o primeiro modo em movimento.',
        'Deixe "Elementos por barra" em 4, o valor recomendado: o programa divide a barra por dentro para que a massa possa se mover entre os dois nós que você desenhou.',
        'Leia f e T do modo 1. Com as setas você vê os outros modos: o segundo tem um ponto parado no meio do vão.',
      ],
      pictures: [
        { base: 'learn-vibration-mode', alt: 'Stabileo mostrando o primeiro modo de vibração da viga, com a frequência e o período', caption: 'O primeiro modo é uma meia onda. A linha verde dá um intervalo certificado para a frequência.' },
      ],
      rows: [
        ['Frequência do modo 1', 'π/(2·L²)·√(EI/m) = 26.0 Hz'],
        ['Período do modo 1', '1/26.0 = 0.038 s'],
      ],
      hand: [
        'A massa por metro é ρ·A/g = 78.5·0.0069/9.81 = 0.0552 t/m, e EI = 19 600 kN·m². A fórmula da viga biapoiada dá 26.0 Hz para o primeiro modo.',
        'O modo n vibra n² vezes mais rápido: cerca de 104 Hz o segundo e 234 Hz o terceiro. Com 4 elementos o programa dá 104.3 e 209.6 Hz: o terceiro modo precisa de 8 para sair correto.',
      ],
      next: [
        'Coloque "Elementos por barra" em 1 e veja o aviso: a primeira frequência sobe para 28.8 Hz e faltam os modos mais altos, porque um único elemento não consegue tomar a forma de uma senoide.',
        'Dobre o vão e preveja a frequência antes de calcular: ela depende de 1/L².',
        'Abra "Massas pontuais" no mesmo painel e acrescente uma massa de 1 t em um nó novo no meio do vão. A frequência diminui.',
      ],
    },
  }),
};
