import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Dünyada Stabileo: diller, profiller ve yönetmelikler",
  "metaTitle": "Stabileo’nun dilleri, çelik profilleri ve yönetmelikleri, ülke ülke",
  "description": "Stabileo’da bugün kaç dil, çelik profil, malzeme ve betonarme, çelik ve köprü yönetmeliği olduğu, nelerin yolda ve nelerin planlandığı.",
  "eyebrow": "Kapsam",
  "lead": "Her ülke kendi dilini, çelik profillerini ve yönetmeliklerini getirir. Bu pano, Stabileo’da şimdiden kullanılabilenleri, yolda olanları ve planlananları sayar. Kullanılabilenler, site her yayımlandığında programın kendi kodundan sayılır; bu yüzden pano kendiliğinden güncel kalır.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "areas": {
          "languages": "Diller",
          "sections": "Çelik profiller",
          "materials": "Malzemeler",
          "concrete": "Betonarme",
          "steel": "Çelik",
          "bridges": "Köprüler"
        },
        "units": {
          "languages": "{n} dil",
          "sections": "{n} profil",
          "materials": "{n} sınıf",
          "concrete": "{n} yönetmelik",
          "steel": "{n} yönetmelik",
          "bridges": "{n} yönetmelik"
        },
        "available": "Kullanılabilir",
        "review": "Yolda",
        "planned": "Planlandı",
        "none": "Henüz kapsanmıyor",
        "map": "Haritada gör",
        "mapNote": "Her ülke, sahip olduklarının en iyi durumunu alır. Bir dil, resmî dil olduğu ülkeleri boyar. EN standartları önerilen değerlerle uygulanır; ulusal eklerden şimdilik yalnızca Birleşik Krallık’ınki var."
      }
    },
    {
      "k": "h",
      "t": "Nasıl sayılıyor"
    },
    {
      "k": "ul",
      "items": [
        "Kullanılabilir: stabileo.com’da zaten olanlar. Her yayımlamada programın kataloglarından ve yönetmelik listelerinden sayılır.",
        "Yolda: tamamlanmış ve yayımlanmadan önce incelemede olanlar.",
        "Planlandı: yol haritasında yönetmeliği belirlenerek belgelenmiş ve henüz incelemede bir sürümü olmayanlar.",
        "Profiller tek tek, onları tanımlayan standardın ülkesine veya bölgesine göre sayılır. Malzemeler, her bölgenin getirdiği çelik, alüminyum, beton ve ahşap sınıflarıdır."
      ]
    },
    {
      "k": "h",
      "t": "Bir yönetmeliğin kullanılabilir olması ne demek"
    },
    {
      "k": "p",
      "t": "Stabileo’nun onu uygulaması demek: maddeleriyle kontrol eder ve sonuçlarda her birini belirtir. Kullanılabilir bir yönetmelik, doğrulaması tamamlanırken hâlâ deneysel olarak işaretli olabilir; bugün CIRSOC 301 böyledir. Kullanılabilir her dil eksiksiz çevrilmiştir: program, site, blog ve sürüm notları."
    },
    {
      "k": "note",
      "t": "Diliniz veya ülkenizin yönetmeliği eksik mi? Programdan “Yorum gönder” ile bize yazın."
    }
  ],
  "faqTitle": "Sık sorulan sorular",
  "faq": [
    {
      "q": "Pano ne sıklıkla güncelleniyor?",
      "a": "Sitenin her yayımlanışında. Kullanılabilenler, site oluşturulurken Stabileo’nun kodundan sayılır; kimsenin elle değiştirmesine bağlı değildir."
    },
    {
      "q": "Planlanan bir yönetmelik neden henüz kullanılabilir değil?",
      "a": "Çünkü önce resmî metniyle ve bağımsız çözümlü örneklerle karşılaştırılması gerekir. Ancak ondan sonra yazılır, test edilir ve incelemeye gönderilir."
    }
  ]
};

export default body;
