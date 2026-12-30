import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Kontrol ucuz ve kesin olduğunda bir JEPA dünya modeli fiziğe karşı tutarlı bir üstünlük göstermedi",
  "excerpt": "Çelik çatı makaslarının tasarımına yardım etmesi için bir JEPA dünya modeli eğittik. Basit bir fizik tahmini ve hızlı bir çözücü yaklaşık aynı sonucu verdi. Neyi denedik, ne işe yaradı ve öğrenme nerede hâlâ yardımcı olabilir.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture), bir ağı sonra olacakların her ayrıntısını değil, içsel bir temsilini tahmin etmek üzere eğitir. Böyle eğitilen bir modelin bir programa daha hafif çelik çatılar tasarlamada yardım edip edemeyeceğini merak ettik. Testlerimizde bazı tahminleri biraz iyileştirdi, ancak basit fiziğe veya doğrudan öğrenmeye karşı tutarlı bir üstünlük bulmadık. Araştırmayı arşivledik ve kodunun hiçbir parçası Stabileo'da yok."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Bir çift çatı makasında yapılan 16 değişikliğin her birinden sonra kilogram olarak kullanılan çeliği gösteren çizgi grafik. 9.031 kg ile başlıyor, 6. değişiklikte 9.417 kg ile en yüksek değere çıkıyor ve 8.847 kg ile bitiyor.",
      "caption": "Kaydedilmiş bir tasarım yolu: her değişiklikten sonra kullanılan çelik (kg). Hafiflemeden önce ağırlaşması gerekiyor. Yükler sentetiktir."
    },
    {
      "k": "h",
      "t": "Soru"
    },
    {
      "k": "p",
      "t": "Bir tasarım araması, yapıda birçok küçük değişiklik dener: daha kalın bir boru, bir çapraz eksik. Her değişikliğin kontrol edilmesi gerekir. Eğitilmiş bir model sonucu tahmin edebilirse, arama kontrollerini en iyi adaylara harcayabilir. Bu ancak tahmin basit fiziğin zaten verdiğinden daha iyiyse ya da kontrol pahalıysa işe yarar."
    },
    {
      "k": "h",
      "t": "Nasıl test ettik"
    },
    {
      "k": "ul",
      "items": [
        "Yapılar, makas çiftlerinden oluşan ve yükleri üretilmiş sentetik çelik çatılardı.",
        "JEPA modeli bir fizik tahminini düzeltmeyi öğrendi. Onu tek başına bu tahminle ve JEPA olmadan doğrudan hata üzerinde eğitilmiş aynı düzeltmeyle karşılaştırdık.",
        "Test çatıları eğitimin dışında tutuldu.",
        "JEPA karşılaştırmasında Stabileo'nun Rust çözücüsü son seçimleri bağımsız olarak yeniden hesapladı. Diğer çalışmalar, raporlarında açıklanan farklı kontroller kullandı."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Arşivlenmiş araştırma",
      "t": "Kod, veriler ve sonuçlar bir etikette arşivlendi ve sürdürülmüyor:"
    },
    {
      "k": "h",
      "t": "Tahminler neredeyse hiç iyileşmedi"
    },
    {
      "k": "p",
      "t": "Yanlış onay tehlikeli hatadır: tahmin tasarımın sağladığını söyler, çözücü ise sağlamadığını. 653.280 değişiklik birleşiminde JEPA yanlış onayları 7.101 değerinden 6.924 değerine indirdi. Doğrudan eğitilen aynı düzeltme bunları 6.907 değerine indirdi. İkisi de sağlayan tasarımlardan biraz daha fazlasını reddetti."
    },
    {
      "k": "table",
      "caption": "653.280 birleşimde yanlış tahminler",
      "head": [
        "Tahmin",
        "Yanlış onay",
        "Yanlış ret"
      ],
      "rows": [
        [
          "Yalnızca fizik",
          "7.101",
          "1.743"
        ],
        [
          "Fizik + doğrudan düzeltme",
          "6.907",
          "1.779"
        ],
        [
          "Fizik + JEPA düzeltmesi",
          "6.924",
          "1.831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Hibrit çalışma",
      "t": "Kontrolleriyle birlikte tam karşılaştırma:"
    },
    {
      "k": "h",
      "t": "Daha gelişmiş aramalar da yardımcı olmadı"
    },
    {
      "k": "p",
      "t": "96 yeni çatıda, ortak bir hazırlık aşamasından sonra her arama çatı başına 32 aday daha kontrol edebiliyordu. İki arama aynı JEPA tahminlerini kullandı: bir ağaç araması (AlphaZero'nun kullandığı türden PUCT) ve her zaman en umut verici adayı alan en iyi önce araması. Ağaç 1 kez kazandı, 75 kez berabere kaldı ve 20 kez kaybetti. En iyi önce araması, satın alınan çelikten JEPA tahminleriyle ortalama 789,02 kg, yalnızca fizikle 789,44 kg tasarruf etti. 16 kontrollü daha önceki bir testte JEPA fizikten biraz daha fazla tasarruf etti (559,27 kg'a karşı 561,08 kg), ancak karıştırılmış hedeflerle eğitilen bir kontrol modeli de aynı tasarrufu sağladı."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "Ağaç ve en iyi önce sonuçları",
      "t": "96 çatı, yöntem yöntem:"
    },
    {
      "k": "p",
      "t": "96 yeni makas çifti üzerindeki başka bir çalışmada arama her seferinde bir çapraz ekledi veya çıkardı; en fazla üç ek çapraza izin vardı. O planlayıcı bir strateji öğrendi ve JEPA kullanmadı. 48 düzen denendikten sonra basit bir kural ortalamada biraz daha fazla çelik tasarrufu sağlamıştı: daha büyük diyagonal borunun bulunduğu uçtan başlamak. 24 ve 32 düzenden sonra öğrenilmiş planlayıcı öndeydi. Kuralı, öğrenilen stratejinin ne yaptığına bakarak bulduk."
    },
    {
      "k": "table",
      "caption": "48 düzen denendikten sonra çift başına ortalama kullanılan çelik tasarrufu",
      "head": [
        "Yöntem",
        "Tasarruf (kg)"
      ],
      "rows": [
        [
          "Basit kural",
          "57,95"
        ],
        [
          "Öğrenilmiş planlayıcı",
          "56,66"
        ],
        [
          "Öğrenilmiş ağaç araması",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Çapraz çalışması",
      "t": "Çaprazların nasıl yer değiştirdiği ve her aramanın maliyeti:"
    },
    {
      "k": "h",
      "t": "Ne işe yaradı"
    },
    {
      "k": "p",
      "t": "Tasarımın önce ağırlaşmasına izin vermek. En fazla iki ek çapraza izin verilen, 160 makas çiftiyle yapılan daha önceki bir testte 43 çift iyileştirilebildi. Bunların 42'sinde, daha hafif bir tasarıma giden her geçerli yol önce çelik ekledi. Bu, her seferinde tek çubukluk değişikliklerimiz ve boyutlandırma yöntemimiz için geçerlidir."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Önce daha ağır, sonra daha hafif",
      "t": "Yollar ve en yüksek değerleri:"
    },
    {
      "k": "p",
      "t": "İyi bir sırayla kesin arama. 30 m'lik bir hangarda 33 çapraz düzenini ağırlığa göre sıraladık ve önce rüzgâr emmesini denedik. Arama, genel burkulma kontrolümüzü sağlayan en hafif düzen olarak hepsini denemekle aynı düzeni 66 yerine 6 çözümle buldu. Ortanca süre 1.356 ms'den 97 ms'ye düştü. Sinir ağı kullanmıyor. Ayrı bir çubuk dayanımı kontrolü daha sonra bu düzeni eledi; bu yüzden gerçek bir arama bu kontrolü de içermelidir."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "Hangar çapraz araması",
      "t": "Düzenler ve süreler:"
    },
    {
      "k": "p",
      "t": "Birçok çatının çeliğini birlikte satın almak. 12 m'lik boruları 1.000 çatı arasında paylaşmak, siparişi ayrı siparişlere göre 239,9 t azalttı; 16 çatılık gruplar bu tasarrufun %74'ünü korudu. Pay önemlidir. Bu çalışmada tasarımları %5 daha fazla yük için yeniden boyutlandırmak ortak siparişi 10.088,9 t'ye çıkardı; baştaki ayrı siparişler 10.089,6 t idi. Bu, tasarrufun neredeyse tamamını tüketti."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Ortak sipariş çalışması",
      "t": "Grup büyüklüğüne göre siparişler ve %5 denemesi:"
    },
    {
      "k": "p",
      "t": "Burkulmaya yakın öğrenme. Sonraki bir çalışmada farklı bir ağ daha güçlü bir fizik modelini düzeltti. Bu bir JEPA değil. Burkulmaya yakın çatılarda, sağlar ya da sağlamaz tahminlerindeki yanlış oranını %1,388'den %0,427'ye indirdi. Çatı başına 12 tam kontrolle bu, tasarımları ölçülebilir biçimde hafifletmedi. Sonraki analizimiz, tahminleri kontrollerin kendisinin düzelttiğini düşündürüyor."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Değişiklik dizileri ve burkulma",
      "t": "Aralıklarıyla birlikte iki sonuç:"
    },
    {
      "k": "h",
      "t": "Sınırlar"
    },
    {
      "k": "ul",
      "items": [
        "Çubukların çoğu iki ucu mafsallı ve yalnızca eksenel kuvvet taşıyan elemanlar olarak modellendi. Bir hangar modelinde sürekli başlıklar vardı, bir çalışma da birleşimlerin esnekliğini yaklaşık olarak hesaba kattı.",
        "Analiz doğrusaldır. Doğrusal bir burkulma çarpanı içerir, doğrusal olmayan davranışı içermez.",
        "Hiçbir tasarım için eksiksiz bir yönetmelik kontrolü, birleşim tasarımı veya yapım aşaması analizi yapılmadı.",
        "Çatılar ve yükler sentetiktir. Sonuçlar bu üreteçler ve bu kontrol sayıları için geçerlidir."
      ]
    },
    {
      "k": "note",
      "t": "Bu tasarımlar araştırma örnekleridir. İmalat veya inşaat için kullanmayın."
    },
    {
      "k": "h",
      "t": "Böyle bir model nerede yardımcı olabilir"
    },
    {
      "k": "p",
      "t": "Bu çatıların statik kontrolü milisaniyeler sürer ve model için kesindir; bu yüzden bir tahminin kazandıracağı pek bir şey yok. Öğrenmenin, kontrolün yavaş ya da gerçek yapının belirsiz olduğu yerlerde daha çok şansı olduğunu düşünüyoruz. Şu durumları test etmedik:"
    },
    {
      "k": "ul",
      "items": [
        "Her hesabın yavaş olduğu doğrusal olmayan ve sismik zaman tanım alanı analizi.",
        "Sensörlerin çok veri ama az hasar örneği verdiği yapı sağlığı izleme."
      ]
    },
    {
      "k": "p",
      "t": "Çapraz araması ve ortak kesim, Rust motoru üzerinde yönetmelik kontrolleriyle yeniden kurularak Stabileo özellikleri olarak geri gelebilir. O zamana kadar arşivde kalacaklar."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Çözücünün sonuçlarını nasıl kontrol ediyoruz:"
    }
  ]
};

export default body;
