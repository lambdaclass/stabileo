import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "CYPECAD’e ücretsiz ve açık kaynaklı bir alternatif: mimari plandan donatı çizimlerine",
  "description": "Stabileo’da baştan sona bir betonarme bina: mimari plan, yönetmeliğe göre yükler, sonuçlar, otomatik donatı ve DXF ile PDF çizimler.",
  "eyebrow": "CYPECAD alternatifi",
  "lead": "Stabileo, tarayıcıda çalışan, ücretsiz ve açık kaynaklı (AGPL-3.0) bir yapı analizi programıdır. Nasıl çalışıldığını göstermek için bir betonarme binayı baştan sona ele aldık: DXF biçimindeki mimari plandan 27 paftalık kalıp ve donatı çizimlerine kadar; yönetmeliğe göre yükler, elle kontrol edilmiş sonuçlar ve otomatik donatıyla birlikte. Ekran görüntüleri ve sayılar bu binadan geliyor, sağlamayan kısımlar da dahil. Betonarme tasarım hâlâ test aşamasında ve sonunda CYPECAD’in hangi durumlarda daha iyi seçim olmaya devam ettiğini söylüyoruz.",
  "blocks": [
    {
      "k": "h",
      "t": "Bina"
    },
    {
      "k": "p",
      "t": "Buenos Aires’te 15 × 9 m boyutunda dört kat: zemin katta dükkânlar, üstünde üç konut katı, toplam 540 m². Mimari planı duvarları, kapıları, pencereleri ve merdiveniyle kendimiz çizdik. Arjantin CIRSOC yönetmeliklerini, H-30 beton ve ADN 420 çeliği kullandık; deprem etkisi yok."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Dört katlı bir binanın donatısının 3B görünümü: döşeme hasırları, etriyeleriyle kirişler ve kolonlar, on iki temel ve macenta renkte merdivenler",
      "caption": "Binanın 9.522 donatı çubuğu 3B görünümde. Macenta olanlar merdivenlerin: bunlar sağlamadı ve uygulama onları diğerlerinden ayırıyor."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Örneğin taşıyıcı sistemi.",
      "head": [
        "Eleman",
        "Sayı ve boyut"
      ],
      "rows": [
        [
          "Aks düzeni",
          "6 + 3 + 6 m ve 5 + 4 m, katlar arası 3,00 m"
        ],
        [
          "Kolonlar",
          "12 adet 30 × 30 cm, temelden çatıya"
        ],
        [
          "Kirişler",
          "28 adet 20 × 50 cm, kat başına yedi"
        ],
        [
          "Döşemeler",
          "21 dolu panel, 15 cm kalınlıkta"
        ],
        [
          "Merdivenler",
          "Üç adet U biçimli, kat başına bir, basamaklar 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Mimari plandan taşıyıcı sisteme"
    },
    {
      "k": "p",
      "t": "Modelleyiciler › Bina adım adım ilerler: katlar, kolonlar ve perdeler, kirişler, döşemeler, merdivenler ve yükler. İlk adım kotları ve planı DXF ya da DWG olarak alır. Dosyamızda yan yana iki plan vardı. Uygulama bunları ayırdı; biz de birini zemin kata, diğerini üstteki üç kata, aynı başlangıç noktasıyla atadık. Planlar ölçekli olarak arka planda kalır ve üzerlerine çizilir."
    },
    {
      "k": "p",
      "t": "Duvarlar görünürken kolonları duvarların kesiştiği yerlere, kirişleri akslara yerleştirdik. Bir kolon bir kez çizilir ve seçilen kota kadar çıkar; Floor 1’de çizilenler, aynı olarak işaretlenen katlarda tekrarlanır. Merdiven ayrı hesaplanır: tanımlarken kesitini gösterir, basamak oranını kontrol eder ve tepkilerini kirişlere aktarır."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Arka planda mimari plan ve duvarların kesişimlerine çizilmiş 30’a 30 on iki kolonla Stabileo PRO, yanında Bina paneli",
      "caption": "Mimari zemin kat üzerinde on iki kolon. Sağda adımlar ve çizilenlerin listesi."
    },
    {
      "k": "p",
      "t": "Aynı yol kirişli (nervürlü), kaset, boşluklu, kompozit ve ard germeli döşemeleri, perdeleri, çelik veya ahşap kolonları da kabul eder. Planda çizilen her şey aynı anda 3B modelde belirir."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Kolonları, kirişleri, döşemeleri ve merdivenleriyle binanın 3B modeli, numaralı akslar ve zeminden çatıya kotlar",
      "caption": "Binanın aksları ve kotlarıyla tamamlanmış model."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI plandan yola çıkarak taşıyıcı sistemi de önerebilir:"
    },
    {
      "k": "h",
      "t": "2. Yönetmeliğe göre yükler"
    },
    {
      "k": "p",
      "t": "Yükler bölümünde yönetmelik seçilir ve yapıya özgü bilgiler tamamlanır. 8 cm şap, seramik ve asma tavan (1,77 kN/m²), 2,00 kN/m² konut hareketli yükü ile hafif bölmeler için 0,75 ve V = 45 m/s, B maruziyetiyle rüzgâr girdik. Duvarlar kirişlere çizgisel yük olarak etkir: katlarda 6,5 kN/m, çatı parapetinde 1,5 kN/m."
    },
    {
      "k": "p",
      "t": "Uygulama modele dokunmadan önce öncesini ve sonrasını gösterir. Burada 98’i dayanım, 66’sı kullanılabilirlik için olmak üzere toplam 164 kombinasyon üretiyor; 32 rüzgâr durumu yönleri, iç basıncı ve burulmayı kapsıyor. Yaptığı kabulleri, üretimin kapsamadıklarını ve her değerin hesabını maddesiyle birlikte listeler. Elle girilen yükler korunur."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Yönetmeliğe göre otomatik yük üretme penceresi: öncesi ve sonrası tablosu, dikkat isteyen durumlar, kabuller ve kapsanmayanlar",
      "caption": "Uygulanmadan önceki yük planı. Zaten yük içeren durumlara ekleneceği konusunda uyarıyor. Bu modelde istenen de bu, çünkü duvarlar ve merdivenler oradaydı."
    },
    {
      "k": "p",
      "t": "Üretici, CIRSOC yönetmelikleri, İngiliz ekleriyle ve eksiz Eurocode’lar, ASCE 7 ile Brezilya, Meksika, Kolombiya, Peru, Şili, Ekvador, Bolivya, Hindistan, Türkiye, Pakistan, Bangladeş, Vietnam ve Endonezya yönetmelikleriyle çalışır."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Her yönetmeliğin durumu, ülke ülke:"
    },
    {
      "k": "h",
      "t": "3. Elle hesaba karşı sonuçlar"
    },
    {
      "k": "p",
      "t": "Analiz üç boyutludur: döşemeler plak olarak ağlanır ve her kat rijit diyafram gibi çalışır. İlk kontrol ettiğimiz şey dengedir. Binanın ağırlığını elle topladık ve on iki temelin tepkileriyle karşılaştırdık."
    },
    {
      "k": "table",
      "caption": "Düşey yükler, elle toplanmış, kN cinsinden. Programın tepkileri aynı sonucu veriyor: 5.474,41 kN sabit yük ve 1.534,40 kN hareketli yük.",
      "head": [
        "Yük",
        "Hesap",
        "Toplam"
      ],
      "rows": [
        [
          "Döşemeler",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Şap, seramik ve asma tavan",
          "540 m² × 1,77 kN/m², dört katta",
          "955,80"
        ],
        [
          "Kirişler",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Kolonlar",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Duvarlar ve parapet",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Merdivenler",
          "Merdiven kollarının kirişlere tepkileri",
          "135,61"
        ],
        [
          "Toplam sabit yük",
          "",
          "5.474,41"
        ],
        [
          "Hareketli yük",
          "540 m² × 2,75 kN/m² + 49,40 kN merdivenlerden",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "İki sadeleştirme güvenli tarafta kalıyor: merdiven boşluğu, merdivene ek olarak bir döşemenin yükünü taşıyor; çatı da bir konut katının hareketli yükünü taşıyor."
    },
    {
      "k": "p",
      "t": "Ardından yer değiştirmelere baktık: rüzgârda 12 m yükseklik için 4,7 mm yanal ötelenme ve 1,2 D + 1,6 L altında döşemelerde en çok 8,1 mm sehim. Bunlar çatlamamış kesitlerle elastik değerlerdir. Her yük durumu, her kombinasyon ve zarf 3B olarak ve tablolarda görülebilir, Excel’e aktarılabilir."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "1,2 D artı 1,6 L kombinasyonu için kiriş ve kolonların eğilme momenti diyagramlarıyla ağlanmış 3B model",
      "caption": "Ağlanmış model üzerinde 1,2 D + 1,6 L altında eğilme momentleri."
    },
    {
      "k": "p",
      "t": "Döşeme ağı 1 m’dir. Analizi ve tasarımı 0,5 m ile tekrarladık: kolonlar ve temeller aynı donatıyı aldı, kirişlerde ve döşemelerde fark bir çubuk ya da bir aralık adımı oldu. İki ağda da aynı elemanlar sağlıyor."
    },
    {
      "k": "h",
      "t": "4. Tüm binanın donatısı"
    },
    {
      "k": "p",
      "t": "Betonarme föyleri 98 dayanım kombinasyonunu alır ve seçilen yönetmeliğe göre, burada CIRSOC 201-2025, kirişler, kolonlar, döşemeler, temeller ve merdivenler için donatı önerir. Her satır çubukları, etriyeleri, etki–dayanım oranını ve belirleyici kontrolü gösterir. Öneri ancak siz benimsediğinizde projeye girer."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Uygulamanın bu bina için önerdikleri.",
      "head": [
        "Elemanlar",
        "Sağlayan",
        "Donatı"
      ],
      "rows": [
        [
          "Kirişler",
          "28 / 28",
          "Sürekli Ø10 ve Ø12 çubuklar, mesnetlerde ve açıklıklarda ek donatı, Ø8 etriyeler 12,5–22,5 cm aralıkla"
        ],
        [
          "Kolonlar",
          "48 / 48",
          "8 Ø12, donatı oranı %1,00, Ø6 etriyeler 17,5 cm aralıkla"
        ],
        [
          "Döşemeler",
          "21 / 21",
          "Ø8, 15–17,5 cm aralıkla"
        ],
        [
          "Temeller",
          "12 / 12",
          "Ø16, 20 cm aralıkla, 175 × 175 × 35 ile 280 × 280 × 45 cm arasındaki temellerde"
        ],
        [
          "Merdiven kolları",
          "0 / 6",
          "Ø8, 10 cm aralıkla, ama plak 5,7 cm ince kalıyor"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Föyün yanında aynı binanın en çok üç görünümü açılır: plan, döşeme donatısı ve sehimi, temeller, bir aks boyunca çerçeve ya da 3B çubuklar. Görünümde bir elemana tıklayınca satırı açılır."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Binanın 28 kirişini çubukları, etriyeleri, oranı ve sağlıyor durumuyla listeleyen kiriş föyü, yanında dört katın moment diyagramlarıyla 2 aksındaki çerçeve",
      "caption": "Kiriş föyü ve yanında 2 aksındaki çerçeve, momentleriyle. Alttaki sayaç, altı merdiven kolunun hâlâ çözüm beklediğini hatırlatıyor."
    },
    {
      "k": "p",
      "t": "Her eleman açılıp düzenlenebilir: sürekli çubuklar, mesnet ve açıklık başına ek donatı, bölge bölge etriyeler. Her değişiklikte föy donatı açılımını yeniden çizer ve kontrolleri, maddesi ve adım adım hesabıyla yineler. Bir okuma çizgisi kiriş boyunca ilerler ve her noktadaki değerleri verir: V5’te, C10 kolonundan 2,00 m uzakta moment 42,5 kN·m, dayanım 57,4 kN·m’dir. Hiçbir donatı yetmezse uygulama, sağlayan bir kesit ya da beton sınıfı önerir."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "V5 kirişinin ayrıntısı: A’dan E’ye çubuklar ve etriyelerle görünüş, dayanıma karşı değerleriyle moment ve kesme diyagramları ve x = 2,00 m’deki okuma",
      "caption": "V5 kirişi. Üstte poz numaraları ve boylarıyla çubuklar. Altta renkli olarak momentler ve kesme kuvvetleri, kesik çizgiyle dayanım ve 2,00 m’deki okuma."
    },
    {
      "k": "p",
      "t": "Kolonlarda her kombinasyon, iki düzlemde ve 3B olarak, karşılıklı etki diyagramında bir noktadır. Zemin katta C6, en elverişsiz kombinasyonda dayanımının %42’sine ulaşıyor ve uygulama bu etkiler için 25 × 25 cm’nin de yeteceğini belirtiyor."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "C6 kolonunun föyü: N–Mx, N–My ve Mx–My karşılıklı etki diyagramları, 3B yüzey, dayanımındaki kesit ve yanında donatı kafesi",
      "caption": "Zemin katta C6 kolonu: karşılıklı etki diyagramının içinde kombinasyonlar, dayanımındaki kesit ve yanında çubukları."
    },
    {
      "k": "p",
      "t": "Döşemelerde bir görünüm planda tüm çubukları, bir diğeri kullanım oranını gösterir. İlk kotta en çok zorlanan nokta, %94 ile V2 kirişi üzerindeki mesnettir."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "İlk kotun döşeme planı: her biri pozu, çapı, aralığı ve boyuyla çizilmiş alt ve üst çubuklar",
      "caption": "İlk kotun döşemeleri: pozu, aralığı ve boyuyla alt ve üst çubuklar."
    },
    {
      "k": "p",
      "t": "Birleştir, benzer donatıları bir araya getirir ve doğrulamak için tüm yapıyı yeniden tasarlar. %10 ek maliyete izin verildiğinde burada farklı donatı düzenleri 19’dan 11’e, çubuk pozları 133’ten 111’e iner; çelik %2,3 artar. Bu örnekte ilk öneriyi koruduk."
    },
    {
      "k": "p",
      "t": "Merdivenler proje mühendisine kalıyor. Föy her birini bütün olarak çizer ve sahanlığın kenarına kadar 3,70 m açıklıkla kontrol eder. Eğilme için 10 cm aralıkla Ø8 yeterli, ama kollar 15 cm kalınlıkta ve sehim hesaplamadan izin verilen en küçük kalınlık 20,7 cm. Plak kalınlaştırılabilir, bir sahanlık kirişi eklenebilir ya da 15 cm bir sehim hesabıyla gösterilebilir. O zamana kadar uygulama bunları her föyün altında sayar, 3B’de macentaya boyar ve çizimlerin dışında bırakır."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Zemin kat merdiveninin kesiti: sahanlığı, mesnetleri, ölçüleri ve numaralı Ø8 çubuklarıyla dokuz basamaklı ilk kol, gri renkte ikinci kol",
      "caption": "Zemin kat merdiveni: sahanlığı, mesnetleri ve çubuklarıyla ilk kol, gri renkte ikincisi."
    },
    {
      "k": "p",
      "t": "Temeller için uygulama aynı zemin emniyet gerilmesiyle beş düzeni karşılaştırır. 150 kPa girdik; bu varsayılan bir değerdir, gerçeği zemin etüdünden gelir. On iki tekil temel 21,6 m³ betonla, sürekli temeller 47,5 m³ ile sağlıyor. Radye ve kazıkların, varsayılan verilerle sağlamayan elemanları var."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Zemin emniyet gerilmesi, beş temel düzeninin karşılaştırması ve yanında on iki temelin donatı hasırlarıyla planı gösteren temel föyü",
      "caption": "Beş temel düzeni yan yana ve on iki temelin donatısı planda. Benimsenen düzen 3B görünüme, büküm listesine ve çizimlere geçer."
    },
    {
      "k": "p",
      "t": "CIRSOC 201’in yanı sıra ABD, Avrupa Birliği, Birleşik Krallık, İspanya, İtalya, Brezilya, Meksika, Kolombiya, Şili, Peru, Hindistan, Türkiye, Bangladeş ve Endonezya için betonarme yönetmelikleri var. CIRSOC 201 ve Hindistan’ın IS 456’sı yayımlanmış çözümlü örneklerle karşılaştırıldı. Diğerlerinin testleri var, bu adımı ise hâlâ bekliyorlar."
    },
    {
      "k": "h",
      "t": "5. Kalıp ve donatı çizimleri"
    },
    {
      "k": "p",
      "t": "Çizimler, seçtiğiniz kotlar ve eleman türleriyle paftaları A3, A1 veya A0 boyutunda hazırlar ve tek bir zip dosyasında indirir: her pafta için bir DXF ve hepsini içeren bir PDF. Tekrar edenler adediyle birlikte bir kez çizilir: 48 kolon parçası dört çizime, on iki temel altı çizime sığıyor. Bu binadan 27 adet A1 pafta çıktı: 19’u kiriş ve kalıp planı, üçü kolon, üçü döşeme, ikisi temel."
    },
    {
      "k": "p",
      "t": "İlk pafta malzemeleri, beton örtülerini, kenetlenme ve bindirme boylarını verir. Kalıp planlarında donatı her kirişin yanına yazılıdır, temel planı da her temelin boyutlarını ve kotunu gösterir."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Dışa aktarılan çizim: akslar, ölçüler ve her kirişin yanına yazılı donatıyla Floor 1 kalıp planı",
      "caption": "Floor 1 kalıp planı. E-01 paftasından ayrıntı, 1:50 ölçekte."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Dışa aktarılan çizim: akslar ve on iki temelle temel planı, her birinin boyutları, kotu ve akstan ölçüleriyle",
      "caption": "Akslardan ölçülendirilmiş temel planı. E-26 paftasından ayrıntı, 1:50 ölçekte."
    },
    {
      "k": "p",
      "t": "Kiriş paftalarında görünüş, donatı açılımı, kesitler ve donatı metrajı bulunur."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Dışa aktarılan çizim: etriyeleri ve A’dan E’ye çubukların ölçülü açılımıyla V5 kirişinin görünüşü",
      "caption": "V5 kirişinin görünüşü ve donatı açılımı. E-05 paftasından ayrıntı, 1:20 ölçekte."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Dışa aktarılan çizim: poz, çap, kroki, adet, boylar ve ağırlıkla V5 kirişinin donatı metrajı",
      "caption": "Aynı kirişin donatı metrajı: 97,9 kg çelik."
    },
    {
      "k": "p",
      "t": "Sağlamayan dışarıda kalır. Dışa aktarırken uygulama altı merdiven kolunu listeledi ve çizmedi. Modül test aşamasında olduğu sürece her pafta bu uyarıyı antetin yanında taşır."
    },
    {
      "k": "p",
      "t": "Büküm listesi tüm binayı toplar: merdivenler hariç 9.337 çubukta 11.007 kg çelik, metrekareye yaklaşık 20 kg. %10 fire ile sipariş 12.108 kg olur. CSV’ye ve büküm makinelerinin okuduğu biçim olan BVBS’ye aktarılır."
    },
    {
      "k": "h",
      "t": "Benzer bir binayla deneyin"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Binayı Stabileo PRO’da açın",
      "t": "Stabileo PRO kütüphanesinde, yükleri hazır üretilmiş dört katlı başka bir betonarme bina var. Açın, Hesapla’ya basın ve Betonarme föyleri ile devam edin:"
    },
    {
      "k": "h",
      "t": "CYPECAD ne zaman daha iyi seçim"
    },
    {
      "k": "ul",
      "items": [
        "Sonuçları başka bir kontrol olmadan kullanacaksanız. Bir iç inceleme, otomatik yük üretiminde ve betonarme tasarımda hatalar buldu; düzeltmeler sürüyor. Uygulama bunu belirtir ve bağımsız olarak doğrulamanızı ister.",
        "Onlarca yıldır kullanılan ya da bağımsız, yetkili bir mühendisin incelediği bir programa ihtiyacınız varsa. Bu inceleme henüz yapılmadı.",
        "İki programın sonuçlarının birbirine ne kadar yakın olduğunu bilmeniz gerekiyorsa. Bu binayı CYPECAD’de çözmedik.",
        "Büronuz CYPECAD dosyaları alıp veriyorsa. Stabileo bunları açmaz ve yazmaz.",
        "Bina çok büyükse. Analiz tarayıcının belleğinde çalışır; çok sayıda rüzgâr durumuyla sık bir ağ belleği tüketebilir."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Otomatik yükler ve betonarme tasarım denetim altında",
      "t": "Açık hatalar tek tek yayımlanıyor:"
    },
    {
      "k": "note",
      "t": "CYPECAD, CYPE Ingenieros’un ticari markasıdır. Stabileo’nun CYPE ile bir bağlantısı yoktur ve CYPE tarafından desteklenmez. Bu sayfadaki binayı ve mimari planını kendimiz hazırladık."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Sonuçları nasıl kontrol ediyoruz ve kontroller nerede bitiyor:"
    }
  ],
  "faqTitle": "Sıkça sorulan sorular",
  "faq": [
    {
      "q": "Stabileo CYPECAD dosyalarını açar mı?",
      "a": "Hayır. DXF ve DWG planlarını, IFC modellerini, kendi dosyalarını ve bir Excel şablonunu açar. Bir binayı aktarmak için aynı mimari plandan başlanabilir."
    },
    {
      "q": "Stabileo ve CYPECAD aynı sonuçları verir mi?",
      "a": "Bunu ölçmedik. Bu sayfadaki binada dengeyi elle hesapla kontrol ettik ve analizi daha sık bir ağla tekrarladık. Çubuk modellerini STAAD.Pro ve güvenilirlik sayfalarında başka programlarla karşılaştırıyoruz."
    },
    {
      "q": "Uygulama kendiliğinden ne yapar, ben neye karar veririm?",
      "a": "Uygulama yükleri üretir, çözer, donatıyı önerir ve paftaları hazırlar. Kolon ve kirişlerin yerine, kesitlere, yapının verilerine ve zemin gerilmesine siz karar verirsiniz; her donatıyı siz benimser ya da düzenlersiniz."
    },
    {
      "q": "Çizimleri çıktığı gibi teslim edebilir miyim?",
      "a": "Her programda olduğu gibi önce gözden geçirin. Bugün modülün test aşamasında olduğuna dair bir uyarı taşıyorlar ve sorumluluk, onları imzalayan meslek insanında kalır."
    },
    {
      "q": "Stabileo gerçekten ücretsiz mi?",
      "a": "Tarayıcıda yapı analizi sağlayan temel program açık kaynaklıdır ve herkes için ücretsizdir. Yönetmeliğe göre tasarım modülleri, üniversiteler ve onları test etmemize yardım edenler için ücretsizdir. Stabileo AI, üniversiteler dahil herkes için Stabileo+ aboneliğiyle ücretlidir. Bir yapay zekâ sağlayıcısının kendi anahtarınızı kullanırsanız ücreti o sağlayıcı alır ve Stabileo+ gerekmez."
    },
    {
      "q": "Mac veya Linux'ta çalışır mı?",
      "a": "Evet. Her işletim sisteminde, modern herhangi bir tarayıcıda çalışır."
    }
  ]
};

export default body;
