import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 açık makale: kanıtlanmış teoremler ve gerçek deprem kayıtları",
  "excerpt": "Yapı mekaniği alanında 19 araştırma makalesini 18 Lean 4 ispat kütüphanesiyle birlikte CC BY 4.0 lisansıyla yayımladık. Bunların onu uygulamalı matematik ve biçimsel doğrulama, dokuzu yapı, deprem ve geoteknik mühendisliği. Her hattın bulguları ve hiçbirinin ne olmadığı: bir tasarım aracı.",
  "blocks": [
    { "k": "p", "t": "5 Aralık’ta yapı mekaniği araştırmalarımızın v8.3.0 sürümünü yayımladık: Federico Carrone, Bautista Chesta ve Diego Kingston’ın (FIUBA ve Stabileo) 19 makalesi, ispatları, doğrulayıcıları ve verileriyle birlikte. Zenodo’da her makale için bir kayıt ve tam arşiv için bir kayıt olmak üzere 20 kayıt var; tamamı CC BY 4.0 kapsamında açık erişimli. Tam herkese açık anlık görüntü Zenodo’da duruyor; GitHub’daki Stabileo deposu ise sürümün, kamuya açık olmayan iç dosyalar hariç bir yansısını barındırıyor." },
    { "k": "note", "t": "Araştırmadır, tasarım aracı değildir. Bunlar ön baskılardır: hiçbiri henüz dergi hakem değerlendirmesinden geçmedi ve aşağıda adı geçen dergiler kabul değil, hedeftir. İçlerindeki hiçbir şey Stabileo’nun bir tasarım sonucunu hesaplama biçimini değiştirmez." },
    {
      "k": "table",
      "caption": "Rakamlarla v8.3.0 sürümü. Her Lean kütüphanesi sıfır sorry ile derleniyor ve yalnızca standart propext, Classical.choice ve Quot.sound aksiyomlarını kullanıyor.",
      "head": ["Öğe", "Sayı"],
      "rows": [
        ["Makaleler", "19"],
        ["Zenodo kayıtları (19 makale ve tam arşiv)", "20"],
        ["Lean 4 kütüphaneleri", "18"],
        ["Lean dosyaları", "88"],
        ["Kanıtlanmış bildirimler", "1.603"],
        ["Bunlardan theorem", "844"],
        ["Bunlardan lemma", "759"],
        ["Lean satırı", "62.618"],
        ["sorry", "0"],
        ["Makale 04 ve 19’daki kaydedilmiş ivme kayıtları", "149"],
        ["Bu kayıtların geldiği depremler", "21"],
        ["Makale 04’teki birincil paket Stabileo denemeleri", "99.028"],
        ["Makale 04 kampanya toplamı, 54 inceltilmiş adımlı deneme dahil", "99.082"],
        ["Makale 19’daki OpenSeesPy 3.8.0 zaman geçmişleri", "1.341"],
        ["Zaman damgalı dosya listesinde özeti alınan dosyalar", "1.244"]
      ]
    },

    { "k": "h", "t": "İki tür makale" },
    { "k": "p", "t": "19 makale konularına göre değil, ne iddia ettiklerine ve bu iddianın nasıl denetlendiğine göre ayrılıyor. Bunların onu uygulamalı matematiktir: bir mekanik model hakkında tam olarak neyin doğru olduğunu sorar ve bunu bir teoremle, keskin bir sabitle ve seçilmiş sonlu boyutlu önermeler için bilgisayarın denetlediği bir ispatla yanıtlar. Çoğu SIAM dergileri (SIAP, SICON), JMPS, CMAME ve Structural and Multidisciplinary Optimization için yazıldı. Dokuzu mühendisliktir: çerçevelere, izolatörlere, yığma yapılara ve zemine kaydedilmiş depremler veya gerçek yükler altında ne olduğunu ve uygulama kurallarının nerede çöktüğünü sorar. Bunu kaydedilmiş yer hareketleri üzerinde doğrusal olmayan simülasyonla, tam sertifikalarla, uygulanabildiği yerde bağımsız ikinci bir çözücüyle ve yönetmelik maddelerinin kendisiyle yanıtlar. Çoğu Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics ve Engineering Structures için yazıldı." },
    { "k": "p", "t": "Depremler her iki hatta da yer alıyor ve ayrımın amacı da bu. Makale 17, ortak bir tepki spektrumu altında iki doğrusal binanın birbirinden ne kadar uzaklaşabileceğini kanıtlıyor; Makale 19 aynı soruyu akan binalara ve 149 kaydedilmiş yer hareketine taşıyor ve doğrusal yanıtın nerede geçerliliğini yitirdiğini buluyor." },

    { "k": "h", "t": "1. hat: tam olarak doğru olan" },
    { "k": "p", "t": "1. hattaki bir makale bir teorem ifade eder ve onu kanıtlar. Araçlar uygulamalı analizin araçlarıdır: büyük sapmalar, minimaks kontrol, Radon ölçüsü dualitesi, simplektik transfer matrisleri ve ters spektral teori. Her makalenin Lean kütüphanesinde sabitlenmiş seçilmiş sonlu boyutlu önermeler (cebir, matrisler, enerji eşitsizlikleri ve rasyonel tanıklar) Lean 4’te yeniden kanıtlanır; böylece bilgisayar bunların her adımını denetler. Kapalı biçimde yazılamayan sayılar yönlendirilmiş yuvarlamalı aralık aritmetiğiyle sınırlanır ya da rasyonel aritmetikte tam olarak hesaplanır. Her makale hangi önermelerin makineyle denetlendiğini, hangilerinin elle kanıtlandığını belirtir." },
    {
      "k": "table",
      "caption": "1. hat: uygulamalı matematik, optimal kontrol ve biçimsel doğrulama.",
      "head": ["Makale", "Soru", "Hedef dergi"],
      "rows": [
        ["01", "Düşey yük taşıyan elastoplastik bir osilatör zayıf rastgele sarsıntı altında ne zaman göçer?", "JMPS / SIAP"],
        ["02", "Sönümlü bir kayma çubuğunda uyarım enerjisinin en aza indirilmesi rijit-plastik limitle sıra değiştirebilir mi?", "IJSS / JMPS"],
        ["08", "3B sonlu elemanlar için hata sınırları, makineyle denetlenmiş bir denetleyiciyle tam olarak sertifikalanabilir mi?", "CMAME"],
        ["09", "Deterministik bir enerji bariyerinin üzerindeki göçme olasılığı hakkında ne kanıtlanabilir?", "Structural Safety"],
        ["12", "Euler burkulmasını içeren en hafif kafes küresel olarak optimal midir ve bu sertifikalanabilir mi?", "SMO"],
        ["13", "Bir tensegrite süperkararlı mıdır ve gevşeyen bir kablo çifti ne kadar geri sıçrayabilir?", "IJSS / JSV"],
        ["14", "Rastgele aralıklı mesnetler üzerindeki bir eleman nasıl burkulur?", "SIAP"],
        ["15", "Eksiksiz bir titreşim spektrumu statik yük taşıma kapasitesi hakkında neyi sertifikalayabilir?", "SIAP"],
        ["16", "Strok sınırlı bir izolatör için depremi önceden görememenin bedeli nedir?", "SICON"],
        ["17", "Ortak bir tepki spektrumu altında iki doğrusal bina birbirinden ne kadar uzaklaşabilir?", "SIAP"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Makale 01: düşey yükle (P-Δ) kararsızlaşan ve zayıf beyaz gürültüyle sarsılan elastoplastik bir osilatörde göçme saatini ilk akma başlatır. İlk akmaya, kaçış havzasına girişe ve göçme yer değiştirmesine ulaşmaya kadar geçen ortalama süreler, pekleşme düşey yük rijitlik oranının altında kaldığı sürece (α < θ), tek bir Freidlin–Wentzell üssünü paylaşır: S = c(1 − θ)·Fy·qy. Göçmeye giden her deterministik yol kesinlikle daha pahalıdır; pekleşme olmadan θ = 0,2’de en az beş kat daha pahalı. Kinematik pekleşme düşey yük rijitlik oranına ulaştığında oran fonksiyonu sıçrar: kendi ölçeklenmesi olan bir faz geçişi. İki katlı ikili sistem çerçevelerde iki göçme mekanizmasından hangisinin oluşacağına tek bir yeniden dağılım sayısı karar verir.",
        "Makale 14: rastgele aralıklarla ayrılmış mesnet yastıkları üzerine oturan bir kiriş, her aralık komşularının esnekliğine göre düzeltildiğinde, en uzun tek aralığının belirlediği bir yükte burkulur. İspat 4×4 simplektik transfer matrisleri ve bir matris Riccati yinelemesi üzerinden ilerler; merkezlenmiş burkulma boyu bu esneklik kadar kaydırılmış bir Gumbel uç değer dağılımına uyar.",
        "Makale 15: elastik–tam plastik bir kayma binasında doğal frekansların eksiksiz kümesi plastik göçme yükünü belirlemez ve makale bu belirsizliği tam olarak sınırlar. Birinci ve en üst katta ölçülen eksiksiz modal veriler ise, kütleler hakkında hiçbir ön bilgi gerektirmeden, her rijitlik ve kütle oranını bir ölçek çarpanına kadar belirler. Tabanda veya çatıda bitişik algılayıcı dizilerinin, algılayıcı yerleştirilmiş kat sayısı cinsinden, rijitliklerin yeniden kurulmasının mümkünden imkânsıza geçtiği tam eşikleri vardır; bunun için kütlelerin bilinmesi gerekir: taban dizisinde algılayıcılı katların kütleleri ve dizinin üzerindeki toplam kütle, çatı dizisinde algılayıcılı çatı katlarının kütleleri. Ölçülmüş iki mod ve bilinen kütlelerle, üst kat rijitlikleri elde edilemese bile göçme yükü belirtilen bir koşul altında sertifikalanabilir. Birkaç durum 55 basamağa kadar yürütülen Krawczyk aralık ispatlarıyla çözülür.",
        "Makale 16: strok sınırlı bir izolatörde önizleme olmamasının tam minimaks bedeli. Yer hareketi geç görüldüğünde, altında en kötü durum kontrol eforunun 1/δ gibi patladığı keskin bir strok değeri vardır. Makaledeki sürekli darbe ailesi üzerinde sabit tam olarak v²/4’tür, iki uç darbe için değerin iki katı. Önizleme olmadan ve 0,25 m strokla, tam bir rasyonel sertifika bedelin saf atalet uç çiftine göre en az %19,80 daha yüksek olduğunu gösterir. Tasarımda kullanılmayan 83 kaydedilmiş yer hareketinde 2 saniyelik bir önizleme efor oranını yaklaşık 8,6’dan yaklaşık 1,5’e düşürür; bu son değer sayısal ve koşulludur.",
        "Makale 17: tek bir tepki spektrumu altında iki doğrusal osilatörün en büyük göreli yer değiştirmesi, Radon ölçüleri üzerinde tam olarak çözülen bir minimum ölçü problemidir. Yavaş zarf limitinde iki rejimde kapalı bir biçimi vardır ve karelerin toplamının karekökü (SRSS) kuralının aşıldığı açık bir nokta içerir; eşit yarıçaplı ekstremum, limit spektral fark kuralının √2 katıdır. ASCE 7-22 §12.12.2 ve EN 1998-1 §4.4.2.7’deki binalar arası boşluk maddeleri tam da bu soruyu ele alır.",
        "Makale 08: 3B kuadratik dört yüzlü elemanlarla elastisite için tam olarak hesaplanan garantili hata sınırları. Güvenilmeyen bir çözücü Alfeld bölünmeleri üzerinde dengelenmiş gerilmeler kurar ve her denge artığı rasyonel sayılar üzerinde tam olarak sıfırdır; Lean 4’te kanıtlanmış bir denetleyici bunları kabul eder ya da reddeder. 50.400’e kadar alt dört yüzlüyü (245.889 serbestlik derecesi) 33,9 s’de yeniden oynatır ve Fichera köşesinde uyarlamalı ağ iyileştirmesi sertifikalı bağıl hata sınırını %51,39’dan %21,38’e indirdi.",
        "Makale 12: Euler burkulması hesaba katıldığında en hafif kafesler. Plastik Michell çözümünden ölçeklenerek elde edilen tasarımlar, sertifikalı uygulanabilir tasarımlardan %39,7’ye varan oranda daha ağır çıkar. Küresel optimallik dallanan Positivstellensatz ağaçlarıyla sertifikalanır ve elastik kafeslerde optimum, tasarım uzayının içinden kopuk, dejenere bir dalda yer alır.",
        "Makale 02, 09 ve 13: sönümlü bir kayma çubuğunda dinamik rijit-plastik limitin enerji minimizasyonuyla ne zaman sıra değiştirdiği; α = 0,3873 civarında bir trikritik nokta ve bu sıra değişimini bozan, indirgenmiş durağan bir temas modeli için kanıtlanmış bir ışınım boşluğu ile; buna karşılık gelen sürekli ortam kısmi diferansiyel denklem sonucu ise henüz açık (02); Mathlib’in Gauss ölçüleri üzerine kurulmuş, deterministik bir enerji bariyerinin üzerindeki göçme olasılığı için asimptotik olmayan bir sınır (09); ve tensegritelerin Connelly süperkararlılığının tam rasyonel aritmetikle denetlenmesi, gevşeyen bir kablo çifti için geri sıçrama sınırlarıyla birlikte (13)."
      ]
    },

    { "k": "h", "t": "2. hat: gerçek depremler altında ne olduğu" },
    { "k": "p", "t": "2. hattaki bir makale bir yapıdan ve mühendislerin kullandığı bir kuraldan yola çıkar. Modeller doğrusal değildir: plastik mafsallar, temas, kuru sürtünme, sallanma, ilişkisiz akış. Yer hareketleri yapay değil, kaydedilmiştir: Makale 04 ve 19, 1999 ile 2023 arasındaki 21 depremden 149 kayıt kullanır. Makale 04 ve 19 bağımsız bir çözücüye, OpenSeesPy 3.8.0’a karşı denetlenir; Makale 04’ün artımsal dinamik analizleri ise Stabileo’nun kendi doğrusal olmayan çözücüsünde, bant çarpanlara ayırma ve Woodbury güncellemeleriyle çalışır. Makale 10 ve 11 ise bunun yerine tam rasyonel sertifikalara ve göçme tanıklarına dayanır. Sınanan kurallar madde madde adlandırılır: ASCE 7-22, Eurocode 8, SRSS, Kasai’nin DDC’si, eşdeğer doğrusallaştırma, Davis indirgemesi. Bir kural başarısız olduğunda makale nerede ve ne kadar başarısız olduğunu söyler." },
    {
      "k": "table",
      "caption": "2. hat: yapı, deprem ve geoteknik mühendisliği.",
      "head": ["Makale", "Soru", "Hedef dergi"],
      "rows": [
        ["03", "Sarsıntı enerjisi sınırlı olduğunda elastikten rijide geçiş rijitlik limiti düzenli midir?", "IJSS / JMPS"],
        ["04", "Bir kesme kuvveti zarfı, çelik moment çerçevelerinde göçmenin üst katlarda yoğunlaşmasını önleyebilir mi?", "EESD / Engineering Structures"],
        ["05", "Eşdeğer doğrusallaştırma, göçme için gereken sismik enerjiyi ne zaman yanlış değerlendirir?", "EESD / Earthquake Spectra"],
        ["06", "Sallanan bir bloğu deviren en küçük Arias şiddeti nedir?", "EESD / PRSA"],
        ["07", "Sürtünmeli sarkaç izolatörünü belirli bir yer değiştirmeye götüren en küçük Arias şiddeti nedir?", "EESD / SIAP"],
        ["10", "Kuru derzli yığma için güvenli bir alt sınır sürtünme arttığında neden düşer ve bu nasıl giderilir?", "IJSS / CMAME"],
        ["11", "Zemin ve kaya için Davis’in ilişkili indirgemesi ne zaman güvensizdir?", "Computers and Geotechnics"],
        ["18", "İki eksenli akma ve diyafram burulması için enerji alt sınırları (çalışma aşamasındaki ön baskı)", "Engineering Structures"],
        ["19", "Akma asimetrisi bitişik binalar arasındaki boşluk kurallarını bozar mı?", "EESD"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Makale 04: ASCE 7-22 eşdeğer yatay kuvvet dağılımıyla boyutlandırılan idealleştirilmiş, düzlemsel, dolgusuz çelik moment çerçeveleri üst katlarında göçme eğilimindedir. Parabolik rijitlikli bir kayma sürekli ortamının modları tek dereceli Legendre polinomlarıdır; bu da üst katlar için kapalı biçimli bir büyütme verir. 4 ila 20 katlı arketiplerde, 149 kayıt ve 99.028 birincil paket Stabileo denemesiyle, OpenSeesPy’a karşı denetlenerek: modal sönümlü 8 katlı çerçevede kesme kuvvetinin yeniden dağıtılması göçmenin üst yarıda yoğunlaşmasını %73,2’den %3,4’e indirir; bunu %1,3 daha az çelikle ve %24,4 daha yüksek göçme şiddetiyle yapar. Üst kat zarfı 8 ila 20 katta belirleyici en üst kat göçmelerini ortadan kaldırır (149’da 0). 8 ve 12 katta Chao–Goel–Lee dağılımından açıkça daha iyidir; 20 katta karşılaştırma sonuçsuz kalır. Arketipler ASCE 7-22 minimum taban kesme kuvvetini içermez ve 20 katlı arketiplerin tümü stabilite katsayısı sınırını aşar; bu nedenle bunlar yönetmeliğe uygun tasarımlar değil, araştırma modelleridir.",
        "Makale 19: iki özdeş doğrusal bina hiçbir zaman çarpışmaz ve Makale 17, farklı olduklarında SRSS için güvenli bir bölge verir. Akma asimetrisi, iki binanın tepkilerinin birbirini götürmesini engeller. Makale beş tam teorem kanıtlar ve bunları dört histeretik modelle denetler: evrensel bir boşluk operatörü sınırı 2.384 kayıt–konfigürasyon çiftinde 0 ihlalle (ikinci bir çalışmada da 1.043’te 0) geçerlidir. Binalardan biri elastik, diğeri 6 dayanım azaltma katsayısıyla tasarlanmış ve her ikisinin periyodu 1,0 s olduğunda, ulaşılan tepe değerlerin SRSS’i modele bağlı olarak kayıtların %55,7 ile %63,1’inde aşılır; eşdeğer doğrusal DDC her zaman SRSS’in altında kalır ve 1.341 OpenSeesPy zaman geçmişi eğilimi doğrular.",
        "Makale 06 ve 07: olası her uyarım üzerinden, narin bir sallanan bloğu deviren ya da bir sürtünmeli sarkaç izolatörünü belirli bir yer değiştirmeye götüren, Arias şiddetiyle ölçülen en küçük yer hareketi enerjisi. Blok için infimum, geri sekme katsayısı 0 < r ≤ 1/2 olduğunda normalleştirilmiş birimlerle tam olarak 2’dir ve bu değere sonlu sürede devrilmeyle yaklaşılır; 1/2’nin üzerindeki her r için tek bir çarpma bunu geride bırakır: bir faz geçişi. İzolatör için optimal yön değiştirme sayısı, sürtünme azaldıkça birinci mertebeden geçişlerin sonsuz bir kademelenmesiyle artar; μ = 0,37315… üzerinde monoton itme optimaldir ve normalleştirilmiş sürtünme sıfıra giderken minimum 16μ/π’ye, yani eşdeğer doğrusal (Den Hartog) öngörünün iki katına yaklaşır.",
        "Makale 10 ve 11 ilişkisiz sürtünmeli limit analizini inceler. İki bloklu bir yığma ayakta standart konveks alt sınır, sürtünme 1/√2’ye ulaştığı noktada en az 0,3685 düşer; oysa daha fazla sürtünme ayağı ancak daha dayanıklı yapabilir. Nedeni, bedelsiz bölünmüş kaymaya izin veren yüksüz bir temastır; yerel bir işaret koşulu bunu ortadan kaldırır ve tam rasyonel sertifikalar uçtan uca alt sınırlar verir. Zemin ve kaya için Davis’in 1968 indirgemesi, bütün bir genleşme açısı aralığında güvensiz çıkar: yeniden üretilebilir bir blok düzeneğinde, bunlardan ikisinde gerçek göçme yükünü %9,1 ve %16,24 fazla tahmin eder; ilişkili plastisite ise %24,3 fazla tahmin eder.",
        "Makale 03 ve 05: sınırlı enerjili sarsıntı altında tabanın rijitleşmesine izin vermek tekil bir limittir: bir yer değiştirmeye ulaşmak için gereken enerji en az bir kütle oranı kadar sıçrar ve öngörülen göçme mekanizması tersine dönebilir (03). Zayıf sönüm limitinde eşdeğer doğrusallaştırma, hız üssü α olan sönümleyiciler için göçme için gereken enerjiyi tam olarak 2/(α + 1) katsayısıyla yanlış değerlendirir: Coulomb sürtünmesi ve doğrusal altı akışkan sönümleyiciler için güvenli taraftadır, yalnızca doğrusal viskoz sönümde tamdır, doğrusal üstü sürüklenme için güvensiz taraftadır (05).",
        "Makale 18 erken aşamadaki bir çalışma ön baskısıdır. Henüz iç kör denetimimizden geçmedi ve sonuçları bir taslak olarak okunmalıdır."
      ]
    },

    { "k": "h", "t": "İki hat neden bir arada" },
    { "k": "p", "t": "Simülasyon tek başına bir kuralın çalıştırılan vakalarda başarısız olduğunu gösterir. Bir teorem kuralın nerede ve ne kadar başarısız olması gerektiğini gösterir; ardından gerçek kayıtlarla yapılan simülasyon bunun uygulamada ne sıklıkla olduğunu gösterir. Hatlar bilinçli olarak eşleştirildi: Makale 17 doğrusal boşluk tablosunu kanıtlar, Makale 19 ise akmanın onu bozduğunu gösterir; Makale 05 eşdeğer doğrusallaştırmanın zayıf sönüm limitindeki çöküş yasasını kanıtlar, Makale 07 ise sürtünme sıfıra giderken sürtünmeli sarkaç minimumunun eşdeğer doğrusal değerinin iki katına yaklaştığını bulur; Makale 10 ve 11, Davis indirgemesinin ve konveks gevşetmelerin neden başarısız olduğunu kanıtlar ve başarısız olmayan sertifikalı sınırlar verir." },
    { "k": "p", "t": "Mühendislik çalışması yazılımı da besliyor. Makale 04, 48 referans vakasının 47’sinde OpenSeesPy 3.8.0 ile örtüşen Stabileo doğrusal olmayan dinamik çözücüsünde çalışıyor. Tek uyuşmazlığın kaynağı OpenSees’in kendisindeki bir hata çıktı: IMKBilin::revertToLastCommit() teğet rijitliğini geri yüklemiyor ve kontrol edilen bir çerçevede dördüncü katın en büyük göreli kat ötelemesi oranı %7,72’den %10,03’e sıçrıyor. Bunu OpenSees için bir hata raporu olarak yazdık." },
    { "k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md", "label": "OpenSees 3.8.0 IMKBilin hata raporu", "t": "Hata, nasıl yeniden üretileceği ve onu ortaya çıkaran A/B çerçeveleri:" },

    { "k": "h", "t": "Neyin kanıtlandığı, neyin kanıtlanmadığı" },
    {
      "k": "ul",
      "items": [
        "Lean kütüphaneleri seçilmiş, sabitlenmiş sonlu boyutlu önermeleri denetler: cebir, matrisler, enerji eşitsizlikleri, aralık ve rasyonel tanıklar, sonlu boyutlu ölçü teorisi. Makale 01’deki Freidlin–Wentzell kestirimleri, Makale 14’teki işaretli Poisson süreçleri ve Makale 16’daki zayıf-* kompaktlık gibi analitik ve stokastik kısımlar makalelerde elle kanıtlanır ve öyle işaretlenir.",
        "Modeller bilinçli olarak idealleştirilmiştir: osilatörler, kayma zincirleri, arketip çerçeveler, rijit bloklar. Bunlar için kanıtlanan bir sınır gerçek bir bina için tasarım değeri değildir ve buradaki hiçbir şey bir yönetmelik kontrolünün yerini tutmaz.",
        "Makale 04’ün doğrusal olmayan dinamik çözücüsü #2740 numaralı birleştirme isteğinde ve henüz ana dalda değil. Uygulama bu analizleri çalıştırmıyor.",
        "Makale 18 bir çalışma ön baskısıdır ve hedef dergiler yalnızca hedeftir."
      ]
    },

    { "k": "h", "t": "Nerede bulunur" },
    { "k": "p", "t": "Her makalenin kendi Zenodo kaydı var: makale metni, varsa ek dosya, bir yapıt arşivi ve SHA-256 sağlama toplamları. Tam arşiv, eksiksiz herkese açık anlık görüntüdür: makaleler ve kaynakları, Lean kütüphaneleri ve doğrulama betikleri. GitHub’daki Stabileo deposu, sürümün bir yansısını kamuya açık olmayan iç dosyalar hariç research/papers altında barındırıyor ve 19 makale stabileo.com/research adresindeki katalogda “Önerildi” olarak listeleniyor: orada kaynak olarak gösteriliyorlar ve hiçbiri henüz çalıştırılabilir bir sayfa değil. DOI listesi ve yayımlanan her dosyanın özetini içeren bir dosya listesi OpenTimestamps ile zaman damgası aldı; bunları Bitcoin’e sabitleyen dört bağımsız, herkese açık takvime gönderildi." },
    {
      "k": "table",
      "caption": "v8.3.0 sürümünün 20 Zenodo kaydı. Her DOI doi.org üzerinden çözümlenir.",
      "head": ["Makale", "Hat", "DOI"],
      "rows": [
        ["Tam arşiv", "Her ikisi", "10.5281/zenodo.24876554"],
        ["01", "Matematik", "10.5281/zenodo.24876304"],
        ["02", "Matematik", "10.5281/zenodo.24876314"],
        ["03", "Mühendislik", "10.5281/zenodo.24876316"],
        ["04", "Mühendislik", "10.5281/zenodo.24876324"],
        ["05", "Mühendislik", "10.5281/zenodo.24876333"],
        ["06", "Mühendislik", "10.5281/zenodo.24876337"],
        ["07", "Mühendislik", "10.5281/zenodo.24876341"],
        ["08", "Matematik", "10.5281/zenodo.24876344"],
        ["09", "Matematik", "10.5281/zenodo.24876348"],
        ["10", "Mühendislik", "10.5281/zenodo.24876353"],
        ["11", "Mühendislik", "10.5281/zenodo.24876355"],
        ["12", "Matematik", "10.5281/zenodo.24876358"],
        ["13", "Matematik", "10.5281/zenodo.24876360"],
        ["14", "Matematik", "10.5281/zenodo.24876362"],
        ["15", "Matematik", "10.5281/zenodo.24876365"],
        ["16", "Matematik", "10.5281/zenodo.24876369"],
        ["17", "Matematik", "10.5281/zenodo.24876375"],
        ["18", "Mühendislik", "10.5281/zenodo.24876377"],
        ["19", "Mühendislik", "10.5281/zenodo.24876385"]
      ]
    },
    { "k": "ext", "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers", "label": "lambdaclass/stabileo/research/papers", "t": "Stabileo deposundaki sürüm, Lean kütüphaneleri ve doğrulayıcılarla birlikte:" },
    { "k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md", "label": "Zaman damgaları nasıl doğrulanır", "t": "OpenTimestamps ispatlarını Bitcoin’e karşı kendiniz denetleyin:" },
    { "k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "Stabileo Research sayfası, “Yapı mühendisliğinde araştırma”; “Araştırmadır, tasarım aracı değildir” notu ve yük yoluyla gösterilen ilk çalıştırılabilir girdi, Lee çerçevesi (1968).", "caption": "stabileo.com/research: 19 makalenin kataloğa katıldığı yer." },
    { "k": "link", "slug": "research-tools-and-checking-our-tests", "t": "Stabileo Research çalıştırdığı makaleleri ve kendi testlerini nasıl denetliyor:" }
  ]
};

export default body;
