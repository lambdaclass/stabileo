import { publicI18n } from '../../../lib/i18n/store.svelte';
const strings: Record<string, { axes: string; table: string }> = {
  en: { axes: '{y} against {x}', table: 'View chart data' },
  es: { axes: '{y} frente a {x}', table: 'Ver datos del gráfico' },
  pt: { axes: '{y} em função de {x}', table: 'Ver dados do gráfico' },
  de: { axes: '{y} über {x}', table: 'Diagrammdaten anzeigen' },
  fr: { axes: '{y} en fonction de {x}', table: 'Afficher les données du graphique' },
  tr: { axes: '{x} ile {y}', table: 'Grafik verilerini göster' },
  hu: { axes: '{y} a(z) {x} függvényében', table: 'Diagramadatok megjelenítése' },
  it: { axes: '{y} rispetto a {x}', table: 'Vedi i dati del grafico' },
  ru: { axes: '{y} в зависимости от {x}', table: 'Показать данные графика' },
  id: { axes: '{y} terhadap {x}', table: 'Lihat data grafik' },
  ja: { axes: '{x} に対する {y}', table: 'グラフのデータを表示' },
  vi: { axes: '{y} theo {x}', table: 'Xem dữ liệu biểu đồ' },
  ko: { axes: '{x}에 대한 {y}', table: '그래프 데이터 보기' },
  pl: { axes: '{y} w funkcji {x}', table: 'Pokaż dane wykresu' },
  zh: { axes: '{y} 随 {x} 的变化', table: '查看图表数据' },
  nl: { axes: '{y} tegen {x}', table: 'Grafiekgegevens weergeven' },
};
export const chartStrings = () => strings[publicI18n.locale] ?? strings.en;
