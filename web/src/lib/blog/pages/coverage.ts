import type { StandingPage } from './cirsoc';

export const coveragePage: StandingPage = {
  path: '/coverage',
  updated: '2026-12-13',
  i18n: {
    es: {
      title: 'Stabileo en el mundo: idiomas, perfiles y normas',
      metaTitle: 'Idiomas, perfiles de acero y normas de Stabileo, país por país',
      description: 'Cuántos idiomas, perfiles, materiales y normas de cargas, sismo, hormigón, acero, madera y puentes tiene Stabileo, qué está en camino y qué está planificado.',
      eyebrow: 'Cobertura',
      lead: 'Cada país trae su idioma, sus perfiles de acero y sus normas. Este panel cuenta lo que Stabileo ya tiene disponible, lo que está en camino y lo que está planificado. Lo disponible se cuenta desde el propio código del programa cada vez que se publica el sitio, así que el panel se actualiza solo.',
      blocks: [
        {
          k: 'coverage',
          labels: {
            groups: { language: 'Idioma', catalogues: 'Catálogos', loads: 'Cargas', design: 'Diseño' },
            areas: { languages: 'Idiomas', sections: 'Perfiles de acero', materials: 'Materiales', loads: 'Cargas y combinaciones', wind: 'Viento', seismic: 'Sismo', concrete: 'Hormigón armado', steel: 'Acero', masonry: 'Mampostería', timber: 'Madera', bridges: 'Puentes' },
            units: { languages: { one: '{n} idioma', other: '{n} idiomas' }, sections: { one: '{n} perfil', other: '{n} perfiles' }, materials: { one: '{n} calidad', other: '{n} calidades' }, loads: { one: '{n} norma', other: '{n} normas' }, wind: { one: '{n} norma', other: '{n} normas' }, seismic: { one: '{n} norma', other: '{n} normas' }, concrete: { one: '{n} norma', other: '{n} normas' }, steel: { one: '{n} norma', other: '{n} normas' }, masonry: { one: '{n} norma', other: '{n} normas' }, timber: { one: '{n} norma', other: '{n} normas' }, bridges: { one: '{n} norma', other: '{n} normas' } },
            available: 'Disponible',
            review: 'En camino',
            planned: 'Planificado',
            none: 'Todavía sin cobertura',
            map: 'Ver en el mapa',
            mapNote: 'Cada país toma el mejor estado de lo que tiene. Un idioma pinta los países donde es oficial. Las normas EN se aplican con los valores recomendados; de los anexos nacionales, por ahora sólo está el del Reino Unido.',
            verifiedShare: 'Verificación completa: {n}',
            states: { verified: 'Verificada', partial: 'Falta validar', incomplete: 'Cobertura parcial', outdated: 'Edición anterior' },
          },
        },
        { k: 'h', t: 'Cómo se cuenta' },
        {
          k: 'ul',
          items: [
            'Disponible: lo que ya está en stabileo.com. Se cuenta desde los catálogos y las listas de normas del programa cada vez que se publica.',
            'En camino: lo que está terminado y en revisión antes de publicarse.',
            'Planificado: lo que está documentado en la hoja de ruta, con la norma identificada, y todavía no tiene una versión en revisión.',
            'Los perfiles se cuentan uno por uno, según el país o la región de la norma que los define. Los materiales son las calidades de acero, aluminio, hormigón y madera que trae cada región.',
            'Verificada quiere decir que la norma se contrastó con su texto oficial y con ejemplos resueltos publicados; "falta validar", que está implementada y probada, pero esa comparación todavía no terminó. En perfiles y materiales, la verificación completa cuenta los que reproducen su fuente: cada perfil, rearmado desde sus dimensiones, coincide con el área y las inercias de su tabla, y cada calidad se leyó en su norma.',
          ],
        },
        { k: 'h', t: 'Qué quiere decir que una norma esté disponible' },
        {
          k: 'p',
          t: 'Que Stabileo la aplica: verifica con sus cláusulas y cita cada una en los resultados. Una norma disponible puede seguir marcada como experimental mientras se completa su verificación, como pasa hoy con CIRSOC 301. Cada idioma disponible está traducido entero: el programa, el sitio, el blog y las notas de versión.',
        },
        { k: 'note', t: '¿Falta tu idioma o la norma de tu país? Escribinos desde el programa, con «Enviar un comentario».' },
      ],
      faqTitle: 'Preguntas frecuentes',
      faq: [
        { q: '¿Cada cuánto se actualiza el panel?', a: 'Con cada publicación del sitio. Lo disponible se cuenta desde el código de Stabileo al armar el sitio, así que no depende de que alguien lo cambie a mano.' },
        { q: '¿Por qué una norma planificada todavía no está disponible?', a: 'Porque antes tiene que estar contrastada con su texto oficial y con ejemplos resueltos independientes. Recién entonces se escribe, se prueba y pasa a revisión.' },
      ],
    },
    en: {
      title: 'Stabileo around the world: languages, sections and codes',
      metaTitle: 'Stabileo’s languages, steel sections and design codes, country by country',
      description: 'How many languages, sections, materials and load, seismic, concrete, steel, timber and bridge codes Stabileo has, what is on the way and what is planned.',
      eyebrow: 'Coverage',
      lead: 'Every country brings its own language, steel sections and codes. This panel counts what Stabileo already has available, what is on the way and what is planned. What is available is counted from the program’s own code every time the site is published, so the panel keeps itself up to date.',
      blocks: [
        {
          k: 'coverage',
          labels: {
            groups: { language: 'Language', catalogues: 'Catalogues', loads: 'Loads', design: 'Design' },
            areas: { languages: 'Languages', sections: 'Steel sections', materials: 'Materials', loads: 'Loads and combinations', wind: 'Wind', seismic: 'Seismic', concrete: 'Reinforced concrete', steel: 'Steel', masonry: 'Masonry', timber: 'Timber', bridges: 'Bridges' },
            units: { languages: { one: '{n} language', other: '{n} languages' }, sections: { one: '{n} section', other: '{n} sections' }, materials: { one: '{n} grade', other: '{n} grades' }, loads: { one: '{n} code', other: '{n} codes' }, wind: { one: '{n} code', other: '{n} codes' }, seismic: { one: '{n} code', other: '{n} codes' }, concrete: { one: '{n} code', other: '{n} codes' }, steel: { one: '{n} code', other: '{n} codes' }, masonry: { one: '{n} code', other: '{n} codes' }, timber: { one: '{n} code', other: '{n} codes' }, bridges: { one: '{n} code', other: '{n} codes' } },
            available: 'Available',
            review: 'On the way',
            planned: 'Planned',
            none: 'Not covered yet',
            map: 'See it on the map',
            mapNote: 'Each country takes the best state of what it has. A language colours the countries where it is official. EN codes are applied with their recommended values; of the national annexes, only the UK’s is in so far.',
            verifiedShare: 'Fully verified: {n}',
            states: { verified: 'Verified', partial: 'Validation pending', incomplete: 'Partial coverage', outdated: 'Earlier edition' },
          },
        },
        { k: 'h', t: 'How it is counted' },
        {
          k: 'ul',
          items: [
            'Available: what is already on stabileo.com. It is counted from the program’s catalogues and code lists every time the site is published.',
            'On the way: what is finished and in review before it is published.',
            'Planned: what is documented in the roadmap, with the code identified, and has no version in review yet.',
            'Sections are counted one by one, by the country or region of the standard that defines them. Materials are the grades of steel, aluminium, concrete and timber each region brings.',
            'Verified means the code was checked against its official text and against published worked examples; "validation pending" means it is implemented and tested, but that comparison is not finished yet. For sections and materials, the fully verified count is those that reproduce their source: each section, rebuilt from its dimensions, matches the area and inertias in its table, and each grade was read in its standard.',
          ],
        },
        { k: 'h', t: 'What it means for a code to be available' },
        {
          k: 'p',
          t: 'That Stabileo applies it: it checks with the code’s clauses and cites each one in the results. An available code can still be labelled experimental while its verification is completed, as CIRSOC 301 is today. Each available language is translated in full: the program, the website, the blog and the release notes.',
        },
        { k: 'note', t: 'Is your language or your country’s code missing? Write to us from the program, with “Send a comment”.' },
      ],
      faqTitle: 'Frequently asked questions',
      faq: [
        { q: 'How often is the panel updated?', a: 'With every release of the website. What is available is counted from Stabileo’s code when the site is built, so it does not depend on anyone changing it by hand.' },
        { q: 'Why is a planned code not available yet?', a: 'Because it first has to be checked against its official text and against independent worked examples. Only then is it written, tested and sent to review.' },
      ],
    },
    pt: {
      title: 'Stabileo no mundo: idiomas, perfis e normas',
      metaTitle: 'Idiomas, perfis de aço e normas do Stabileo, país por país',
      description: 'Quantos idiomas, perfis, materiais e normas de cargas, sismo, concreto, aço, madeira e pontes o Stabileo tem, o que está a caminho e o que está planejado.',
      eyebrow: 'Cobertura',
      lead: 'Cada país traz seu idioma, seus perfis de aço e suas normas. Este painel conta o que o Stabileo já tem disponível, o que está a caminho e o que está planejado. O que está disponível é contado a partir do próprio código do programa a cada publicação do site, então o painel se atualiza sozinho.',
      blocks: [
        {
          k: 'coverage',
          labels: {
            groups: { language: 'Idioma', catalogues: 'Catálogos', loads: 'Cargas', design: 'Dimensionamento' },
            areas: { languages: 'Idiomas', sections: 'Perfis de aço', materials: 'Materiais', loads: 'Cargas e combinações', wind: 'Vento', seismic: 'Sismo', concrete: 'Concreto armado', steel: 'Aço', masonry: 'Alvenaria', timber: 'Madeira', bridges: 'Pontes' },
            units: { languages: { one: '{n} idioma', other: '{n} idiomas' }, sections: { one: '{n} perfil', other: '{n} perfis' }, materials: { one: '{n} classe', other: '{n} classes' }, loads: { one: '{n} norma', other: '{n} normas' }, wind: { one: '{n} norma', other: '{n} normas' }, seismic: { one: '{n} norma', other: '{n} normas' }, concrete: { one: '{n} norma', other: '{n} normas' }, steel: { one: '{n} norma', other: '{n} normas' }, masonry: { one: '{n} norma', other: '{n} normas' }, timber: { one: '{n} norma', other: '{n} normas' }, bridges: { one: '{n} norma', other: '{n} normas' } },
            available: 'Disponível',
            review: 'A caminho',
            planned: 'Planejado',
            none: 'Ainda sem cobertura',
            map: 'Ver no mapa',
            mapNote: 'Cada país recebe o melhor estado do que tem. Um idioma pinta os países onde é oficial. As normas EN são aplicadas com os valores recomendados; dos anexos nacionais, por enquanto só está o do Reino Unido.',
            verifiedShare: 'Verificação completa: {n}',
            states: { verified: 'Verificada', partial: 'Validação pendente', incomplete: 'Cobertura parcial', outdated: 'Edição anterior' },
          },
        },
        { k: 'h', t: 'Como se conta' },
        {
          k: 'ul',
          items: [
            'Disponível: o que já está no stabileo.com. É contado a partir dos catálogos e das listas de normas do programa a cada publicação.',
            'A caminho: o que está pronto e em revisão antes de ser publicado.',
            'Planejado: o que está documentado no roteiro, com a norma identificada, e ainda não tem uma versão em revisão.',
            'Os perfis são contados um a um, pelo país ou pela região da norma que os define. Os materiais são as classes de aço, alumínio, concreto e madeira que cada região traz.',
            'Verificada quer dizer que a norma foi conferida com o texto oficial e com exemplos resolvidos publicados; "validação pendente", que está implementada e testada, mas essa comparação ainda não terminou. Em perfis e materiais, a verificação completa conta os que reproduzem a sua fonte: cada perfil, refeito a partir das suas dimensões, coincide com a área e as inércias da sua tabela, e cada qualidade foi lida na sua norma.',
          ],
        },
        { k: 'h', t: 'O que significa uma norma estar disponível' },
        {
          k: 'p',
          t: 'Que o Stabileo a aplica: verifica com as cláusulas da norma e cita cada uma nos resultados. Uma norma disponível ainda pode estar marcada como experimental enquanto sua verificação é concluída, como acontece hoje com a CIRSOC 301. Cada idioma disponível está traduzido por inteiro: o programa, o site, o blog e as notas de versão.',
        },
        { k: 'note', t: 'Falta o seu idioma ou a norma do seu país? Escreva para nós pelo programa, em “Enviar um comentário”.' },
      ],
      faqTitle: 'Perguntas frequentes',
      faq: [
        { q: 'Com que frequência o painel é atualizado?', a: 'A cada publicação do site. O que está disponível é contado a partir do código do Stabileo quando o site é gerado, então não depende de alguém mudar à mão.' },
        { q: 'Por que uma norma planejada ainda não está disponível?', a: 'Porque antes ela precisa ser conferida com o texto oficial e com exemplos resolvidos independentes. Só então é escrita, testada e enviada para revisão.' },
      ],
    },
  },
};
