import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Zaten kullandığınız programlarla çalışan açık kaynak",
  "excerpt": "Stabileo artık SAP2000, ETABS, STAAD.Pro, Revit, Tekla ve IDEA StatiCa modellerini açıyor ve dosyayla ya da canlı olarak geri gönderiyor. Açık kaynaklı bir programın neden ticari yazılımlarla konuşması gerektiği ve bunun bir büro için neyi değiştirdiği.",
  "blocks": [
    {
      "k": "p",
      "t": "Bir yapı bürosu nadiren tek bir programla çalışır. Bina bir programda modellenir, birleşimler başka bir programda tasarlanır, çizimler üçüncüsünden çıkar ve denetçi çoğu zaman dördüncüsüyle kontrol eder. Diğerleriyle konuşamayan yeni bir araç, elle güncel tutulacak bir model kopyası daha ekler ve hatalar bu kopyadan girer."
    },
    {
      "k": "p",
      "t": "Bu yüzden ücretsiz ve açık kaynaklı Stabileo artık büroların her gün kullandığı programlarla model alışverişi yapıyor: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures ve IDEA StatiCa, geri kalanı için de SAF ve IFC. Bir model gelir, Stabileo’da çözülür ve kontrol edilir, kesitleri ve uç kuvvetleriyle birlikte geri döner."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, Proje paneli, 3B görünümde çözülmüş bir çelik hangar. Bağlantılar kartı STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures ve IDEA StatiCa’yı listeler; başka bir programdan model açma, başka bir program için model dışa aktarma, canlı bağlanma ve ikinci görüş alma düğmeleri vardır.",
      "caption": "PRO › Proje içindeki Bağlantılar kartı: dosyayla, canlı ya da sonuçlar için ikinci görüş olarak."
    },
    {
      "k": "h",
      "t": "Açık ve bağlantılı"
    },
    {
      "k": "p",
      "t": "Stabileo açık kaynaklı olduğu için çözücüsünün neyi nasıl hesapladığını herkes okuyabilir: hepsi kodda ve testlerde. Onu kapalı programlarla bağlamak, bunu günlük işte yararlı kılan şeydir. Bir büro, satır satır okuyabileceği ikinci bir hesap için tüm çalışma düzenini yeni bir programa taşımak zorunda kalmaz."
    },
    {
      "k": "h",
      "t": "Aynı model için ikinci bir görüş"
    },
    {
      "k": "p",
      "t": "En doğrudan kullanım ikinci görüştür. SAP2000 ya da ETABS’ten gelen bir model Stabileo’da yeniden çözülür; mesnet tepkileri, yer değiştirmeleri, iç kuvvetleri, periyotları ve kat ötelemeleri satır satır o programın kendi sonuçlarıyla karşılaştırılır. Denediğimiz tutarlı her herkese açık SAP2000 dışa aktarımı %0,3 içinde uyuşuyor. İkisinin ayrıldığı yerde satır, düğüme ya da elemana götürür."
    },
    {
      "k": "table",
      "caption": "Gerçek verilerle kontrol edildi",
      "head": [
        "Ne",
        "Değer"
      ],
      "rows": [
        [
          "Bentley’in yayımladığı STAAD.Pro örnekleri, kontrol edildi",
          "7"
        ],
        [
          "Bu örneklerde en büyük mesnet tepkisi farkı (%)",
          "1"
        ],
        [
          "Tutarlı herkese açık SAP2000 dışa aktarımlarında en büyük fark (%)",
          "0,3"
        ],
        [
          "İkinci görüşün uyuşuyor sayıldığı sınır (%)",
          "2"
        ],
        [
          "İkinci görüşün yakın sayıldığı sınır (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Dosyayla ya da canlı"
    },
    {
      "k": "p",
      "t": "Her alışveriş SI birimlerinde tek bir modelden geçer ve aktarılamayan her şey bir şey değiştirilmeden önce listelenir. Programlarınızın yanında çalışan küçük bir Windows programı olan Stabileo Connect ile bağlantı canlıdır: bir güncelleme yalnızca kabul ettiğiniz değişiklikleri tek bir geri alma adımında getirir."
    },
    {
      "k": "p",
      "t": "Entegrasyonlar beta aşamasında ve her birini gerçek programlarla doğrularken ücretsiz."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Tüm programlar, her bağlantının nasıl çalıştığı ve planlananlar:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Çözücünün sonuçlarını nasıl kontrol ediyoruz:"
    }
  ]
};

export default body;
