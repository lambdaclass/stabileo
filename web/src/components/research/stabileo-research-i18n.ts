import type { Track } from './stabileo-research';

export type StabileoResearchStrings = {
  title: string;
  lead: string;
  portfolio: string;
  source: string;
  track: string;
  tracks: Record<Track, string>;
  files: string;
};

export const stabileoResearchStrings: Record<'en' | 'es' | 'pt' | 'de' | 'fr' | 'tr' | 'hu' | 'it' | 'zh' | 'nl' | 'ru' | 'id' | 'ja' | 'vi' | 'ko' | 'pl', StabileoResearchStrings> = {
  en: {
    title: 'Original research by Stabileo',
    lead: '19 open-access preprints written by the Stabileo team, published on Zenodo under CC BY 4.0 and backed by 18 Lean 4 libraries with 1,603 machine-checked declarations and no unfinished proofs. They follow two tracks: applied mathematics, optimal control and formal verification; and structural, seismic and geotechnical engineering.',
    portfolio: 'Full portfolio on Zenodo',
    source: 'Source and Lean 4 proofs on GitHub',
    track: 'Track',
    tracks: { math: 'Applied math & formal verification', engineering: 'Structural, seismic & geotechnical' },
    files: 'Zenodo files',
  },
  es: {
    title: 'Investigación original de Stabileo',
    lead: '19 preprints de acceso abierto escritos por el equipo de Stabileo, publicados en Zenodo bajo CC BY 4.0 y respaldados por 18 bibliotecas de Lean 4 con 1.603 declaraciones verificadas por máquina y ninguna demostración pendiente. Se dividen en dos líneas: matemática aplicada, control óptimo y verificación formal; e ingeniería estructural, sísmica y geotécnica.',
    portfolio: 'Portafolio completo en Zenodo',
    source: 'Código y demostraciones en Lean 4 en GitHub',
    track: 'Línea',
    tracks: { math: 'Matemática aplicada y verificación formal', engineering: 'Estructural, sísmica y geotécnica' },
    files: 'Archivos en Zenodo',
  },
  pt: {
    title: 'Pesquisa original do Stabileo',
    lead: '19 preprints de acesso aberto escritos pela equipe do Stabileo, publicados no Zenodo sob CC BY 4.0 e respaldados por 18 bibliotecas em Lean 4 com 1.603 declarações verificadas por máquina e nenhuma prova pendente. Eles seguem duas linhas: matemática aplicada, controle ótimo e verificação formal; e engenharia estrutural, sísmica e geotécnica.',
    portfolio: 'Portfólio completo no Zenodo',
    source: 'Código-fonte e provas em Lean 4 no GitHub',
    track: 'Linha',
    tracks: { math: 'Matemática aplicada e verificação formal', engineering: 'Estrutural, sísmica e geotécnica' },
    files: 'Arquivos no Zenodo',
  },
  de: {
    title: 'Eigene Forschung von Stabileo',
    lead: '19 frei zugängliche Preprints des Stabileo-Teams, auf Zenodo unter CC BY 4.0 veröffentlicht und gestützt auf 18 Bibliotheken in Lean 4 mit 1.603 maschinell geprüften Deklarationen ohne offene Beweise. Sie verteilen sich auf zwei Schwerpunkte: angewandte Mathematik, optimale Steuerung und formale Verifikation sowie konstruktiver Ingenieurbau, Erdbebeningenieurwesen und Geotechnik.',
    portfolio: 'Gesamtes Portfolio auf Zenodo',
    source: 'Quellcode und Beweise in Lean 4 auf GitHub',
    track: 'Schwerpunkt',
    tracks: { math: 'Angewandte Mathematik und formale Verifikation', engineering: 'Tragwerke, Erdbeben und Geotechnik' },
    files: 'Dateien auf Zenodo',
  },
  fr: {
    title: 'Recherche originale de Stabileo',
    lead: '19 prépublications en accès libre rédigées par l’équipe Stabileo, publiées sur Zenodo sous licence CC BY 4.0 et adossées à 18 bibliothèques Lean 4 totalisant 1 603 déclarations vérifiées par machine, sans aucune preuve en suspens. Elles suivent deux axes : mathématiques appliquées, contrôle optimal et vérification formelle ; génie des structures, génie parasismique et géotechnique.',
    portfolio: 'Portfolio complet sur Zenodo',
    source: 'Code source et preuves Lean 4 sur GitHub',
    track: 'Axe',
    tracks: { math: 'Mathématiques appliquées et vérification formelle', engineering: 'Structures, sismique et géotechnique' },
    files: 'Fichiers sur Zenodo',
  },
  tr: {
    title: 'Stabileo’nun özgün araştırmaları',
    lead: 'Stabileo ekibinin yazdığı 19 açık erişimli ön baskı, CC BY 4.0 lisansıyla Zenodo’da yayımlanmıştır ve makinece doğrulanmış 1.603 bildirim içeren, eksik ispatı olmayan 18 Lean 4 kütüphanesine dayanır. Çalışmalar iki alanda toplanır: uygulamalı matematik, optimal kontrol ve biçimsel doğrulama; yapı, deprem ve geoteknik mühendisliği.',
    portfolio: 'Zenodo’da tüm portföy',
    source: 'GitHub’da kaynak kod ve Lean 4 ispatları',
    track: 'Alan',
    tracks: { math: 'Uygulamalı matematik ve biçimsel doğrulama', engineering: 'Yapı, deprem ve geoteknik' },
    files: 'Zenodo dosyaları',
  },
  hu: {
    title: 'A Stabileo saját kutatásai',
    lead: 'A Stabileo csapatának 19 nyílt hozzáférésű preprintje CC BY 4.0 licenccel jelent meg a Zenodón, és 18 Lean 4 könyvtár támasztja alá őket 1 603 gépileg ellenőrzött deklarációval, befejezetlen bizonyítás nélkül. Két irányba sorolhatók: alkalmazott matematika, optimális irányítás és formális verifikáció, valamint tartószerkezet-tervezés, földrengésmérnökség és geotechnika.',
    portfolio: 'A teljes portfólió a Zenodón',
    source: 'Forráskód és Lean 4 bizonyítások a GitHubon',
    track: 'Irány',
    tracks: { math: 'Alkalmazott matematika és formális verifikáció', engineering: 'Tartószerkezetek, földrengés és geotechnika' },
    files: 'Fájlok a Zenodón',
  },
  it: {
    title: 'Ricerca originale di Stabileo',
    lead: '19 preprint ad accesso aperto scritti dal team di Stabileo, pubblicati su Zenodo con licenza CC BY 4.0 e sostenuti da 18 librerie Lean 4 con 1.603 dichiarazioni verificate a macchina e nessuna dimostrazione in sospeso. Seguono due filoni: matematica applicata, controllo ottimo e verifica formale; ingegneria strutturale, sismica e geotecnica.',
    portfolio: 'Portfolio completo su Zenodo',
    source: 'Codice sorgente e dimostrazioni Lean 4 su GitHub',
    track: 'Filone',
    tracks: { math: 'Matematica applicata e verifica formale', engineering: 'Strutturale, sismica e geotecnica' },
    files: 'File su Zenodo',
  },
  zh: {
    title: 'Stabileo 原创研究',
    lead: 'Stabileo 团队撰写的 19 篇开放获取预印本，以 CC BY 4.0 许可发布在 Zenodo 上，并由 18 个 Lean 4 库支撑，其中 1,603 条声明全部经机器检验，没有未完成的证明。这些论文分为两个方向：应用数学、最优控制与形式化验证；结构、地震与岩土工程。',
    portfolio: 'Zenodo 上的完整论文集',
    source: 'GitHub 上的源代码与 Lean 4 证明',
    track: '方向',
    tracks: { math: '应用数学与形式化验证', engineering: '结构、地震与岩土工程' },
    files: 'Zenodo 文件',
  },
  nl: {
    title: 'Eigen onderzoek van Stabileo',
    lead: '19 vrij toegankelijke preprints van het Stabileo-team, gepubliceerd op Zenodo onder CC BY 4.0 en onderbouwd met 18 bibliotheken in Lean 4 met 1.603 machinaal gecontroleerde declaraties en geen onafgemaakte bewijzen. Ze volgen twee sporen: toegepaste wiskunde, optimale besturing en formele verificatie; en constructieleer, aardbevingstechniek en geotechniek.',
    portfolio: 'Volledig portfolio op Zenodo',
    source: 'Broncode en bewijzen in Lean 4 op GitHub',
    track: 'Spoor',
    tracks: { math: 'Toegepaste wiskunde en formele verificatie', engineering: 'Constructies, aardbevingen en geotechniek' },
    files: 'Bestanden op Zenodo',
  },
  ru: {
    title: 'Собственные исследования Stabileo',
    lead: '19 препринтов в открытом доступе, написанных командой Stabileo, опубликованы на Zenodo по лицензии CC BY 4.0 и опираются на 18 библиотек Lean 4: 1 603 машинно проверенных утверждения и ни одного незавершённого доказательства. Работы делятся на два направления: прикладная математика, оптимальное управление и формальная верификация; строительная механика, сейсмостойкость и геотехника.',
    portfolio: 'Полное собрание работ на Zenodo',
    source: 'Исходный код и доказательства Lean 4 на GitHub',
    track: 'Направление',
    tracks: { math: 'Прикладная математика и формальная верификация', engineering: 'Конструкции, сейсмика и геотехника' },
    files: 'Файлы на Zenodo',
  },
  id: {
    title: "Riset orisinal oleh Stabileo",
    lead: "19 pracetak akses terbuka yang ditulis oleh tim Stabileo, diterbitkan di Zenodo di bawah CC BY 4.0 dan didukung oleh 18 pustaka Lean 4 dengan 1.603 deklarasi yang diperiksa mesin dan tanpa bukti yang belum selesai. Makalah-makalah ini mengikuti dua jalur: matematika terapan, kendali optimal, dan verifikasi formal; serta rekayasa struktur, kegempaan, dan geoteknik.",
    portfolio: "Portofolio lengkap di Zenodo",
    source: "Kode sumber dan bukti Lean 4 di GitHub",
    track: "Jalur",
    tracks: { math: "Matematika terapan dan verifikasi formal", engineering: "Struktur, kegempaan, dan geoteknik" },
    files: "Berkas di Zenodo",
  },
  ja: {
    title: "Stabileoの独自研究",
    lead: "Stabileoのチームが執筆した19本のオープンアクセスのプレプリントです。CC BY 4.0でZenodoに公開され、機械で検証された1,603個の宣言を持ち、未完成の証明を含まない18個のLean 4ライブラリに裏付けられています。二つの系統に分かれます：応用数学、最適制御、形式検証と、構造・地震・地盤工学です。",
    portfolio: "Zenodoの全論文",
    source: "GitHubのソースとLean 4の証明",
    track: "系統",
    tracks: { math: "応用数学と形式検証", engineering: "構造・地震・地盤" },
    files: "Zenodoのファイル",
  },
  vi: {
    title: "Nghiên cứu gốc của Stabileo",
    lead: "19 bản tiền ấn phẩm truy cập mở do nhóm Stabileo viết, công bố trên Zenodo theo giấy phép CC BY 4.0 và được hỗ trợ bởi 18 thư viện Lean 4 với 1.603 khai báo được máy kiểm tra và không có chứng minh nào còn dang dở. Chúng đi theo hai hướng: toán ứng dụng, điều khiển tối ưu và kiểm chứng hình thức; và kỹ thuật kết cấu, động đất và địa kỹ thuật.",
    portfolio: "Toàn bộ danh mục trên Zenodo",
    source: "Mã nguồn và chứng minh Lean 4 trên GitHub",
    track: "Hướng",
    tracks: { math: "Toán ứng dụng và kiểm chứng hình thức", engineering: "Kết cấu, động đất và địa kỹ thuật" },
    files: "Tệp trên Zenodo",
  },
  ko: {
    title: "Stabileo의 독자 연구",
    lead: "Stabileo 팀이 쓴 오픈 액세스 프리프린트 19편으로, CC BY 4.0으로 Zenodo에 공개했으며 기계로 검증한 선언 1,603개를 담고 미완성 증명이 없는 Lean 4 라이브러리 18개가 뒷받침합니다. 두 계열로 나뉩니다: 응용수학, 최적 제어, 형식 검증, 그리고 구조·지진·지반공학입니다.",
    portfolio: "Zenodo의 전체 논문",
    source: "GitHub의 소스와 Lean 4 증명",
    track: "계열",
    tracks: { math: "응용수학과 형식 검증", engineering: "구조·지진·지반" },
    files: "Zenodo 파일",
  },
  pl: {
    title: "Własne badania Stabileo",
    lead: "19 preprintów w otwartym dostępie napisanych przez zespół Stabileo, opublikowanych w Zenodo na licencji CC BY 4.0 i popartych 18 bibliotekami Lean 4 z 1 603 deklaracjami sprawdzonymi maszynowo i bez niedokończonych dowodów. Dzielą się na dwa nurty: matematykę stosowaną, sterowanie optymalne i weryfikację formalną oraz inżynierię konstrukcji, sejsmiczną i geotechniczną.",
    portfolio: "Pełny zbiór prac w Zenodo",
    source: "Kod źródłowy i dowody Lean 4 na GitHubie",
    track: "Nurt",
    tracks: { math: "Matematyka stosowana i weryfikacja formalna", engineering: "Konstrukcje, sejsmika i geotechnika" },
    files: "Pliki w Zenodo",
  },
};

export function stabileoResearchIn(locale: string): StabileoResearchStrings {
  return stabileoResearchStrings[locale as keyof typeof stabileoResearchStrings] ?? stabileoResearchStrings.en;
}
