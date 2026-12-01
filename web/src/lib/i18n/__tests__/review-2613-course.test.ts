import { expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const locales = ['es', 'en', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'];
const definesAxialBlock = (text: string) => /Tᵀ K_ax T = 0.*K_ax[^.;；]*EA\/L.*EA\/L/.test(text);

it.each(locales)('%s defines K_ax as the inextensible members’ EA/L and keeps it for extensible members', (locale) => {
  expect(definesAxialBlock(allDictFor(locale)['course.kinematics.dsm.rigid.reduce'])).toBe(true);
});

it('rejects the reduction that leaves K_ax undefined', () => {
  expect(definesAxialBlock('(δu_j − δu_i)·n = 0 ⇒ Tᵀ K_ax T = 0 (EA/L).')).toBe(false);
});

const ghLead: Record<string, string> = {
  es: 'Si la estructura es cinemáticamente estable, con GH = 0',
  en: 'If the structure is kinematically stable, statics is enough with GH = 0, and GH > 0',
  pt: 'Se a estrutura é cinematicamente estável, com GH = 0',
  de: 'Ist das Tragwerk kinematisch stabil, genügt bei GH = 0',
  fr: 'Si la structure est cinématiquement stable, la statique suffit avec GH = 0',
  tr: 'Yapı kinematik olarak stabil ise GH = 0',
  hu: 'Kinematikailag stabil szerkezetnél GH = 0',
  it: 'Se la struttura è cinematicamente stabile, con GH = 0',
  zh: '若结构几何不变，GH = 0',
  nl: 'Als de constructie kinematisch stabiel is, volstaat bij GH = 0',
};

const ghPositive: Record<string, string> = {
  es: 'con GH > 0 hacen falta GH ecuaciones de compatibilidad', en: 'GH > 0 requires GH compatibility equations',
  pt: 'com GH > 0 são necessárias GH equações de compatibilidade', de: 'bei GH > 0 sind GH Verträglichkeitsbedingungen nötig',
  fr: 'il faut GH équations de compatibilité avec GH > 0', tr: 'GH > 0 olduğunda GH adet süreklilik (uygunluk) denklemi gerekir',
  hu: 'GH > 0 esetén pedig GH darab kompatibilitási egyenletre van szükség', it: 'con GH > 0 servono GH equazioni di congruenza',
  zh: 'GH > 0 时需要 GH 个协调方程', nl: 'bij GH > 0 GH compatibiliteitsvergelijkingen nodig',
};

it.each(locales)('%s applies the stability condition to both indeterminacy clauses', (locale) => {
  expect(allDictFor(locale)['course.statics.gh.what']).toContain(ghLead[locale]);
  expect(allDictFor(locale)['course.statics.gh.what']).toContain(ghPositive[locale]);
});

it.each(locales)('%s counts the unit action as one contribution to the external virtual work', (locale) => {
  for (const key of ['course.statics.vw.why.disp', 'course.statics.vw.why.rot']) {
    expect(allDictFor(locale)[key]).toMatch(/r·c/);
  }
});

const axialComponent: Record<string, string> = {
  es: 'no tienen componente axial distribuida', en: 'have no distributed axial component', pt: 'não têm componente axial distribuída',
  de: 'keinen verteilten axialen Anteil', fr: 'pas de composante axiale répartie', hu: 'nincs megoszló tengelyirányú összetevője',
  tr: 'yayılı eksenel bileşeni olmadığında', it: 'non hanno una componente assiale distribuita', zh: '没有轴向分布分量',
  nl: 'geen verdeelde axiale component hebben',
};

const pointLoadRefusal = /nodal and member point loads|cargas nodales y puntuales|cargas nodais e pontuais|Einzellasten am Stab|charges nodales et ponctuelles|koncentrált terhek esetén|tekil yükler için|carichi nodali o puntuali|杆上集中荷载|knoop- en puntlasten|puntlasten op (de|een) staaf/;

it.each(Object.keys(axialComponent))('%s refuses axial recovery for the distributed axial component only', (locale) => {
  const text = allDictFor(locale)['steps.trusses.req.axialDistributedCompat'];
  expect(text).toContain(axialComponent[locale]);
  expect(text).not.toMatch(pointLoadRefusal);
});

it('the point-load refusal check catches the Dutch wording', () => {
  expect('De les weigert knoop- en puntlasten op een staaf.').toMatch(pointLoadRefusal);
  expect('De les weigert puntlasten op de staaf.').toMatch(pointLoadRefusal);
});

const nodalInertia: Record<string, string> = {
  es: 'inercia de rotación nodal asignada', en: 'assigned nodal rotary inertia', pt: 'inércia de rotação nodal atribuída',
  de: 'zugewiesene Knotendrehträgheit', fr: 'inertie de rotation nodale attribuée', hu: 'megadott csomóponti forgási tehetetlenség',
  tr: 'atanmış düğüm dönme ataleti', it: 'inerzia rotazionale nodale assegnata', zh: '指定的节点转动惯量', nl: 'toegekende rotatietraagheid in een knoop',
};

it.each(Object.keys(nodalInertia))('%s keeps an assigned nodal rotary inertia in the lumped mass description', (locale) => {
  expect(allDictFor(locale)['course.dynamics.mdof.mass.lumped']).toContain(nodalInertia[locale]);
});

const jumpComponent: Record<string, RegExp> = {
  es: /componente de la carga según el eje de la barra para N, o perpendicular a él para V/,
  en: /component along the member axis for N, or perpendicular to it for V/,
  pt: /componente da carga segundo o eixo da barra para N, ou perpendicular a ele para V/,
  de: /Komponente längs der Stabachse für N bzw\. senkrecht dazu für V/,
  fr: /composante selon l’axe de la barre pour N, ou perpendiculaire à cet axe pour V/,
  hu: /rúdtengely menti összetevője N-nél, illetve a tengelyre merőleges összetevője V-nél/,
  tr: /N için yükün çubuk ekseni boyunca, V için eksene dik bileşenidir/,
  it: /componente del carico lungo l’asse dell’asta per N, o perpendicolare a esso per V/,
  zh: /对 N 为荷载沿杆轴的分量，对 V 为垂直于杆轴的分量/,
  nl: /component van de last langs de staafas voor N, of loodrecht erop voor V/,
};

it.each(Object.keys(jumpComponent))('%s sizes the influence-line jump by the load component on an inclined member', (locale) => {
  expect(allDictFor(locale)['course.influence.doc.ord.jump']).toMatch(jumpComponent[locale]);
});

const pointLoadHinge: Record<string, string> = {
  es: 'Si cae sobre una carga concentrada', en: 'If it falls on a concentrated load', pt: 'Se cai sobre uma carga concentrada',
  de: 'Fällt er auf eine Einzellast', fr: 'S\'il tombe sur une charge concentrée', hu: 'Ha koncentrált teherre esik',
  tr: 'tekil bir yükün üstüne düşerse', it: 'Se cade su un carico concentrato', zh: '若该点落在集中荷载处', nl: 'Valt het op een puntlast',
};

it.each(Object.keys(pointLoadHinge))('%s limits the zero-shear hinge rule to smooth interior points', (locale) => {
  expect(allDictFor(locale)['course.plastic.kin.positionWhy']).toContain(pointLoadHinge[locale]);
});

it.each(locales)('known wrong result: #2613 — %s gives the smooth-hinge moment as a magnitude, so a hogging hinge is −Mp', (locale) => {
  const text = allDictFor(locale)['course.plastic.kin.positionWhy'];
  expect(text).toContain('|M| = Mp');
  expect(text).not.toMatch(/(?<!\|)M(?:oment)?\s*(?:=|equals|vale|ist gleich|vaut)\s*Mp|Mp-vel|Mp değerine|弯矩等于/);
});

it.each(locales)('%s does not infer a different mechanism from a virtual-work disagreement', (locale) => {
  const text = allDictFor(locale)['course.plastic.mech.vwDiffer'];
  expect(text).toContain('λc');
  expect(text).not.toMatch(/mechanism in the figure is not|mecanismo que muestra la figura no es|mecanismo da figura não é|Mechanismus in der Abbildung ist nicht|mécanisme de la figure n’est pas|ábrán látható mechanizmus nem|meccanismo in figura non è|mechanisme in de figuur is niet|[şŞ]ekildeki mekanizma[^.]*değil|图中的机构不是/);
});

it('Dutch G.6 names shear parallel to the flanges', async () => {
  const { default: steelNl } = await import('../locales/steel/nl');
  expect(steelNl['c301.g6.title']).toBe('§G.6 — Dwarskracht evenwijdig aan de flenzen (buiging om de zwakke as):');
});

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'])('%s eave-beam notice does not promise a fixed stiffness ratio', async (locale) => {
  const { default: steel } = await import(`../locales/steel/${locale}.ts`);
  expect(steel['generator.notice.bracingWithoutEaveBeams']).not.toMatch(/order of magnitude|orden de magnitud|ordem de magnitude|Größenordnung|ordre de grandeur|nagyságrenddel|bir mertebe|数量级|orde van grootte/);
});

