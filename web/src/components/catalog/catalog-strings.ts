import { publicI18n } from '../../lib/i18n/store.svelte';

type Copy = {
  eyebrow: string; title: string; title2: string; lead: string; metaTitle: string; metaDesc: string;
  tabPro: string; hintPro: string; hintBasic3d: string; hintBasic2d: string;
  featured: string; all: string; search: string; open: string; empty: string; loading: string;
  count: string; interactiveH: string; interactiveP: string; collections: string; materials: string;
};

const COPY: Record<string, Copy> = {
  en: {
    eyebrow: 'Examples', title: 'Every example in Stabileo,', title2: 'ready to open.',
    lead: 'Buildings, sheds, bridges, stadiums, cable roofs, foundations and tanks, each modeled with its loads and combinations, and the 2D and 3D classics of Basic. Pick one and it opens in the editor, ready to solve.',
    metaTitle: 'Examples: every Stabileo model, ready to open', metaDesc: 'The PRO library and the Basic 2D and 3D examples of Stabileo, in the order the editor lists them. Each one opens in the editor with its loads and combinations, ready to solve.',
    tabPro: 'PRO',
    hintPro: 'Complete projects with loads, combinations and design data', hintBasic3d: 'Space frames and trusses to learn and check', hintBasic2d: 'Beams, frames and trusses in the plane',
    featured: 'Featured', all: 'All', search: 'Search the examples', open: 'Open', empty: 'No example matches your search.', loading: 'Loading the examples…',
    count: '{n} examples', interactiveH: 'Interactive calculators', interactiveP: 'Change a few numbers and see the result on the page, without opening the editor.', collections: 'Collections', materials: 'Materials',
  },
  es: {
    eyebrow: 'Ejemplos', title: 'Todos los ejemplos de Stabileo,', title2: 'listos para abrir.',
    lead: 'Edificios, naves, puentes, estadios, cubiertas de cables, fundaciones y tanques, cada uno modelado con sus cargas y combinaciones, y los clásicos 2D y 3D del modo Básico. Elegí uno y se abre en el editor, listo para calcular.',
    metaTitle: 'Ejemplos: todos los modelos de Stabileo, listos para abrir', metaDesc: 'La biblioteca PRO y los ejemplos 2D y 3D del modo Básico de Stabileo, en el orden en que los lista el editor. Cada uno se abre con sus cargas y combinaciones, listo para calcular.',
    tabPro: 'PRO',
    hintPro: 'Proyectos completos con cargas, combinaciones y datos de diseño', hintBasic3d: 'Pórticos y reticulados espaciales para aprender y verificar', hintBasic2d: 'Vigas, pórticos y reticulados en el plano',
    featured: 'Destacados', all: 'Todos', search: 'Buscar en los ejemplos', open: 'Abrir', empty: 'Ningún ejemplo coincide con la búsqueda.', loading: 'Cargando los ejemplos…',
    count: '{n} ejemplos', interactiveH: 'Calculadoras interactivas', interactiveP: 'Cambiá algunos números y mirá el resultado en la página, sin abrir el editor.', collections: 'Colecciones', materials: 'Materiales',
  },
  pt: {
    eyebrow: 'Exemplos', title: 'Todos os exemplos do Stabileo,', title2: 'prontos para abrir.',
    lead: 'Edifícios, galpões, pontes, estádios, coberturas de cabos, fundações e tanques, cada um modelado com suas cargas e combinações, e os clássicos 2D e 3D do Básico. Escolha um e ele abre no editor, pronto para calcular.',
    metaTitle: 'Exemplos: todos os modelos do Stabileo, prontos para abrir', metaDesc: 'A biblioteca PRO e os exemplos 2D e 3D do Básico do Stabileo, na ordem em que o editor os lista. Cada um abre com suas cargas e combinações, pronto para calcular.',
    tabPro: 'PRO',
    hintPro: 'Projetos completos com cargas, combinações e dados de dimensionamento', hintBasic3d: 'Pórticos e treliças espaciais para aprender e verificar', hintBasic2d: 'Vigas, pórticos e treliças no plano',
    featured: 'Destaques', all: 'Todos', search: 'Buscar nos exemplos', open: 'Abrir', empty: 'Nenhum exemplo corresponde à busca.', loading: 'Carregando os exemplos…',
    count: '{n} exemplos', interactiveH: 'Calculadoras interativas', interactiveP: 'Mude alguns números e veja o resultado na página, sem abrir o editor.', collections: 'Coleções', materials: 'Materiais',
  },
  de: {
    eyebrow: 'Beispiele', title: 'Alle Beispiele von Stabileo,', title2: 'bereit zum Öffnen.',
    lead: 'Gebäude, Hallen, Brücken, Stadien, Seiltragwerke, Gründungen und Behälter, jedes mit seinen Lasten und Kombinationen modelliert, dazu die 2D- und 3D-Klassiker von Basis. Wählen Sie eines, und es öffnet sich berechnungsbereit im Editor.',
    metaTitle: 'Beispiele: alle Stabileo-Modelle, bereit zum Öffnen', metaDesc: 'Die PRO-Bibliothek und die 2D- und 3D-Beispiele von Basis in Stabileo, in der Reihenfolge des Editors. Jedes öffnet sich mit Lasten und Kombinationen, bereit zur Berechnung.',
    tabPro: 'PRO',
    hintPro: 'Vollständige Projekte mit Lasten, Kombinationen und Bemessungsdaten', hintBasic3d: 'Räumliche Rahmen und Fachwerke zum Lernen und Prüfen', hintBasic2d: 'Träger, Rahmen und Fachwerke in der Ebene',
    featured: 'Empfohlen', all: 'Alle', search: 'Beispiele durchsuchen', open: 'Öffnen', empty: 'Kein Beispiel passt zur Suche.', loading: 'Beispiele werden geladen…',
    count: '{n} Beispiele', interactiveH: 'Interaktive Rechner', interactiveP: 'Ändern Sie ein paar Zahlen und sehen Sie das Ergebnis auf der Seite, ohne den Editor zu öffnen.', collections: 'Sammlungen', materials: 'Werkstoffe',
  },
  fr: {
    eyebrow: 'Exemples', title: 'Tous les exemples de Stabileo,', title2: 'prêts à ouvrir.',
    lead: 'Bâtiments, hangars, ponts, stades, toitures à câbles, fondations et réservoirs, chacun modélisé avec ses charges et ses combinaisons, et les classiques 2D et 3D du mode Basique. Choisissez-en un : il s’ouvre dans l’éditeur, prêt à calculer.',
    metaTitle: 'Exemples : tous les modèles de Stabileo, prêts à ouvrir', metaDesc: 'La bibliothèque PRO et les exemples 2D et 3D du mode Basique de Stabileo, dans l’ordre de l’éditeur. Chacun s’ouvre avec ses charges et ses combinaisons, prêt à calculer.',
    tabPro: 'PRO',
    hintPro: 'Projets complets avec charges, combinaisons et données de dimensionnement', hintBasic3d: 'Portiques et treillis spatiaux pour apprendre et vérifier', hintBasic2d: 'Poutres, portiques et treillis dans le plan',
    featured: 'À la une', all: 'Tous', search: 'Rechercher dans les exemples', open: 'Ouvrir', empty: 'Aucun exemple ne correspond à la recherche.', loading: 'Chargement des exemples…',
    count: '{n} exemples', interactiveH: 'Calculateurs interactifs', interactiveP: 'Changez quelques valeurs et voyez le résultat sur la page, sans ouvrir l’éditeur.', collections: 'Collections', materials: 'Matériaux',
  },
  tr: {
    eyebrow: 'Örnekler', title: 'Stabileo’daki tüm örnekler,', title2: 'açılmaya hazır.',
    lead: 'Binalar, hangarlar, köprüler, stadyumlar, kablolu çatılar, temeller ve tanklar; her biri yükleri ve kombinasyonlarıyla modellenmiş, yanında Temel modun 2B ve 3B klasikleri. Birini seçin, editörde hesaba hazır açılsın.',
    metaTitle: 'Örnekler: Stabileo’nun tüm modelleri, açılmaya hazır', metaDesc: 'Stabileo’nun PRO kütüphanesi ile Temel modun 2B ve 3B örnekleri, editördeki sırayla. Her biri yükleri ve kombinasyonlarıyla, hesaba hazır açılır.',
    tabPro: 'PRO',
    hintPro: 'Yükleri, kombinasyonları ve tasarım verileriyle eksiksiz projeler', hintBasic3d: 'Öğrenmek ve doğrulamak için uzay çerçeveler ve kafes sistemler', hintBasic2d: 'Düzlemde kirişler, çerçeveler ve kafes sistemler',
    featured: 'Öne çıkanlar', all: 'Tümü', search: 'Örneklerde ara', open: 'Aç', empty: 'Aramayla eşleşen örnek yok.', loading: 'Örnekler yükleniyor…',
    count: '{n} örnek', interactiveH: 'Etkileşimli hesaplayıcılar', interactiveP: 'Birkaç sayıyı değiştirin ve sonucu editörü açmadan sayfada görün.', collections: 'Koleksiyonlar', materials: 'Malzemeler',
  },
  hu: {
    eyebrow: 'Példák', title: 'A Stabileo összes példája,', title2: 'megnyitásra készen.',
    lead: 'Épületek, csarnokok, hidak, stadionok, kötélszerkezetű tetők, alapozások és tartályok, mindegyik a terheivel és kombinációival modellezve, mellettük az Alap mód 2D és 3D klasszikusai. Válasszon egyet, és számításra készen nyílik meg a szerkesztőben.',
    metaTitle: 'Példák: a Stabileo összes modellje, megnyitásra készen', metaDesc: 'A Stabileo PRO könyvtára és az Alap mód 2D és 3D példái, a szerkesztő sorrendjében. Mindegyik a terheivel és kombinációival nyílik meg, számításra készen.',
    tabPro: 'PRO',
    hintPro: 'Teljes projektek terhekkel, kombinációkkal és méretezési adatokkal', hintBasic3d: 'Térbeli keretek és rácsos tartók tanuláshoz és ellenőrzéshez', hintBasic2d: 'Gerendák, keretek és rácsos tartók síkban',
    featured: 'Kiemelt', all: 'Mind', search: 'Keresés a példák között', open: 'Megnyitás', empty: 'Egyik példa sem felel meg a keresésnek.', loading: 'A példák betöltése…',
    count: '{n} példa', interactiveH: 'Interaktív kalkulátorok', interactiveP: 'Módosítson néhány számot, és nézze meg az eredményt az oldalon, a szerkesztő megnyitása nélkül.', collections: 'Gyűjtemények', materials: 'Anyagok',
  },
  it: {
    eyebrow: 'Esempi', title: 'Tutti gli esempi di Stabileo,', title2: 'pronti da aprire.',
    lead: 'Edifici, capannoni, ponti, stadi, coperture a funi, fondazioni e serbatoi, ognuno modellato con i suoi carichi e le sue combinazioni, più i classici 2D e 3D della modalità Base. Scegline uno e si apre nell’editor, pronto per il calcolo.',
    metaTitle: 'Esempi: tutti i modelli di Stabileo, pronti da aprire', metaDesc: 'La libreria PRO e gli esempi 2D e 3D della modalità Base di Stabileo, nell’ordine dell’editor. Ognuno si apre con carichi e combinazioni, pronto per il calcolo.',
    tabPro: 'PRO',
    hintPro: 'Progetti completi con carichi, combinazioni e dati di progetto', hintBasic3d: 'Telai e travature spaziali per imparare e verificare', hintBasic2d: 'Travi, telai e travature nel piano',
    featured: 'In evidenza', all: 'Tutti', search: 'Cerca negli esempi', open: 'Apri', empty: 'Nessun esempio corrisponde alla ricerca.', loading: 'Caricamento degli esempi…',
    count: '{n} esempi', interactiveH: 'Calcolatori interattivi', interactiveP: 'Cambia qualche numero e guarda il risultato nella pagina, senza aprire l’editor.', collections: 'Collezioni', materials: 'Materiali',
  },
  zh: {
    eyebrow: '示例', title: 'Stabileo 的全部示例，', title2: '一键打开。',
    lead: '建筑、厂房、桥梁、体育场、索屋盖、基础与储罐，每个都已建好荷载与组合，另有基础模式的二维与三维经典算例。选一个，即在编辑器中打开，随时可以计算。',
    metaTitle: '示例：Stabileo 的全部模型，一键打开', metaDesc: 'Stabileo 的 PRO 示例库与基础模式的二维、三维示例，顺序与编辑器一致。每个都带荷载与组合打开，随时可以计算。',
    tabPro: 'PRO',
    hintPro: '含荷载、组合与设计数据的完整项目', hintBasic3d: '用于学习与校核的空间框架与桁架', hintBasic2d: '平面内的梁、框架与桁架',
    featured: '精选', all: '全部', search: '搜索示例', open: '打开', empty: '没有符合搜索的示例。', loading: '正在加载示例…',
    count: '{n} 个示例', interactiveH: '交互式计算器', interactiveP: '改几个数字，无需打开编辑器即可在页面上看到结果。', collections: '分类', materials: '材料',
  },
  nl: {
    eyebrow: 'Voorbeelden', title: 'Alle voorbeelden van Stabileo,', title2: 'klaar om te openen.',
    lead: 'Gebouwen, hallen, bruggen, stadions, kabeldaken, funderingen en tanks, elk gemodelleerd met zijn belastingen en combinaties, plus de 2D- en 3D-klassiekers van Basis. Kies er een en het opent in de editor, klaar om te rekenen.',
    metaTitle: 'Voorbeelden: alle modellen van Stabileo, klaar om te openen', metaDesc: 'De PRO-bibliotheek en de 2D- en 3D-voorbeelden van Basis in Stabileo, in de volgorde van de editor. Elk opent met belastingen en combinaties, klaar om te rekenen.',
    tabPro: 'PRO',
    hintPro: 'Complete projecten met belastingen, combinaties en ontwerpgegevens', hintBasic3d: 'Ruimtelijke portalen en vakwerken om te leren en te controleren', hintBasic2d: 'Liggers, portalen en vakwerken in het vlak',
    featured: 'Uitgelicht', all: 'Alle', search: 'Zoek in de voorbeelden', open: 'Openen', empty: 'Geen voorbeeld past bij de zoekopdracht.', loading: 'Voorbeelden laden…',
    count: '{n} voorbeelden', interactiveH: 'Interactieve rekenmodules', interactiveP: 'Verander een paar getallen en zie het resultaat op de pagina, zonder de editor te openen.', collections: 'Collecties', materials: 'Materialen',
  },
  id: {
    eyebrow: 'Contoh', title: 'Semua contoh di Stabileo,', title2: 'siap dibuka.',
    lead: 'Gedung, gudang, jembatan, stadion, atap kabel, fondasi, dan tangki, masing-masing dimodelkan dengan beban dan kombinasinya, ditambah contoh klasik 2D dan 3D dari mode Dasar. Pilih satu dan contoh itu terbuka di editor, siap dihitung.',
    metaTitle: 'Contoh: semua model Stabileo, siap dibuka', metaDesc: 'Pustaka PRO serta contoh 2D dan 3D mode Dasar Stabileo, sesuai urutan di editor. Masing-masing terbuka dengan beban dan kombinasinya, siap dihitung.',
    tabPro: 'PRO',
    hintPro: 'Proyek lengkap dengan beban, kombinasi, dan data desain', hintBasic3d: 'Portal dan rangka ruang untuk belajar dan memeriksa', hintBasic2d: 'Balok, portal, dan rangka di bidang datar',
    featured: 'Unggulan', all: 'Semua', search: 'Cari contoh', open: 'Buka', empty: 'Tidak ada contoh yang cocok dengan pencarian.', loading: 'Memuat contoh…',
    count: '{n} contoh', interactiveH: 'Kalkulator interaktif', interactiveP: 'Ubah beberapa angka dan lihat hasilnya di halaman, tanpa membuka editor.', collections: 'Koleksi', materials: 'Material',
  },
  ja: {
    eyebrow: '例題', title: 'Stabileo のすべての例題を、', title2: 'すぐに開けます。',
    lead: '建物、倉庫、橋、スタジアム、ケーブル屋根、基礎、タンク。どれも荷重と組み合わせまでモデル化済みで、ベーシックの2D・3Dの定番例題もそろっています。選ぶとエディターで開き、そのまま計算できます。',
    metaTitle: '例題：Stabileo のすべてのモデルをすぐに開く', metaDesc: 'Stabileo の PRO ライブラリとベーシックの2D・3D例題を、エディターと同じ順に並べています。どれも荷重と組み合わせ付きで開き、そのまま計算できます。',
    tabPro: 'PRO',
    hintPro: '荷重、組み合わせ、設計データまでそろった完全なプロジェクト', hintBasic3d: '学習と検証のための立体ラーメンとトラス', hintBasic2d: '平面の梁、ラーメン、トラス',
    featured: 'おすすめ', all: 'すべて', search: '例題を検索', open: '開く', empty: '検索に一致する例題はありません。', loading: '例題を読み込んでいます…',
    count: '{n} 件の例題', interactiveH: 'インタラクティブ計算ツール', interactiveP: 'いくつかの数値を変えるだけで、エディターを開かずにページ上で結果を確認できます。', collections: 'コレクション', materials: '材料',
  },
  vi: {
    eyebrow: 'Ví dụ', title: 'Mọi ví dụ trong Stabileo,', title2: 'sẵn sàng để mở.',
    lead: 'Nhà, nhà xưởng, cầu, sân vận động, mái dây, móng và bể chứa, mỗi mô hình đều có tải trọng và tổ hợp, cùng các ví dụ kinh điển 2D và 3D của chế độ Cơ bản. Chọn một ví dụ và nó mở trong trình soạn thảo, sẵn sàng để tính.',
    metaTitle: 'Ví dụ: mọi mô hình của Stabileo, sẵn sàng để mở', metaDesc: 'Thư viện PRO và các ví dụ 2D, 3D của chế độ Cơ bản trong Stabileo, theo thứ tự của trình soạn thảo. Mỗi ví dụ mở cùng tải trọng và tổ hợp, sẵn sàng để tính.',
    tabPro: 'PRO',
    hintPro: 'Dự án hoàn chỉnh với tải trọng, tổ hợp và dữ liệu thiết kế', hintBasic3d: 'Khung và giàn không gian để học và kiểm tra', hintBasic2d: 'Dầm, khung và giàn trong mặt phẳng',
    featured: 'Nổi bật', all: 'Tất cả', search: 'Tìm trong các ví dụ', open: 'Mở', empty: 'Không có ví dụ nào khớp với tìm kiếm.', loading: 'Đang tải các ví dụ…',
    count: '{n} ví dụ', interactiveH: 'Công cụ tính tương tác', interactiveP: 'Đổi vài con số và xem kết quả ngay trên trang, không cần mở trình soạn thảo.', collections: 'Bộ sưu tập', materials: 'Vật liệu',
  },
  ko: {
    eyebrow: '예제', title: 'Stabileo의 모든 예제를', title2: '바로 열 수 있습니다.',
    lead: '건물, 창고, 교량, 경기장, 케이블 지붕, 기초, 탱크까지 모두 하중과 조합을 갖춰 모델링했고, 기본 모드의 2D·3D 대표 예제도 있습니다. 하나를 고르면 편집기에서 바로 계산할 수 있게 열립니다.',
    metaTitle: '예제: Stabileo의 모든 모델을 바로 열기', metaDesc: 'Stabileo의 PRO 라이브러리와 기본 모드의 2D·3D 예제를 편집기와 같은 순서로 보여 줍니다. 모두 하중과 조합을 갖춘 채 열려 바로 계산할 수 있습니다.',
    tabPro: 'PRO',
    hintPro: '하중, 조합, 설계 데이터를 갖춘 완전한 프로젝트', hintBasic3d: '학습과 검증을 위한 입체 골조와 트러스', hintBasic2d: '평면 보, 골조, 트러스',
    featured: '추천', all: '전체', search: '예제 검색', open: '열기', empty: '검색과 일치하는 예제가 없습니다.', loading: '예제를 불러오는 중…',
    count: '예제 {n}개', interactiveH: '대화형 계산기', interactiveP: '숫자 몇 개만 바꾸면 편집기를 열지 않고 페이지에서 결과를 볼 수 있습니다.', collections: '컬렉션', materials: '재료',
  },
  pl: {
    eyebrow: 'Przykłady', title: 'Wszystkie przykłady Stabileo,', title2: 'gotowe do otwarcia.',
    lead: 'Budynki, hale, mosty, stadiony, dachy cięgnowe, fundamenty i zbiorniki, każdy zamodelowany z obciążeniami i kombinacjami, a obok klasyczne przykłady 2D i 3D trybu Podstawowego. Wybierz jeden, a otworzy się w edytorze, gotowy do obliczeń.',
    metaTitle: 'Przykłady: wszystkie modele Stabileo, gotowe do otwarcia', metaDesc: 'Biblioteka PRO oraz przykłady 2D i 3D trybu Podstawowego w Stabileo, w kolejności z edytora. Każdy otwiera się z obciążeniami i kombinacjami, gotowy do obliczeń.',
    tabPro: 'PRO',
    hintPro: 'Kompletne projekty z obciążeniami, kombinacjami i danymi do wymiarowania', hintBasic3d: 'Ramy i kratownice przestrzenne do nauki i sprawdzania', hintBasic2d: 'Belki, ramy i kratownice w płaszczyźnie',
    featured: 'Wyróżnione', all: 'Wszystkie', search: 'Szukaj w przykładach', open: 'Otwórz', empty: 'Żaden przykład nie pasuje do wyszukiwania.', loading: 'Wczytywanie przykładów…',
    count: 'Przykłady: {n}', interactiveH: 'Interaktywne kalkulatory', interactiveP: 'Zmień kilka liczb i zobacz wynik na stronie, bez otwierania edytora.', collections: 'Kolekcje', materials: 'Materiały',
  },
  ru: {
    eyebrow: 'Примеры', title: 'Все примеры Stabileo,', title2: 'готовые к открытию.',
    lead: 'Здания, ангары, мосты, стадионы, вантовые покрытия, фундаменты и резервуары, каждый смоделирован с нагрузками и сочетаниями, а рядом классические примеры 2D и 3D из режима «Базовый». Выберите пример, и он откроется в редакторе, готовый к расчёту.',
    metaTitle: 'Примеры: все модели Stabileo, готовые к открытию', metaDesc: 'Библиотека PRO и примеры 2D и 3D режима «Базовый» в Stabileo, в том порядке, в каком их показывает редактор. Каждый открывается с нагрузками и сочетаниями, готовый к расчёту.',
    tabPro: 'PRO',
    hintPro: 'Полные проекты с нагрузками, сочетаниями и данными для проектирования', hintBasic3d: 'Пространственные рамы и фермы для обучения и проверки', hintBasic2d: 'Балки, рамы и фермы в плоскости',
    featured: 'Избранное', all: 'Все', search: 'Поиск по примерам', open: 'Открыть', empty: 'Ни один пример не подходит под запрос.', loading: 'Загрузка примеров…',
    count: 'Примеров: {n}', interactiveH: 'Интерактивные калькуляторы', interactiveP: 'Измените несколько чисел и посмотрите результат прямо на странице, не открывая редактор.', collections: 'Коллекции', materials: 'Материалы',
  },
};

export function tc(key: keyof Copy): string {
  return (COPY[publicI18n.locale] ?? COPY.en)[key];
}
