import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo’nun 19 araştırma makalesi, tek tek açıklandı",
  "excerpt": "Yapı mekaniği üzerine 19 makale yayımladık: 500 sayfayı aşan, Lean 4 ispatlarıyla, kayıtlı 149 depremle ve bir örnekte Stabileo motoruyla doğrulanmış çalışmalar. Burada her biri birkaç kelimeyle ve tam makalenin bağlantısıyla yer alıyor.",
  "blocks": [
    {
      "k": "p",
      "t": "5 Aralık’ta, Buenos Aires Üniversitesi Mühendislik Fakültesi’nden ve Stabileo’dan Federico Carrone, Bautista Chesta ve Diego Kingston’ın üzerinde çalıştığı 19 makaleyi yayımladık. CC BY 4.0 lisansıyla açık erişimdeler ve her birinin, yeniden üretmek için gereken PDF, kod ve verileri içeren kendi Zenodo kaydı var. Bu yazıda her okur ilgisini çekeni bulabilsin diye onları tek tek, birkaç kelimeyle tanıtıyoruz."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "01’den 19’a kadar numaralı, iki sıra hâlinde on dokuz kart; her birinde makalesinin ana şekli var, 04 numaralı kart kırmızıyla vurgulanmış.",
      "caption": "Her biri ana şekliyle 19 makale. 04 numaralı makale Stabileo çözücüsü üzerinde çalıştırıldı."
    },
    {
      "k": "h",
      "t": "Ne kadar kapsamlılar"
    },
    {
      "k": "p",
      "t": "19 makale toplamda 441 sayfa makale metni ve 79 sayfa ek içeriyor. En uzunu, rastgele sarsıntı altında çerçevelerin göçmesi üzerine olanı, 88 sayfa; en kısaları 6 sayfa. Her biri yapı mühendisliğinden somut bir soruyu alıp ispatlanabilen ve yeniden çalıştırılabilen bir cevaba götürüyor."
    },
    {
      "k": "h",
      "t": "Onları nasıl doğruladık"
    },
    {
      "k": "p",
      "t": "Matematiksel doğrulama. 19 makalenin 15’inin kendi Lean 4 kütüphanesi var. Lean, bilgisayarın bir ispatın her adımını denetlediği bir dil. Toplam 18 kütüphane ve 62.000’den fazla satır var ve hiçbiri ispatsız adım bırakmıyor (sıfır sorry). Biçimselleştirilmemiş kısımlar makale metninde elle ispatlanıyor ve her makale hangi kısmın hangisi olduğunu belirtiyor."
    },
    {
      "k": "p",
      "t": "Sayısal doğrulama. Sonuçlar bağımsız betiklerle yeniden hesaplanıyor, bazı durumlarda 80 basamağa kadar aralık aritmetiğiyle. Deprem çalışmalarının çoğu, 1999 ile 2023 arasında meydana gelen 21 depremden kaydedilmiş 149 yer hareketini kullanıyor. 04 ve 19 numaralı makaleler ayrıca araştırmada yaygın olarak kullanılan bağımsız bir deprem analizi programı olan OpenSees ile karşılaştırılıyor."
    },
    {
      "k": "p",
      "t": "Stabileo motoruyla. 04 numaralı makale Stabileo çözücüsü üzerinde 99.028 doğrusal olmayan dinamik analiz çalıştırdı. Bu çözücü 48 kontrol örneğinin 47’sinde OpenSees ile örtüştü; tek fark OpenSees’in kendisindeki bir hata çıktı ve bunu bildirdik. Çözücü artık Stabileo motorunun bir parçası."
    },
    {
      "k": "table",
      "caption": "Sayılarla 19 makale.",
      "head": [
        "Kalem",
        "Sayı"
      ],
      "rows": [
        [
          "Makaleler",
          "19"
        ],
        [
          "Makale metni sayfaları",
          "441"
        ],
        [
          "Ek sayfaları",
          "79"
        ],
        [
          "Lean 4 kütüphaneleri",
          "18"
        ],
        [
          "Kaydedilmiş yer hareketleri",
          "149"
        ],
        [
          "Geldikleri depremler",
          "21"
        ],
        [
          "Stabileo çözücüsünde doğrusal olmayan analizler (makale 04)",
          "99.028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Bunlar ön baskılardır: henüz bir derginin hakem değerlendirmesinden geçmediler. Her makale hedeflediği dergiyi belirtiyor."
    },
    {
      "k": "h",
      "t": "19 makale, tek tek"
    },
    {
      "k": "p",
      "t": "Her biri birkaç kelimeyle. Bağlantı, stabileo.com’daki sayfasına gidiyor; orada tam açıklama, ana şekil ve makalenin PDF’i var. 14’ünde ayrıca sonucu tarayıcıda denemek için bir simülatör bulunuyor."
    },
    {
      "k": "h",
      "t": "Deprem ve çerçevelerin göçmesi"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "İlk akma, göçmenin saatini kurar",
      "t": "Ağır düşey yük taşıyan bir çerçevenin, sünekliğe atfettiğimizden daha az yedeği vardır: zayıf ve uzun bir sarsıntı altında göçme, ilk akmayla aynı zaman ölçeğinde gelir."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "Tamamen rijit bir taban, sarsıntı altında güvenli bir basitleştirme değildir",
      "t": "Bir çerçevenin tabanını tamamen rijit kabul etmek her zaman güvenli tarafta kalmaz: göçmeye ulaşmak için gereken enerjiyi değiştirir ve öngörülen mekanizmayı tersine bile çevirebilir."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Çelik çerçevelerin üstten göçmesini önlemek",
      "t": "ASCE 7-22 kuvvet dağılımıyla tasarlanan çelik moment çerçeveler üst katlarda göçme eğilimindedir. Kesme kuvvetini kapalı biçimli bir zarfla yeniden dağıtınca üst yarıdaki göçmeler %73,2’den %3,4’e iner, üstelik %1,3 daha az çelikle."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Eşdeğer doğrusallaştırma deprem enerjisini ne zaman ve hangi yönde yanlış hesaplar",
      "t": "Doğrusal olmayan bir sönümleyiciyi, alışılageldiği gibi eşdeğer doğrusal biriyle değiştirmek tam bir çarpan kadar yanılır: sürtünmede güvenli tarafta, süper-doğrusal sönümleyicilerde güvensiz tarafta."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Enerji bariyerinin üstünde göçme riski için ispatlanabilir bir tavan",
      "t": "Belli bir deprem enerjisinin altında bir yapı göçemez. Bu eşiğin üstünde makale göçme riskini sınırlar ve alışılmış kırılganlık eğrilerinin onu yanlış yere koyduğunu gösterir."
    },
    {
      "k": "h",
      "t": "Komşu binalar ve burulma"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "Aynı tasarım spektrumu altında iki bina birbirinden ne kadar uzaklaşabilir",
      "t": "Aynı zeminle sarsılan iki komşu binanın birbirinden ne kadar uzaklaşabileceğini tam olarak hesaplar ve ASCE 7-22 ile Eurocode 8’in deprem derzi için SRSS kuralının nerede yetersiz kaldığını gösterir."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Aynı periyoda sahip binalar neden yine de çarpışabilir",
      "t": "Yan yana iki aynı bina birlikte hareket eder. Ama biri akıp diğeri akmazsa, incelenen örnekte aralarındaki ayrılma, kaydedilmiş 149 depremin yarısından fazlasında SRSS kuralını aşar."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "İki yönlü sarsıntı ve kat burulması: erken bir çalışma taslağı",
      "t": "İki yönde birden akan ya da planda dönen binaları göçmeye götürmek için gereken deprem enerjisini sınırlar. Henüz iç denetimimizden geçmemiş erken bir taslaktır."
    },
    {
      "k": "h",
      "t": "Sismik izolasyon ve sallanan bloklar"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "İleri geri sallanmanın tek bir itmeyi geçtiği durum",
      "t": "Tabanı üzerinde sallanan bir bloğu en az enerjiyle deviren yer hareketini arar. Her çarpma hızının en az yarısını alıyorsa tek bir itme yeter; almıyorsa tekrarlanan sallanmalar onu çok daha azıyla devirir."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "Eşdeğer sönümün göremediği iki çarpanı",
      "t": "Sürtünmeli sarkaç izolatöründe, eşdeğer sönümle yapılan alışılmış tahmin, onu sınır yer değiştirmesine götürmek için gerçekten gereken deprem enerjisinin yaklaşık yarısını verir."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Bir izolatörün depremi geç görmesinin bedeli",
      "t": "Depremi önceden göremeyen aktif bir sismik izolatör çok daha sert frenlemek zorundadır ve kısa da olsa bir gecikmeyle, altında duvara çarpmanın kaçınılmaz olduğu bir derz genişliği ortaya çıkar."
    },
    {
      "k": "h",
      "t": "Plastisite, sürtünme ve zeminler"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Bir çubuğu en kötü sarsıntısını aramadan önce mi sonra mı rijit yapmak önemli mi?",
      "t": "Bir çubuğu, ona en çok zarar veren sarsıntıyı aramadan önce ya da sonra rijit-plastik kabul etmenin fark edip etmediğini sorar. İkisinin ne zaman örtüştüğünü ispatlar ve onları ayıran bir mekanizma bulur."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Daha fazla sürtünme güvenli bir sınırı düşürdüğünde",
      "t": "Kuru taş ayaklarda yaygın bir yöntem, sürtünme arttıkça düşen güvenli bir göçme yükü verir; bu fiziksel olarak imkânsızdır. Makale nedenini bulur ve kesin sertifikalarla düzeltir."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Güvenilen bir zemin kestirmesinin güvensizleştiği durum",
      "t": "Zemin ve kayaları doğrulamak için yaygın kullanılan Davis (1968) azaltmasının güvenli tarafta kaldığı varsayılır. İki bloklu bir şevde göçme yükünü %16,24 fazla tahmin edebilir."
    },
    {
      "k": "h",
      "t": "Sonlu elemanlar, kafes kirişler ve kablolar"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Çözücüye güvenmenizi istemeyen bir sonlu eleman hata sınırı",
      "t": "Bir 3B sonlu eleman modelinin hata sınırını, onu çözen programa güvenmeye gerek kalmadan garanti eder: Lean’de doğruluğu ispatlanmış bir denetleyici sonucu kabul ya da reddeder."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "Çubuklar burkulabildiğinde en hafif kafes, sertifikasıyla",
      "t": "Çubuklar burkulabildiğinde klasik Michell düzeni artık en hafif kafes değildir. Makale optimumu bulur ve Lean’de ispatlanmış bir denetleyiciyle sertifikalandırır."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Bir tensegritenin kararlılığını kesin olarak ispatlamak ve kablolarının geri tepmesini sınırlamak",
      "t": "Bir tensegrite yalnızca kablolarındaki ön germe sayesinde rijit kalır ve bir yuvarlama hatası onu kararlı olmadığı hâlde kararlı ilan edebilir. Makale bunu kesin aritmetikle doğrular ve bir kablo gevşediğinde geri tepmeyi sınırlar."
    },
    {
      "k": "h",
      "t": "Burkulma ve izleme"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Dağınık mesnetler üzerindeki bir kiriş nerede burkulur",
      "t": "Rastgele boşluklu mesnetler üzerindeki uzun bir kiriş, her boşluk komşularının rijitliğine göre düzeltildikten sonra en uzun boşlukta burkulur. Yalnızca düzeltilmemiş en uzun boşluğa bakmak yanlış yeri gösterebilir."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Titreşim deneyleri bir binanın dayanımı hakkında neyi ispatlayabilir",
      "t": "Bir binanın tüm doğal frekanslarını ölçmek, göçmeden önce ne kadar yük taşıdığını bilmeye yetmez. Makale hangi titreşim ölçümlerinin bunu sertifikalandırdığını, kaç sensörün nerede gerektiğini ispatlar."
    },
    {
      "k": "h",
      "t": "Her şey nerede"
    },
    {
      "k": "p",
      "t": "Stabileo’nun araştırma bölümünde 19 makalenin hepsi DOI’leri ve çalışma hattına göre bir filtreyle bir arada. Lean kütüphaneleri ve doğrulama betikleriyle tam arşiv Zenodo’da ve Stabileo deposunda. Bazı sonuçlar programa tasarımcılar için yeni kontroller olarak gelecek."
    },
    {
      "k": "research",
      "label": "Stabileo’nun özgün araştırmaları",
      "t": "Araştırma bölümündeki 19 makale:"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "Makalelerin şekilleriyle ayrıntılı sonuçlar:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Kaynaklar, Lean ispatları ve denetleyiciler:"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Yayımlanmış makaleleri araştırma bölümünde nasıl yeniden üretiyoruz:"
    }
  ]
};

export default body;
