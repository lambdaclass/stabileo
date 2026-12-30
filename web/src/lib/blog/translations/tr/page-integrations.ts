import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo’nun diğer yapı programlarıyla entegrasyonları",
  "metaTitle": "Entegrasyonlar: SAP2000, ETABS, STAAD.Pro, Revit, Tekla ve IDEA StatiCa ile Stabileo",
  "description": "Stabileo’nun diğer programlarla model alışverişi: gidiş-dönüş dosyalar, Stabileo Connect ile canlı bağlantı ve sonuçlar için ikinci görüş.",
  "eyebrow": "Entegrasyonlar",
  "lead": "Stabileo, ekibinizin zaten kullandığı programların yanında çalışır. Bir model başka bir programdan gelir ya da ona geri döner, dosyayla veya canlı olarak, ve sonuçları Stabileo’nunkilerle karşılaştırılabilir. PRO’da, Proje › Bağlantılar altında yer alır.",
  "blocks": [
    {
      "k": "h",
      "t": "Bugün kullanılabilir"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Her programın dosyayla ve canlı olarak aktardıkları",
      "head": [
        "Program",
        "Dosyayla",
        "Canlı",
        "Ne aktarılır"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std gidiş-dönüş",
          "OpenSTAAD, Stabileo Connect ile",
          "Model; kesitler ve uç kuvvetleri geri döner"
        ],
        [
          "SAP2000",
          ".s2k ve .$2k gidiş-dönüş",
          "CSI API, Stabileo Connect ile",
          "Model; kesitler, uç kuvvetleri ve ikinci görüş için sonuçlar"
        ],
        [
          "ETABS",
          ".e2k ve .$et gidiş-dönüş",
          "CSI API, Stabileo Connect ile",
          "Katları, diyaframları ve kütle kaynağıyla model; ikinci görüş için sonuçlar"
        ],
        [
          "Revit 2024–2027",
          "Kendi dışa aktarımı, .json olarak",
          "Revit eklentisi",
          "Analitik model; kesitler ve uç kuvvetleri geri döner"
        ],
        [
          "Tekla Structures 2024–2026",
          "Kendi dışa aktarımı, .json olarak",
          "Tekla köprüsü",
          "Analitik model; kesitler ve uç kuvvetleri geri döner"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Stabileo Connect ile",
          "Birleşimler kuvvetleriyle gider; CBFEM kontrolleri geri döner, sağlamayanlar önce"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) gidiş-dönüş",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Yapısal analiz görünümü, gidiş-dönüş",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Tablolar gidiş-dönüş",
          "—",
          "Model ve sonuçlar"
        ],
        [
          "DXF",
          "Planlar ve çerçeveler, içe",
          "—",
          "Üzerinde modellenecek geometri"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Nerede bulunur"
    },
    {
      "k": "p",
      "t": "PRO’da Proje’yi açın. İçe/Dışa Aktar’ın altındaki Bağlantılar kartı programları listeler; proje bağlıysa programı ve belgeyi adıyla gösterir. İçinde üç grup vardır: dosyayla, canlı ve sonuçları karşılaştır. Siz bir düğmeye basana kadar hiçbir şey çalışmaz."
    },
    {
      "k": "h",
      "t": "Dosyayla"
    },
    {
      "k": "p",
      "t": "Her biçim, SI birimlerinde ve Z yukarı doğru olan ortak bir değişim modelinden geçer. Aktarılamayan her şey bir şey değiştirilmeden önce listelenir ve Ctrl+Z önceki modeli geri getirir. Döşemeler ve perdeler ağlanmış kabuklar olarak gelir; döşemelerdeki alan yükleri, model güncellenirken korunan kat yüklerine dönüşür."
    },
    {
      "k": "h",
      "t": "Canlı, Stabileo Connect ile"
    },
    {
      "k": "p",
      "t": "Stabileo Connect, programlarınızın yanında onların lisanslarıyla çalışan ve yalnızca kendi bilgisayarınızda dinleyen küçük bir Windows programıdır. Tarayıcı, yalnızca bir kez geçerli olan altı haneli bir kodla eşleşir. Bağlı bir proje diğer programın kimliklerini saklar; bir güncelleme yalnızca seçtiğiniz değişiklikleri tek bir geri alma adımında uygular, kesitler ve uç kuvvetleri de değişiklik listesini kabul etmenizin ardından geri döner. Her bağdaştırıcı kendini kontrol eder ve neyin düzeltileceğini söyler; Connect’e yalnızca penceresini açtığınızda bağlanılır."
    },
    {
      "k": "h",
      "t": "İkinci bir görüş"
    },
    {
      "k": "p",
      "t": "SAP2000 ya da ETABS’ten gelen bir modeli çözün; mesnet tepkilerini, taban tepkisini, yer değiştirmeleri, aynı noktalardaki iç kuvvetleri, periyotları ve kat ötelemelerini o programın kendi sonuçlarıyla karşılaştırın. Sonuçlar bir tablodan, tablo dışa aktarımından, basılı tablolardan ya da Connect ile canlı olarak okunur. Her grup uyumlu (%2’ye kadar), yakın (%5’e kadar) ya da farklı olarak derecelendirilir, her satır kendi düğümüne ya da elemanına götürür ve karşılaştırma CSV olarak indirilir."
    },
    {
      "k": "h",
      "t": "Gerçek verilerle doğrulandı"
    },
    {
      "k": "ul",
      "items": [
        "Bentley’in yayımladığı yedi STAAD.Pro örneği: toplamlar STAAD’ın kendi denge kontrolüne eşit, mesnet tepkileri %1 içinde.",
        "Herkese açık SAP2000 dışa aktarımları: tutarlı her dışa aktarım Stabileo ile %0,3 içinde uyumlu.",
        "CSI programlarıyla Stabileo arasındaki işaret kuralı, altı iç kuvvetin tümü için gerçek sonuçlarla doğrulandı."
      ]
    },
    {
      "k": "h",
      "t": "Planlananlar"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Sırada olanlar ve her birinin ihtiyacı",
      "head": [
        "Entegrasyon",
        "Durum",
        "Neye ihtiyaç var"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "Hazırlanıyor",
          "İmzalı bir kurulum dosyası, bir indirme sayfası ve Connect ile tarayıcı arasında karşılıklı kimlik doğrulama"
        ],
        [
          "Rhino (.3dm)",
          "İncelemede",
          "Rhino modellerini analiz edilecek geometri olarak açmak"
        ],
        [
          "RFEM",
          "Planlandı, canlı",
          "Dlubal’ın API lisansı; bugün RFEM modelleri SAF üzerinden geçiyor"
        ],
        [
          "RAM Structural System",
          "Planlandı",
          "ISM üzerinden bir alışveriş"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "Test ediliyor",
          "Her canlı bağdaştırıcının Windows’ta gerçek programla doğrulanması"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Entegrasyonlar beta aşamasında ve şimdilik ücretsiz."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Claude, Codex veya Cursor üzerinden hesap istemek için:"
    }
  ],
  "faqTitle": "Sık sorulan sorular",
  "faq": []
};

export default body;
