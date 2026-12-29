import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "STAAD.Pro’ya ücretsiz ve açık kaynaklı bir alternatif, kendi örnekleriyle karşılaştırıldı",
  "description": "Dört STAAD.Pro örneği Stabileo’da yeniden kuruldu ve iki programda değer değer çözüldü: neyin örtüştüğü ve her farkın nereden geldiği. Ücretsiz.",
  "eyebrow": "STAAD.Pro alternatifi",
  "lead": "Stabileo, tarayıcıda çalışan, kurulum, lisans anahtarı ya da hesap gerektirmeyen ücretsiz ve açık kaynaklı (AGPL-3.0) bir yapı analizi yazılımıdır. STAAD.Pro ile gelen örneklerden dördünü aldık, Stabileo’da düğüm düğüm yeniden kurduk, iki programda çözdük ve 229.866 değeri karşılaştırdık. Mesnet tepkileri, düğüm ötelenmeleri, eksenel kuvvetler, momentler ve burulma momentleri her noktada örtüşüyor. Kalan az sayıdaki fark kesme kuvvetlerinde ve dönmelerde; aşağıda her birinin nereden geldiğini gösteriyoruz: açıklık içindeki kesme kuvvetinde Stabileo’nunki tam değerdir. Modelleri bu sayfadan açıp kendiniz karşılaştırabilirsiniz.",
  "blocks": [
    {
      "k": "h",
      "t": "Dört STAAD.Pro örneği, iki programda çözüldü"
    },
    {
      "k": "p",
      "t": "Her örnek, bir betik tarafından STAAD girdi dosyasından (.std) kuruldu: aynı geometri ve numaralandırma, mesnetler, serbestlikler, her çubuğun eksantrikliği ve yönü, malzemeler, beyan edilen özellikleriyle kesitler, yük durumları, yükler ve kombinasyonlar. STAAD’ın kendisinin ürettiği yükler, örneğin deprem kuvvetleri ya da kirişlere dağıtılmış alan yükleri, STAAD’ın uyguladığı yükler olarak girer. Ardından her model iki programda çözüldü ve ikinci bir betik her değeri karşılaştırdı: mesnet tepkileri, her düğümün yer değiştirmesi ve dönmesi ile her çubuğun 13 noktasındaki altı iç kuvvet, her yük durumu ve her kombinasyon için."
    },
    {
      "k": "table",
      "caption": "STAAD.Pro örneklerinde Stabileo ile STAAD.Pro, 3 Aralık 2026’da ölçüldü. Tolerans: kuvvetlerde %0,5, yer değiştirmelerde %1; alt sınırlar 0,01 kN, 0,05 kN·m, 0,01 mm ve 10⁻⁷ rad.",
      "head": [
        "STAAD.Pro örneği",
        "Stabileo’da",
        "Karşılaştırılan değerler",
        "Tolerans içinde",
        "Geri kalan"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Doğrulama 06: düzlemsel çelik çerçeve, 5 kat",
          "2.076",
          "2.076",
          "Yok"
        ],
        [
          "Steel Framed Warehouse Example",
          "Doğrulama 02: çatı makaslı hafif depo",
          "28.962",
          "28.962",
          "Yok"
        ],
        [
          "Area Loads Example",
          "Doğrulama 07: döşeme yüklü 4 katlı betonarme çerçeve",
          "18.648",
          "18.345",
          "Açıklık içinde 277 kesme kuvveti: Stabileo’nunki tam değerle örtüşüyor, STAAD’ınki %1,8’e kadar sapıyor; 0,7 mikroradyandan az farklı 26 düğüm dönmesi"
        ],
        [
          "Cabled stayed Tower Example",
          "Doğrulama 05: gergili kafes kule",
          "180.180",
          "179.604",
          "Yalnızca çekmeye çalışan gergilerde 576 kesme kuvveti: STAAD, ona eşlik eden moment olmadan bir kesme kuvveti veriyor"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Farklar, tek tek"
    },
    {
      "k": "ul",
      "items": [
        "Açıklık içindeki kesme kuvveti (Area Loads Example): her kirişin yükü elle integre edildiğinde, Stabileo’nun kesme kuvveti 277 noktanın hepsinde tam değerle örtüşüyor, STAAD’ınki %0,5 ile %1,8 arasında sapıyor. Örneğin 72 numaralı kirişte, başlangıç düğümünden 5,96 m uzakta tam kesme kuvveti −16,33 kN; Stabileo −16,33 kN, STAAD −16,68 kN veriyor. İki programın momentleri her noktada örtüşüyor.",
        "Düğüm dönmeleri (Area Loads Example): 0,7 mikroradyandan az farklılar. Bu örnekteki kirişler kayma şekil değiştirmesiyle hesaplanıyor ve Stabileo bunu açıklık yüklerinin ankastrelik kuvvetlerine de katıyor. Aynı yükü taşıyan bir deneme kirişinde Stabileo tam çözümle altı haneye kadar örtüşüyor.",
        "Gergilerdeki kesme kuvveti (Cabled stayed Tower Example): gergiler yalnızca çekmeye çalışır. Gergiye rüzgâr geldiğinde STAAD, çubuk boyunca değişen bir kesme kuvveti ama sıfır moment veriyor; oysa böyle bir kesme kuvveti her zaman bir momentle birlikte gelir. Stabileo onları yalnızca eksenel kuvvet taşıyan kafes çubukları olarak ele alıyor ve bu eksenel kuvvet her noktada STAAD’ınkiyle örtüşüyor."
      ]
    },
    {
      "k": "h",
      "t": "Stabileo PRO’da açın"
    },
    {
      "k": "p",
      "t": "Bunlar STAAD.Pro ile gelen temel örnekler, bire bir modellendi. Her bağlantı modeli yeni bir sekmede Stabileo PRO’da açar ve çözer. Aynı dosyayı STAAD.Pro’da açarak herhangi bir düğümü ya da çubuğu yan yana karşılaştırabilirsiniz: numaralandırma aynıdır, Y yerine Z yukarı bakar ve birimler SI’dır."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Doğrulama 06’yı Stabileo PRO’da aç",
      "t": "Analysis of a Frame Under Seismic Loads, STAAD’ın ürettiği deprem kuvvetleri altında iki açıklıklı, beş katlı bir çerçeve:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Doğrulama 02’yi Stabileo PRO’da aç",
      "t": "Steel Framed Warehouse Example, çatı makasları, aşıklar ve çaprazlarla üç çerçeve:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Doğrulama 07’yi Stabileo PRO’da aç",
      "t": "Area Loads Example, düzensiz katlı, rijit diyaframlı ve döşeme yüklü bir betonarme bina:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Doğrulama 05’i Stabileo PRO’da aç",
      "t": "Cabled stayed Tower Example, yalnızca çekmeye çalışan on sekiz gergiyle tutulan 57,6 m’lik bir kule:"
    },
    {
      "k": "h",
      "t": "Karşılaştırmanın kapsamı"
    },
    {
      "k": "ul",
      "items": [
        "Yönetmeliğe göre tasarım: örnekler STAAD’ın çelik ve betonarme tasarımını da çalıştırır. Bu kısım yeniden üretilmedi; karşılaştırma analizi kapsar.",
        "STAAD dosyaları: Stabileo henüz .std dosyalarını açamaz. Bu örnekler uygulamanın dışındaki bir betikle aktarıldı."
      ]
    },
    {
      "k": "h",
      "t": "Modelleme araçları ve sonuç çıktısı"
    },
    {
      "k": "p",
      "t": "Örnekler, bir STAAD kullanıcısının her gün başvurduğu araçları kullanır ve kullandıkları araçlar Stabileo PRO’da var. İstisna, ilk örnekteki Çin yönetmeliği GB 50011’e göre üretilen deprem kuvvetleridir; burada uygulanmış yükler olarak girer."
    },
    {
      "k": "ul",
      "items": [
        "Geometri: kopyalar arasında bağlantı çubuklarıyla bir vektör boyunca ya da bir eksen etrafında çoğaltma; aynalama; döndürme; çubukları kesiştikleri yerde bölme; doğrusal çubukları birleştirme; konuma göre yeniden numaralandırma; boşlukları plakalarla doldurma.",
        "Çubuklar: serbestlikler ve yarı rijit uçlar, global ya da yerel eksenlerde uç eksantriklikleri, kesit dönme açısı, beyan edilen özellikleriyle kesitler ve yalnızca çekmeye ya da yalnızca basınca çalışan veya devre dışı bırakılan çubuklar.",
        "Model: adlandırılmış gruplar, kat rijit diyaframları, elastik mesnetler, etki alanına göre kirişlere dağıtılan alan yükleri ve kendi katsayısı ve yönüyle yük durumu başına öz ağırlık.",
        "Analiz: yük kombinasyonları, kombinasyon başına P-Delta, burkulma, modal analiz ve davranış spektrumu.",
        "Sonuçlar: her yük durumu ve her kombinasyon için mesnet tepkileri, yer değiştirmeler, çubuk uç kuvvetleri ve her çubuk boyunca iç kuvvetler, sehimler, zarflar, maksimumlar ve denge kontrolü içeren bir Excel proje çalışma kitabı (bu karşılaştırmanın okuduğu tablolar) ve bir hesap raporu."
      ]
    },
    {
      "k": "h",
      "t": "Ne zaman henüz olmaz"
    },
    {
      "k": "ul",
      "items": [
        "Köklü bir ticari programın sunduğu tasarım yönetmeliği yelpazesine ve onlarca yıllık geçmişine ihtiyacınız varsa: Stabileo'da yönetmeliğe göre tasarım hâlâ geliştirme aşamasında.",
        "Firmanız yetkili bir mühendis tarafından bağımsız olarak incelenmiş bir yazılım gerektiriyorsa: bu inceleme henüz yapılmadı."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro, Bentley Systems’in ticari markasıdır. Stabileo’nun Bentley ile bir bağlantısı yoktur ve Bentley tarafından desteklenmez. Örnekler bulunabilsinler diye adlarıyla anılır; bu sayfadaki modelleri biz kurduk."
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
      "q": "Stabileo STAAD.Pro dosyalarını açabilir mi?",
      "a": "Henüz değil. Bu sayfadaki örnekler, STAAD girdi dosyalarından uygulamanın dışındaki bir betikle aktarıldı. Stabileo DXF ve IFC çizimlerini, kendi dosyalarını ve bir Excel şablonunu açar."
    },
    {
      "q": "Stabileo ve STAAD.Pro aynı sonuçları verir mi?",
      "a": "Karşılaştırdığımız dört örnekte mesnet tepkileri, düğüm ötelenmeleri, eksenel kuvvetler, momentler ve burulma momentleri her noktada, kuvvetlerde %0,5, yer değiştirmelerde %1 içinde örtüşüyor. Kalan farklar bazı kesme kuvvetleri ve dönmelerde; sayfa her birinin nereden geldiğini açıklıyor."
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
