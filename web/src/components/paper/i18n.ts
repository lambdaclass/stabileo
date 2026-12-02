import { publicI18n, type PublicLocale } from '../../lib/i18n/store.svelte';

/** The page around the paper; the paper itself is in English, translated from the Spanish original. */
type PaperStrings = { venue: string; download: string; original: string; language: string; metaTitle: string; metaDescription: string };

const S: Record<'es' | 'en', PaperStrings> & Partial<Record<PublicLocale, PaperStrings>> = {
  es: {
    venue: 'Trabajo presentado en las 29.ª Jornadas Argentinas de Ingeniería Estructural (JAIE 2026).',
    download: 'Descargar PDF',
    original: 'Original en castellano (PDF)',
    language: 'Esta es la traducción al inglés; el original en castellano se puede descargar.',
    metaTitle: 'Desarrollo de un agente estructural de cálculo sobre un solver verificado (artículo, en inglés) — Stabileo',
    metaDescription: 'El paper completo, en inglés: un agente de IA para cálculo estructural es confiable sólo si orquesta un solver verificado y no genera números por su cuenta.',
  },
  en: {
    venue: 'Presented at the 29th Argentine Structural Engineering Conference (JAIE 2026).',
    download: 'Download PDF',
    original: 'Spanish original (PDF)',
    language: '',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (paper) — Stabileo',
    metaDescription: 'The full paper: an AI agent for structural calculation is reliable only if it orchestrates a verified solver and never produces a number on its own.',
  },
  pt: {
    venue: 'Trabalho apresentado nas 29.ª Jornadas Argentinas de Engenharia Estrutural (JAIE 2026).',
    download: 'Baixar PDF',
    original: 'Original em espanhol (PDF)',
    language: 'Esta é a tradução para o inglês; o original em espanhol pode ser baixado.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (artigo, em inglês) — Stabileo',
    metaDescription: 'O artigo completo, em inglês: um agente de IA para cálculo estrutural só é confiável se orquestra um solver verificado e nunca produz um número por conta própria.',
  },
  de: {
    venue: 'Vorgestellt auf den 29. Argentinischen Tagen des Konstruktiven Ingenieurbaus (JAIE 2026).',
    download: 'PDF herunterladen',
    original: 'Spanisches Original (PDF)',
    language: 'Dies ist die englische Übersetzung; das spanische Original steht zum Download bereit.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (Fachartikel, auf Englisch) — Stabileo',
    metaDescription: 'Der vollständige Fachartikel auf Englisch: Ein KI-Agent für statische Berechnungen ist nur verlässlich, wenn er einen verifizierten Solver orchestriert und selbst keine Zahl erzeugt.',
  },
  fr: {
    venue: 'Article présenté aux 29es Journées argentines de génie des structures (JAIE 2026).',
    download: 'Télécharger le PDF',
    original: 'Original en espagnol (PDF)',
    language: 'Voici la traduction anglaise ; l’original en espagnol est téléchargeable.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (article, en anglais) — Stabileo',
    metaDescription: 'L’article complet, en anglais : un agent d’IA pour le calcul de structures n’est fiable que s’il orchestre un solveur vérifié sans produire lui-même de chiffres.',
  },
  tr: {
    venue: '29. Arjantin Yapı Mühendisliği Günleri’nde (JAIE 2026) sunulan bildiri.',
    download: 'PDF’yi indir',
    original: 'İspanyolca aslı (PDF)',
    language: 'Bu, makalenin İngilizce çevirisidir; İspanyolca aslı indirilebilir.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (makale, İngilizce) — Stabileo',
    metaDescription: 'Makalenin İngilizce tamamı: yapısal hesap için bir yapay zekâ ajanı, ancak doğrulanmış bir çözücüyü yönetir ve kendisi hiçbir sayı üretmezse güvenilirdir.',
  },
  hu: {
    venue: 'Elhangzott a 29. Argentin Szerkezetépítő Mérnöki Konferencián (JAIE 2026).',
    download: 'PDF letöltése',
    original: 'Spanyol nyelvű eredeti (PDF)',
    language: 'Ez az angol fordítás; a spanyol nyelvű eredeti letölthető.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (cikk, angol nyelven) — Stabileo',
    metaDescription: 'A teljes cikk angolul: egy szerkezetszámításra szolgáló MI-ügynök csak akkor megbízható, ha egy verifikált megoldót vezérel, és maga soha nem állít elő számot.',
  },
  it: {
    venue: 'Presentato al 29º Congresso argentino di ingegneria strutturale (JAIE 2026).',
    download: 'Scarica il PDF',
    original: 'Originale in spagnolo (PDF)',
    language: 'Articolo in inglese. Il PDF originale è in spagnolo.',
    metaTitle: 'Sviluppare un agente di calcolo strutturale sopra un solutore verificato (articolo in inglese) — Stabileo',
    metaDescription: 'L’articolo completo in inglese: un agente AI per il calcolo strutturale è affidabile solo se orchestra un solutore verificato e non produce mai un numero da solo.',
  },
  ru: {
    venue: 'Представлено на 29-й Аргентинской конференции по строительной инженерии (JAIE 2026).',
    download: 'Скачать PDF',
    original: 'Оригинал на испанском (PDF)',
    language: '',
    metaTitle: 'Разработка агента для расчёта конструкций на основе проверенного решателя (статья) — Stabileo',
    metaDescription: 'Полный текст статьи: ИИ-агент для расчёта конструкций надёжен, только если он управляет проверенным решателем и никогда не выдаёт число сам.',
  },
  id: {
    venue: 'Dipresentasikan pada Konferensi Teknik Struktur Argentina ke-29 (JAIE 2026).',
    download: 'Unduh PDF',
    original: 'Asli berbahasa Spanyol (PDF)',
    language: '',
    metaTitle: 'Mengembangkan agen perhitungan struktur di atas solver terverifikasi (makalah) — Stabileo',
    metaDescription: 'Makalah lengkap: agen AI untuk perhitungan struktur hanya dapat diandalkan jika ia mengorkestrasi solver terverifikasi dan tidak pernah menghasilkan angka sendiri.',
  },
  ja: {
    venue: '第29回アルゼンチン構造工学会議（JAIE 2026）で発表しました。',
    download: 'PDF をダウンロード',
    original: 'スペイン語原文（PDF）',
    language: '',
    metaTitle: '検証済みソルバーの上に構造計算エージェントを構築する（論文） — Stabileo',
    metaDescription: '論文全文：構造計算の AI エージェントが信頼できるのは、検証済みのソルバーを統括し、自分で数値を生成しない場合に限られます。',
  },
  vi: {
    venue: 'Trình bày tại Hội nghị Kỹ thuật Kết cấu Argentina lần thứ 29 (JAIE 2026).',
    download: 'Tải PDF',
    original: 'Bản gốc tiếng Tây Ban Nha (PDF)',
    language: '',
    metaTitle: 'Phát triển tác tử tính toán kết cấu trên nền một bộ giải đã được kiểm chứng (bài báo) — Stabileo',
    metaDescription: 'Toàn văn bài báo: một tác tử AI cho tính toán kết cấu chỉ đáng tin cậy khi nó điều phối một bộ giải đã được kiểm chứng và không bao giờ tự đưa ra một con số.',
  },
  ko: {
    venue: '제29회 아르헨티나 구조공학 학술대회(JAIE 2026)에서 발표되었습니다.',
    download: 'PDF 다운로드',
    original: '스페인어 원문(PDF)',
    language: '',
    metaTitle: '검증된 해석기 위에 구조 계산 에이전트 개발하기(논문) — Stabileo',
    metaDescription: '논문 전문: 구조 계산용 AI 에이전트는 검증된 해석기를 조율하기만 하고 스스로 수치를 만들어 내지 않을 때에만 신뢰할 수 있습니다.',
  },
  pl: {
    venue: 'Zaprezentowano na 29. Argentyńskich Dniach Inżynierii Konstrukcyjnej (JAIE 2026).',
    download: 'Pobierz PDF',
    original: 'Oryginał w języku hiszpańskim (PDF)',
    language: '',
    metaTitle: 'Tworzenie agenta do obliczeń konstrukcyjnych na bazie zweryfikowanego solwera (artykuł) — Stabileo',
    metaDescription: 'Pełny artykuł: agent AI do obliczeń konstrukcyjnych jest niezawodny tylko wtedy, gdy steruje zweryfikowanym solwerem i nigdy sam nie podaje liczb.',
  },
  zh: {
    venue: '发表于第 29 届阿根廷结构工程会议（JAIE 2026）。',
    download: '下载 PDF',
    original: '西班牙语原文（PDF）',
    language: '这是英文译本；西班牙语原文可供下载。',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver（论文，英文）— Stabileo',
    metaDescription: '论文全文（英文）：用于结构计算的 AI 智能体，只有在调度经过验证的求解器、自己从不生成任何数值时，才是可靠的。',
  },
  nl: {
    venue: 'Gepresenteerd op de 29e Argentijnse conferentie over constructief ontwerp (JAIE 2026).',
    download: 'PDF downloaden',
    original: 'Spaans origineel (PDF)',
    language: 'Dit is de Engelse vertaling; het Spaanse origineel kun je downloaden.',
    metaTitle: 'Developing a structural calculation agent on top of a verified solver (paper, in het Engels) — Stabileo',
    metaDescription: 'Het volledige paper: een AI-agent voor constructieve berekeningen is alleen betrouwbaar als hij een geverifieerde solver aanstuurt en zelf nooit een getal produceert.',
  },
};

export function ps(): PaperStrings {
  return S[publicI18n.locale] ?? S.en;
}
