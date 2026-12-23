import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo’nun diğer yapı programlarıyla entegrasyonları",
  "metaTitle": "Entegrasyonlar: SAP2000, ETABS, STAAD.Pro, Revit, Tekla ve IDEA StatiCa ile Stabileo",
  "description": "Stabileo’nun diğer programlarla model alışverişi: gidiş-dönüş dosyalar, Stabileo Connect ile canlı bağlantı ve sonuçlar için ikinci görüş.",
  "eyebrow": "Entegrasyonlar",
  "lead": "Stabileo, ekibinizin zaten kullandığı programların yanında çalışır. Bir model başka bir programdan gelir ya da ona geri döner, dosyayla veya canlı olarak, ve sonuçları Stabileo’nunkilerle karşılaştırılabilir. PRO’da, Proje › Bağlantılar altında yer alır.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programlar ve bağlanma biçimleri",
      "head": [
        "Program",
        "Dosyayla",
        "Canlı",
        "Ne aktarılır"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k gidiş-dönüş",
          "Stabileo Connect ile",
          "Model; kesitler ve uç kuvvetleri geri döner; ikinci görüş için sonuçlar"
        ],
        [
          "ETABS",
          ".e2k gidiş-dönüş",
          "Stabileo Connect ile",
          "Katlarıyla birlikte model; ikinci görüş için sonuçlar"
        ],
        [
          "STAAD.Pro",
          ".std gidiş-dönüş",
          "Stabileo Connect ile",
          "Model; kesitler ve uç kuvvetleri geri döner"
        ],
        [
          "Revit",
          "Kendi dışa aktarımı",
          "Revit eklentisi",
          "Analitik model"
        ],
        [
          "Tekla Structures",
          "Kendi dışa aktarımı",
          "Tekla köprüsü",
          "Analitik model"
        ],
        [
          "IDEA StatiCa",
          "Kuvvetleriyle birleşimler",
          "—",
          "Birleşim kontrolleri geri döner, sağlamayanlar önce"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF gidiş-dönüş",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Yapısal analiz görünümü",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Tablolar gidiş-dönüş",
          "—",
          "Model ve sonuçlar"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Dosyayla"
    },
    {
      "k": "p",
      "t": "Her biçim, SI birimlerinde ve Z yukarı doğru olan ortak bir değişim modelinden geçer. Aktarılamayan her şey, modelinizde bir şey değiştirilmeden önce listelenir. Döşemeler ve perdeler ağlanmış kabuklar olarak gelir, döşemelerdeki alan yükleri de güncellemede korunur."
    },
    {
      "k": "h",
      "t": "Canlı, Stabileo Connect ile"
    },
    {
      "k": "p",
      "t": "Stabileo Connect, Windows bilgisayarınızda programın yanında ve onun lisansıyla çalışan küçük bir sunucudur. Eşleştirildikten sonra bağlı bir model yalnızca değişenle güncellenir, kesitler ve uç kuvvetleri geri döner. Siz penceresini açana kadar hiçbir şey bağlanmaz."
    },
    {
      "k": "h",
      "t": "İkinci bir görüş"
    },
    {
      "k": "p",
      "t": "SAP2000 ya da ETABS’ten gelen bir modeli çözün ve mesnet tepkilerini, yer değiştirmeleri, eleman kuvvetlerini, periyotları ve kat ötelemelerini o programın kendi sonuçlarıyla karşılaştırın. Her grup uyumlu (%2’ye kadar), yakın (%5’e kadar) ya da farklı olarak derecelendirilir, her satır kendi düğümüne ya da elemanına götürür ve karşılaştırma CSV olarak indirilir."
    },
    {
      "k": "note",
      "t": "Entegrasyonlar beta aşamasında. Connect’in henüz imzalı bir kurulum dosyası yok ve canlı bağdaştırıcılar Windows’ta her programla doğrulanıyor."
    }
  ],
  "faqTitle": "Sık sorulan sorular",
  "faq": []
};

export default body;