it.each([
  ['pt', 'A distância entre os banzos ou camadas precisa ser maior que zero.'],
  ['it', 'La distanza tra i correnti o gli strati deve essere maggiore di zero.'],
  ['nl', 'De afstand tussen de randstaven of lagen moet groter zijn dan nul.'],
])('%s depth validation names the chord distance, not the section height', async (locale, text) => {
  const { default: steel } = await import(`../locales/steel/${locale}.ts`);
  expect(steel['generator.problem.depthPositive']).toBe(text);
});

const tonnes: Record<string, string> = {
  es: 'masa concentrada, que se ingresa en toneladas', en: 'concentrated mass, entered in tonnes', pt: 'massa concentrada, informada em toneladas',
  de: 'konzentrierte Masse, eingegeben in Tonnen', fr: 'masse concentrée, saisie en tonnes', hu: 'tonnában megadott összpontosított tömeg',
  tr: 'ton cinsinden girilen yoğunlaşmış bir kütledir', it: 'massa concentrata in tonnellate', zh: '以吨输入的集中质量', nl: 'geconcentreerde massa in ton',
};

it.each(Object.keys(tonnes))('%s point-mass help asks for a mass in tonnes, not a weight', (locale) => {
  expect(allDictFor(locale)['course.dynamics.ui.points.help']).toContain(tonnes[locale]);
});

