/** Topic relationships, kept behind the Research/Tools route boundary. */
export const RELATED: Record<string, string[]> = {
  'simply-supported-beam': ['benchmarks/macneal-harder-1985', 'benchmarks/navier-plate'],
  'cantilever-beam': ['benchmarks/mattiasson-elastica', 'benchmarks/macneal-harder-1985'],
  'column-buckling': ['stability/ferrari-sigmund-2025', 'mechanics/biggins-2026'],
  'continuous-beam': ['benchmarks/cross-1932', 'benchmarks/macneal-harder-1985'],
  'three-support-beam': ['benchmarks/cross-1932', 'benchmarks/macneal-harder-1985'],
  'arch': ['mechanics/heyman-1966', 'benchmarks/dadeppo-arch-1975', 'mechanics/biggins-2026'],
  'rc-beam': ['case-studies/jakobsen-1994', 'benchmarks/mander-1988'],
  'rc-column': ['benchmarks/mander-1988'],
  'portal-frame': ['benchmarks/lee-frame-1968', 'benchmarks/plastic-collapse'],
  'truss-2d': ['metamaterials/grossman-2026', 'form-finding/pastrana-2026', 'benchmarks/riks-crisfield'],
  'influence-line': ['benchmarks/macneal-harder-1985'],
  'beam-natural-frequency': ['benchmarks/newmark-1959', 'benchmarks/cqc-1981'],
};
export const RELATED_COPY: Record<string, string[]> = {
  en: ['Related research and calculators', 'Research gallery', 'Free calculators', 'Engineering blog'],
  es: ['Investigación y calculadoras relacionadas', 'Galería de investigación', 'Calculadoras gratuitas', 'Blog de ingeniería'],
  pt: ['Pesquisa e calculadoras relacionadas', 'Galeria de pesquisa', 'Calculadoras gratuitas', 'Blog de engenharia'],
  de: ['Verwandte Forschung und Rechner', 'Forschungsgalerie', 'Kostenlose Rechner', 'Ingenieurblog'],
  fr: ['Recherche et calculateurs associés', 'Galerie de recherche', 'Calculateurs gratuits', 'Blog d’ingénierie'],
  tr: ['İlgili araştırmalar ve hesaplayıcılar', 'Araştırma galerisi', 'Ücretsiz hesaplayıcılar', 'Mühendislik blogu'],
  hu: ['Kapcsolódó kutatások és kalkulátorok', 'Kutatási galéria', 'Ingyenes kalkulátorok', 'Mérnöki blog'],
  it: ['Ricerche e calcolatori correlati', 'Galleria della ricerca', 'Calcolatori gratuiti', 'Blog di ingegneria'],
  ru: ['Связанные исследования и калькуляторы', 'Галерея исследований', 'Бесплатные калькуляторы', 'Инженерный блог'],
  id: ['Riset dan kalkulator terkait', 'Galeri riset', 'Kalkulator gratis', 'Blog rekayasa'],
  ja: ['関連するリサーチと計算ツール', 'リサーチ一覧', '無料の計算ツール', 'エンジニアリングブログ'],
  vi: ['Nghiên cứu và máy tính liên quan', 'Thư viện nghiên cứu', 'Máy tính miễn phí', 'Blog kỹ thuật'],
  ko: ['관련 연구와 계산기', '연구 갤러리', '무료 계산기', '엔지니어링 블로그'],
  pl: ['Powiązane badania i kalkulatory', 'Galeria badań', 'Darmowe kalkulatory', 'Blog inżynierski'],
  zh: ['相关研究与计算器', '研究示例库', '免费计算器', '工程博客'],
  nl: ['Gerelateerd onderzoek en rekentools', 'Onderzoeksgalerij', 'Gratis rekentools', 'Engineeringblog'],
};
export function relatedPaths(path: string) {
  const clean = path.replace(/\/$/, '');
  return clean.startsWith('/tools/') ? (RELATED[clean.slice(7)] ?? []).map(p => `/research/${p}`)
    : Object.entries(RELATED).filter(([, papers]) => papers.some(p => `/research/${p}` === clean)).map(([tool]) => `/tools/${tool}`);
}
