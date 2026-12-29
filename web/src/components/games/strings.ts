import { publicI18n } from '../../lib/i18n/store.svelte';
import type { Locale } from '../../lib/i18n/offered';

const en = {
  title: 'Games',
  metaTitle: 'Structural analysis games for students',
  description: 'Free browser games for structural analysis students: practice reading internal force diagrams against the clock, from simple beams to frames and trusses.',
  lead: 'Short games that train the eye for how structures behave. They run in your browser, free, on the same engine as Stabileo.',
  play: 'Play',
};

type Key = keyof typeof en;

export const hubStrings: Record<Locale, Record<Key, string>> = {
  en,
  es: {
    title: 'Juegos',
    metaTitle: 'Juegos de análisis estructural para estudiantes',
    description: 'Juegos gratuitos en el navegador para estudiantes de estructuras: practicá la lectura de diagramas de esfuerzos contra reloj, desde vigas simples hasta pórticos y reticulados.',
    lead: 'Juegos cortos para entrenar el ojo en el comportamiento de las estructuras. Corren en tu navegador, gratis, con el mismo motor de cálculo de Stabileo.',
    play: 'Jugar',
  },
  pt: {
    title: 'Jogos',
    metaTitle: 'Jogos de análise estrutural para estudantes',
    description: 'Jogos gratuitos no navegador para estudantes de estruturas: pratique a leitura de diagramas de esforços contra o relógio, de vigas simples a pórticos e treliças.',
    lead: 'Jogos curtos para treinar o olhar sobre o comportamento das estruturas. Rodam no seu navegador, de graça, com o mesmo motor de cálculo do Stabileo.',
    play: 'Jogar',
  },
  de: {
    title: 'Spiele',
    metaTitle: 'Baustatik-Spiele für Studierende',
    description: 'Kostenlose Browserspiele für Studierende der Baustatik: Üben Sie das Lesen von Schnittgrößenverläufen gegen die Uhr, von einfachen Balken bis zu Rahmen und Fachwerken.',
    lead: 'Kurze Spiele, die den Blick für das Tragverhalten schärfen. Sie laufen kostenlos in Ihrem Browser, mit demselben Rechenkern wie Stabileo.',
    play: 'Spielen',
  },
  fr: {
    title: 'Jeux',
    metaTitle: 'Jeux de calcul des structures pour étudiants',
    description: 'Jeux gratuits dans le navigateur pour les étudiants en structures : entraînez-vous à lire les diagrammes d’efforts contre la montre, des poutres simples aux portiques et aux treillis.',
    lead: 'Des jeux courts pour exercer l’œil au comportement des structures. Ils tournent gratuitement dans votre navigateur, avec le même moteur de calcul que Stabileo.',
    play: 'Jouer',
  },
  tr: {
    title: 'Oyunlar',
    metaTitle: 'Öğrenciler için yapı statiği oyunları',
    description: 'Yapı statiği öğrencileri için ücretsiz tarayıcı oyunları: iç kuvvet diyagramlarını okumayı zamana karşı çalışın; basit kirişlerden çerçevelere ve kafes sistemlere kadar.',
    lead: 'Yapıların davranışına göz alıştırmak için kısa oyunlar. Tarayıcınızda ücretsiz çalışır ve Stabileo ile aynı hesap motorunu kullanır.',
    play: 'Oynayın',
  },
  hu: {
    title: 'Játékok',
    metaTitle: 'Szerkezettani játékok hallgatóknak',
    description: 'Ingyenes böngészős játékok szerkezettan-hallgatóknak: gyakorolja az igénybevételi ábrák olvasását az idő ellen, egyszerű gerendáktól keretekig és rácsos tartókig.',
    lead: 'Rövid játékok, amelyek a szerkezetek viselkedésére élesítik a szemet. Ingyen futnak a böngészőjében, a Stabileo számítómotorjával.',
    play: 'Játsszon',
  },
  it: {
    title: 'Giochi',
    metaTitle: 'Giochi di analisi strutturale per studenti',
    description: 'Giochi gratuiti di analisi strutturale nel browser. Allenati a riconoscere diagrammi delle sollecitazioni e deformate di travi, telai e reticolari prima che scada il tempo.',
    lead: 'Scopri come si comportano le strutture con brevi giochi gratuiti. Si gioca nel browser con lo stesso motore di calcolo di Stabileo.',
    play: 'Gioca',
  },
  nl: {
    title: 'Spellen', metaTitle: 'Spellen over constructiemechanica voor studenten',
    description: 'Oefen gratis in je browser met het lezen van snedekrachtendiagrammen en vervormingslijnen, van eenvoudige liggers tot raamwerken en vakwerken.',
    lead: 'Train je inzicht in het gedrag van constructies met korte spellen die de rekenkern van Stabileo gebruiken.', play: 'Spelen',
  },
  ru: {
  title: 'Игры',
  metaTitle: 'Игры по строительной механике для студентов',
  description: 'Бесплатные браузерные игры для студентов, изучающих строительную механику: тренируйтесь читать эпюры внутренних усилий на время, от простых балок до рам и ферм.',
  lead: 'Короткие игры, которые тренируют глаз и помогают понять, как ведут себя конструкции. Они работают в браузере, бесплатно, на том же ядре расчёта, что и Stabileo.',
  play: 'Играть',
},
  id: {
  title: 'Permainan',
  metaTitle: 'Permainan analisis struktur untuk mahasiswa',
  description: 'Permainan peramban gratis untuk mahasiswa analisis struktur: latih membaca diagram gaya dalam melawan waktu, dari balok sederhana hingga portal dan rangka batang.',
  lead: 'Permainan singkat yang melatih mata untuk memahami perilaku struktur. Berjalan di peramban Anda, gratis, dengan mesin yang sama seperti Stabileo.',
  play: 'Main',
},
  ja: {
  title: 'ゲーム',
  metaTitle: '構造解析を学ぶ学生向けのゲーム',
  description: '構造解析を学ぶ学生向けの無料ブラウザゲームです。単純な梁から骨組やトラスまで、断面力図の読み取りを時間内に練習できます。',
  lead: '構造物の挙動を見る目を鍛える短いゲームです。ブラウザ上で無料で動き、Stabileo と同じエンジンを使っています。',
  play: 'プレイ',
},
  vi: {
  title: 'Trò chơi',
  metaTitle: 'Trò chơi phân tích kết cấu dành cho sinh viên',
  description: 'Trò chơi miễn phí trên trình duyệt dành cho sinh viên phân tích kết cấu: luyện đọc biểu đồ nội lực trong thời gian giới hạn, từ dầm đơn giản đến khung và giàn.',
  lead: 'Những trò chơi ngắn giúp rèn mắt nhìn về cách kết cấu làm việc. Chúng chạy ngay trong trình duyệt của bạn, miễn phí, trên cùng bộ giải với Stabileo.',
  play: 'Chơi',
},
  ko: {
  title: '게임',
  metaTitle: '구조 해석을 배우는 학생을 위한 게임',
  description: '구조 해석을 배우는 학생을 위한 무료 브라우저 게임입니다. 단순보부터 골조와 트러스까지, 시간 제한 속에서 부재력 선도를 읽는 연습을 합니다.',
  lead: '구조물이 어떻게 거동하는지 보는 눈을 길러 주는 짧은 게임입니다. 브라우저에서 무료로 실행되며 Stabileo와 같은 엔진을 사용합니다.',
  play: '시작',
},
  pl: {
  title: 'Gry',
  metaTitle: 'Gry z analizy konstrukcji dla studentów',
  description: 'Darmowe gry w przeglądarce dla studentów analizy konstrukcji: ćwicz odczytywanie wykresów sił wewnętrznych na czas, od prostych belek po ramy i kratownice.',
  lead: 'Krótkie gry, które uczą wyczucia, jak zachowują się konstrukcje. Działają w przeglądarce, za darmo, na tym samym silniku co Stabileo.',
  play: 'Graj',
},
  zh: {
    title: '游戏',
    metaTitle: '面向学生的结构分析游戏',
    description: '面向结构专业学生的免费浏览器游戏：在限时内练习识读内力图，从简单的梁开始，逐步过渡到框架和桁架，使用与 Stabileo 相同的计算引擎。',
    lead: '训练结构受力直觉的小游戏。它们在你的浏览器中免费运行，使用与 Stabileo 相同的计算引擎。',
    play: '开始游戏',
  },
};

export function th(key: Key): string {
  return (hubStrings[publicI18n.locale as Locale] ?? en)[key];
}