it.each(locales)('%s SDOF refusal does not claim omitted masses always raise the frequency', (locale) => {
  expect(allDictFor(locale)['course.dynamics.sdof.err.otherMasses']).not.toMatch(/higher than the real|más alta que la real|mais alta que a real|più alta di quella reale|zu hoch heraus|plus haute que la réelle|magasabb lenne|gerçeğinden yüksek|偏高|hoger uitkomen/);
});

it.each(Object.keys(nodalInertia))('%s says only the segments give the rotations no mass in the lumped caption', (locale) => {
  const caption = allDictFor(locale)['course.dynamics.mass.lumped.caption'];
  expect(caption).toContain(nodalInertia[locale]);
  expect(caption).not.toMatch(/The rotations have no mass|Los giros no tienen masa|As rotações não têm massa|Die Verdrehungen haben keine Masse|Les rotations n.ont (?:aucune|pas de) masse|Az elfordulásoknak nincs tömege|Le rotazioni non hanno massa|De rotaties hebben geen massa|Dönmelerin kütlesi yok|转动没有质量/i);
});

it('the Italian point-mass help names the step-by-step explanations', () => {
  expect(allDictFor('it')['course.dynamics.ui.points.help']).toContain('le spiegazioni passo dopo passo');
});

it('the virtual-work ban catches the Turkish claim, not the bare noun phrase', () => {
  const ban = /[şŞ]ekildeki mekanizma[^.]*değil/;
  expect('Şekildeki mekanizma gerçek göçme mekanizması değil.').toMatch(ban);
  expect('Şekildeki mekanizma için λc hesaplanır.').not.toMatch(ban);
});
