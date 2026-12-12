type Card = { title: string; hook: string };

/** Gallery cards, in Spanish and Portuguese, for experiments whose page is still published only in English. */
export const ENGLISH_ONLY_CARDS: Record<string, { es: Card; pt: Card; hu?: Card; it?: Card; zh?: Card; nl?: Card; ru?: Card; id?: Card; ja?: Card; vi?: Card; ko?: Card; pl?: Card }> = {
  'shell-obstacle-course': {
    es: { title: 'Pista de obstáculos para cáscaras — Belytschko et al. (1985)', hook: 'Refiná la cubierta, el cilindro y el hemisferio; mirá en vivo la precisión del motor de producción, fallas incluidas.' },
    pt: { title: 'Pista de obstáculos para cascas — Belytschko et al. (1985)', hook: 'Refine a cobertura, o cilindro e o hemisfério; veja ao vivo a precisão do motor de produção, falhas incluídas.' },
    hu: { title: 'Héjelemek akadálypályája — Belytschko et al. (1985)', hook: 'Finomítsa a tető, a henger és a félgömb hálóját, és nézze élőben a termékben használt megoldó pontosságát, a hibás eseteket is beleértve.' },
    it: { title: 'Percorso a ostacoli per i gusci — Belytschko et al. (1985)', hook: 'Raffina la copertura, il cilindro e l’emisfero; osserva dal vivo la precisione del motore di produzione, errori compresi.' },
    ru: { title: 'Полоса препятствий для оболочек — Belytschko et al. (1985)', hook: 'Уточняйте сетку покрытия, цилиндра и полусферы; смотрите в реальном времени точность рабочего ядра расчёта, включая сбои.' },
    id: { title: 'Arena rintangan untuk cangkang — Belytschko et al. (1985)', hook: 'Haluskan atap, silinder, dan hemisfer; lihat langsung akurasi mesin produksi, termasuk kegagalannya.' },
    ja: { title: 'シェルの障害物コース — Belytschko ほか (1985)', hook: '屋根、円筒、半球を細分化して、製品版エンジンの精度を、失敗した場合も含めてライブで確かめましょう。' },
    vi: { title: 'Đường đua chướng ngại vật cho vỏ — Belytschko et al. (1985)', hook: 'Hãy chia lưới mái, hình trụ và bán cầu; xem trực tiếp độ chính xác của bộ giải bản sản xuất, kể cả những chỗ nó thất bại.' },
    ko: { title: '쉘 장애물 코스 — Belytschko et al. (1985)', hook: '지붕, 원통, 반구를 세분화해 보세요. 실패 사례를 포함해 실제 엔진의 정확도를 실시간으로 확인할 수 있습니다.' },
    pl: { title: 'Tor przeszkód dla powłok — Belytschko et al. (1985)', hook: 'Zagęszczaj siatkę dachu, walca i półkuli; obserwuj na żywo dokładność silnika produkcyjnego, łącznie z jego niepowodzeniami.' },
    zh: { title: '壳单元障碍赛 — Belytschko et al. (1985)', hook: '加密屋面、圆柱和半球的网格，实时查看生产环境计算引擎的精度，包括失败的算例。' },
    nl: { title: 'Hindernisbaan voor schalen — Belytschko et al. (1985)', hook: 'Verfijn het dak, de cilinder en de halve bol en zie live hoe nauwkeurig de productie-engine is, inclusief de mislukkingen.' },
  },
  'macneal-harder-1985': {
    es: { title: 'MacNeal–Harder (1985): ensayos del motor', hook: 'Ejecutá el motor de producción sobre casos de precisión compartidos; revisá cada resultado, fallas incluidas.' },
    pt: { title: 'MacNeal–Harder (1985): testes do motor', hook: 'Execute o motor de produção em casos de precisão compartilhados; examine cada resultado, falhas incluídas.' },
  },
};

export function englishOnlyCard(paperId: string, locale: string): Card | undefined {
  return locale === 'es' || locale === 'pt' || locale === 'hu' || locale === 'it' || locale === 'zh' || locale === 'nl' || locale === 'ru' || locale === 'id' || locale === 'ja' || locale === 'vi' || locale === 'ko' || locale === 'pl' ? ENGLISH_ONLY_CARDS[paperId]?.[locale] : undefined;
}
