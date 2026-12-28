import type { Block } from '../types';
import type { StandingPage } from './cirsoc';
import type { LessonSlug } from './learn-parts';

type Entry = [slug: LessonSlug, why: string];

const list = (entries: Entry[]): Block[] => entries.map(([slug, t]) => ({ k: 'link', slug: `/learn/${slug}`, t }));

const GUIDE = 'https://github.com/lambdaclass/stabileo/blob/main/docs/guide';

export const learnPage: StandingPage = {
  path: '/learn',
  updated: '2026-12-26',
  i18n: {
    en: {
      title: 'Learn Stabileo with ten solved exercises',
      metaTitle: 'Learn Stabileo: ten solved exercises of structural analysis',
      description: 'Ten solved exercises to learn Stabileo by doing: from a simple beam to a steel shed and a concrete building, with steps and results to compare.',
      eyebrow: 'Workbook',
      lead: 'Ten problems to redo on your own, from a beam on two supports to a three-story building with its reinforcement. Each one has the statement, every step, the results you should get, the hand check and the finished model to open.',
      blocks: [
        { k: 'h', t: 'How to use it' },
        { k: 'ul', items: [
          'Follow the order: each exercise uses the tools of the previous ones and adds new ones.',
          'Open the empty project of the exercise in one tab and the page in another. There is nothing to install; the app may ask you for a free account.',
          'Compare your numbers with the table. If one does not match, open the finished model and look for the difference.',
          'Then change something and predict the result before solving. That is where most of the learning happens.',
        ] },
        { k: 'h', t: 'Plane structures' },
        ...list([
          ['simple-beam', 'Draw, load, solve and read results:'],
          ['continuous-beam', 'Load cases, combinations and envelope:'],
          ['truss', 'Axial forces, joints and sections:'],
          ['portal-frame', 'Side load, second order and buckling:'],
          ['settlement-temperature', 'Forces that appear without loads:'],
          ['influence-lines', 'Loads that move:'],
        ]),
        { k: 'h', t: 'Space and vibration' },
        ...list([
          ['space-frame', 'The third dimension, with torsion:'],
          ['vibration', 'Frequencies and mode shapes:'],
        ]),
        { k: 'h', t: 'Complete projects in PRO' },
        ...list([
          ['steel-shed', 'Generate, load, check and correct:'],
          ['concrete-building', 'Draw on the plan and design the reinforcement:'],
        ]),
        { k: 'h', t: 'What else there is to learn from' },
        { k: 'ext', href: `${GUIDE}/en/README.md`, label: 'User guide', t: 'What every tool does, with the theory behind it:' },
        { k: 'link', slug: 'learn-structural-analysis-step-by-step', t: 'The analysis solved by hand on your own model, step by step:' },
        { k: 'p', t: 'Inside the app, "View tutorials" in the "File" menu opens guided tours that point at each button, and "Open example…" has finished structures of every kind.' },
        { k: 'note', t: 'Is a tool missing here, or did a step not work as written? Tell us from "Send a comment" in the app and we will fix it.' },
      ],
      faqTitle: '', faq: [],
    },
    es: {
      title: 'Aprendé Stabileo con diez ejercicios resueltos',
      metaTitle: 'Aprendé Stabileo: diez ejercicios resueltos de cálculo estructural',
      description: 'Diez ejercicios resueltos para aprender Stabileo haciendo: de una viga simple a una nave de acero y un edificio de hormigón, con pasos y resultados.',
      eyebrow: 'Cuaderno de ejercicios',
      lead: 'Diez problemas para rehacer por tu cuenta, desde una viga con dos apoyos hasta un edificio de tres plantas con sus armaduras. Cada uno trae el enunciado, todos los pasos, los resultados que tenés que obtener, la verificación a mano y el modelo terminado para abrir.',
      blocks: [
        { k: 'h', t: 'Cómo usarlo' },
        { k: 'ul', items: [
          'Seguí el orden: cada ejercicio usa las herramientas de los anteriores y suma otras nuevas.',
          'Abrí el proyecto en blanco del ejercicio en una pestaña y la página en otra. No hay nada que instalar; la app puede pedirte una cuenta gratuita.',
          'Compará tus números con la tabla. Si alguno no coincide, abrí el modelo terminado y buscá la diferencia.',
          'Después cambiá algo y predecí el resultado antes de calcular. Ahí es donde más se aprende.',
        ] },
        { k: 'h', t: 'Estructuras planas' },
        ...list([
          ['simple-beam', 'Dibujar, cargar, calcular y leer resultados:'],
          ['continuous-beam', 'Estados de carga, combinaciones y envolvente:'],
          ['truss', 'Esfuerzos axiles, nudos y secciones:'],
          ['portal-frame', 'Carga lateral, segundo orden y pandeo:'],
          ['settlement-temperature', 'Esfuerzos que aparecen sin cargas:'],
          ['influence-lines', 'Cargas que se mueven:'],
        ]),
        { k: 'h', t: 'Espacio y vibraciones' },
        ...list([
          ['space-frame', 'La tercera dimensión, con torsión:'],
          ['vibration', 'Frecuencias y modos de vibración:'],
        ]),
        { k: 'h', t: 'Proyectos completos en PRO' },
        ...list([
          ['steel-shed', 'Generar, cargar, verificar y corregir:'],
          ['concrete-building', 'Dibujar en planta y dimensionar armaduras:'],
        ]),
        { k: 'h', t: 'Con qué más podés aprender' },
        { k: 'ext', href: `${GUIDE}/es/README.md`, label: 'Guía de usuario', t: 'Qué hace cada herramienta, con la teoría que hay detrás:' },
        { k: 'link', slug: 'learn-structural-analysis-step-by-step', t: 'El cálculo resuelto a mano sobre tu propio modelo, paso a paso:' },
        { k: 'p', t: 'Dentro de la app, "Ver tutoriales" en el menú "Archivo" abre recorridos guiados que señalan cada botón, y "Abrir ejemplo…" tiene estructuras terminadas de todo tipo.' },
        { k: 'note', t: '¿Falta una herramienta o un paso no funcionó como está escrito? Contanos desde "Enviar un comentario" en la app y lo corregimos.' },
      ],
      faqTitle: '', faq: [],
    },
    pt: {
      title: 'Aprenda Stabileo com dez exercícios resolvidos',
      metaTitle: 'Aprenda Stabileo: dez exercícios resolvidos de análise estrutural',
      description: 'Dez exercícios resolvidos para aprender Stabileo fazendo: de uma viga simples a um galpão de aço e um edifício de concreto, com passos e resultados.',
      eyebrow: 'Caderno de exercícios',
      lead: 'Dez problemas para refazer por conta própria, de uma viga com dois apoios a um edifício de três pavimentos com as armaduras. Cada um traz o enunciado, todos os passos, os resultados que você deve obter, a conferência à mão e o modelo pronto para abrir.',
      blocks: [
        { k: 'h', t: 'Como usar' },
        { k: 'ul', items: [
          'Siga a ordem: cada exercício usa as ferramentas dos anteriores e acrescenta outras novas.',
          'Abra o projeto em branco do exercício em uma aba e a página em outra. Não há nada para instalar; o app pode pedir uma conta gratuita.',
          'Compare os seus números com a tabela. Se algum não coincidir, abra o modelo pronto e procure a diferença.',
          'Depois mude algo e preveja o resultado antes de calcular. É aí que mais se aprende.',
        ] },
        { k: 'h', t: 'Estruturas planas' },
        ...list([
          ['simple-beam', 'Desenhar, carregar, calcular e ler resultados:'],
          ['continuous-beam', 'Casos de carga, combinações e envoltória:'],
          ['truss', 'Esforços normais, nós e seções:'],
          ['portal-frame', 'Carga lateral, segunda ordem e flambagem:'],
          ['settlement-temperature', 'Esforços que aparecem sem cargas:'],
          ['influence-lines', 'Cargas que se movem:'],
        ]),
        { k: 'h', t: 'Espaço e vibrações' },
        ...list([
          ['space-frame', 'A terceira dimensão, com torção:'],
          ['vibration', 'Frequências e modos de vibração:'],
        ]),
        { k: 'h', t: 'Projetos completos no PRO' },
        ...list([
          ['steel-shed', 'Gerar, carregar, verificar e corrigir:'],
          ['concrete-building', 'Desenhar em planta e dimensionar armaduras:'],
        ]),
        { k: 'h', t: 'Com o que mais você pode aprender' },
        { k: 'ext', href: `${GUIDE}/en/README.md`, label: 'Guia do usuário (em inglês)', t: 'O que cada ferramenta faz, com a teoria por trás:' },
        { k: 'link', slug: 'learn-structural-analysis-step-by-step', t: 'O cálculo resolvido à mão no seu próprio modelo, passo a passo:' },
        { k: 'p', t: 'Dentro do app, "Ver tutoriais" no menu "Arquivo" abre percursos guiados que apontam cada botão, e "Abrir exemplo…" tem estruturas prontas de todo tipo.' },
        { k: 'note', t: 'Falta uma ferramenta ou um passo não funcionou como está escrito? Conte para nós em "Enviar um comentário" no app e corrigimos.' },
      ],
      faqTitle: '', faq: [],
    },
  },
};
