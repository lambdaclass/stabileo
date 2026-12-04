import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: mimari plandan taşıyıcı sistem modeline",
  "excerpt": "2027 başında gelecek yapay zekâ asistanına bir ön bakış: mimari planı DXF olarak verirsiniz, betonarme taşıyıcı sistemi önerir; siz de aynı programda inceler, değiştirir ve hesaplarsınız.",
  "blocks": [
    {
      "k": "p",
      "t": "Betonarme bir binayı modellemek neredeyse her zaman aynı şekilde başlar: mimari planı yüklemek, kolonların yerini belirlemek, onları kirişlerle bağlamak, döşemeleri kapatmak, merdiveni ve asansörü yerleştirmek ve ancak ondan sonra hesaplamak. En uzun süren ve en az hesap kararı içeren adım budur; Stabileo AI’dan istediğimiz de bu."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Stabileo PRO ekran kaydı: Stabileo AI açılıyor, bir konut bloğunun DXF planı yükleniyor, yapay zekâ plan üzerinde betonarme taşıyıcı sistemi öneriyor, öneri uygulanıyor, katlara göre kesit görünümünde kontrol ediliyor ve döşeme momentleri renkli olarak hesaplanıyor.",
      "caption": "Zemin kat ve üç normal kattan oluşan bir konut bloğu üzerinde tüm akış. Yapay zekânın yanıtı önceden hazırlanmıştır; geri kalan her şey uygulamanın kendisidir."
    },
    {
      "k": "h",
      "t": "Nasıl çalışıyor"
    },
    {
      "k": "ol",
      "items": [
        "Stabileo PRO’yu açar ve Stabileo AI’yı etkinleştirirsiniz.",
        "Mimari planı DXF olarak yüklersiniz. Plan, metre cinsinden okunarak modelin altında şablon olur.",
        "Yapay zekâ planı okur ve taşıyıcı sistemi önerir: bir kolon ızgarası, kolondan kolona kirişler, her açıklık için bir döşeme, merdiven ve asansör.",
        "Öneriyi plan üzerinde incelersiniz. Olduğu gibi kullanır ya da her zamanki araçlarla değiştirirsiniz.",
        "Hesaplarsınız. Sonuçlar, Stabileo’nun geri kalanının kullandığı motordan gelir."
      ]
    },
    {
      "k": "p",
      "t": "Yapay zekâ, modelle birlikte planı nasıl yorumladığını da açıklar. Videoda örneğin planda asansör yok: yapay zekâ ortak koridorun yanına bir asansör yerleştiriyor, bunu yanıtında belirtiyor ve mimarın başka bir yer öngörmesi hâlinde taşınmasını öneriyor."
    },
    {
      "k": "table",
      "caption": "Yapay zekânın videodaki konut bloğu için önerdikleri.",
      "head": [
        "Eleman",
        "Adet"
      ],
      "rows": [
        [
          "Kolonlar",
          "40"
        ],
        [
          "Kirişler",
          "96"
        ],
        [
          "Döşemeler",
          "142"
        ],
        [
          "Yığma duvarlar",
          "16"
        ],
        [
          "Merdivenler",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Yapay zekâ önerir, çözücü karar verir"
    },
    {
      "k": "p",
      "t": "Yapay zekâ yalnızca modeli kurar: iç kuvvet hesaplamaz, kesit kontrolü yapmaz. Önerdikleri modelde tek tek incelenebilen sıradan kolonlar, kirişler ve döşemeler olarak kalır; hesabı ise yayımlanmış çözümlerle ve binlerce otomatik testle karşılaştırdığımız her zamanki motor yapar. Karar vermeye ve imzalamaya mühendis devam eder."
    },
    {
      "k": "h",
      "t": "Bugün neredeyiz"
    },
    {
      "k": "p",
      "t": "Stabileo AI geliştirme aşamasında ve 2027 başında ücretli bir hizmet olarak gelecek; hesap ücretsiz kalıyor. Onu farklı binaların gerçek planlarıyla deniyoruz: konutlar, ofisler, evler ve bir kilise."
    },
    {
      "k": "p",
      "t": "Videoda yapay zekânın yanıtı, özellik henüz yayımlanmadığı için aynı plan üzerinde önceden hazırlandı. Geri kalan her şey uygulamanın kendisi: DXF’in yüklenmesi, şablon, plan üzerindeki taslak, döşemelerin ağ örülmesi ve hesap."
    },
    {
      "k": "p",
      "t": "DXF’in yanı sıra taşıyıcı sistemi kat planı görsellerinden ve bir sohbetten kurmayı da deniyoruz. Çıkmadan önce denemek isterseniz bize yazın."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Arkasındaki fikir, Arjantin Yapı Mühendisliği Günleri’nde sunuldu:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Bir yapay zekâ ajanı neden hesap yapmamalı, çözülmüş bir örnekle:"
    }
  ]
};

export default body;
