import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Dünyanın dört bir yanından yönetmelikler, onları kullananlarla doğrulanıyor",
  "excerpt": "Stabileo’nun başka ülkelerde hesap yapabilmesi için her ülkenin yönetmeliği gerekiyor. Onları nasıl eklediğimizi, her değeri nasıl doğruladığımızı ve son doğrulamayı neden her ülkedeki kürsülerin ve mühendislerin yapmasını istediğimizi anlatıyoruz.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo yükleri üretir ve tasarım kontrollerini projenin yönetmeliğiyle yapar. Bugün bu yönetmelik CIRSOC: sabit ve hareketli yükler, rüzgâr, kar, deprem ve sıcaklık etkileri ile CIRSOC 201 ve 301’e göre boyutlandırma. Meksika’daki, Türkiye’deki ya da Endonezya’daki bir mühendisin de onu aynı şekilde kullanabilmesi için kendi yönetmeliği gerekiyor; biz de bunun üzerinde çalışıyoruz."
    },
    {
      "k": "h",
      "t": "Yönetmeliklerin çoğunun bir ana yönetmeliği var"
    },
    {
      "k": "p",
      "t": "Kod yazmadan önce her ülkede hangi yönetmeliğin yürürlükte olduğunu ve nereden geldiğini araştırdık. Çoğu birkaç ana yönetmelikten türetilmiştir: yükler için ASCE 7, betonarme için ACI 318, çelik için AISC 360 ve Eurokodlar. CIRSOC 201-2025 ACI 318-19’u, CIRSOC 101 ve 102 ASCE 7-22’yi, CIRSOC 301 de AISC 360’ı izler."
    },
    {
      "k": "p",
      "t": "Bu, işin sırasını belirliyor. Motor ana yönetmeliği çözebildiğinde, türetilmiş her yönetmelik büyük ölçüde bir veri profilidir: farklılaşan katsayılar, tablolar ve yöntemler. Bir yönetmeliğin sessiz kaldığı yerde program ana yönetmelikten tamamlar ve her değerin nereden geldiğini belirtir."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Solda beş ana yönetmelik (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990–1998 ve EN 1992-1-1), her birinin sağında ondan türetilen ulusal yönetmelikler ve ülke kodları; aralarında Arjantin’in CIRSOC yönetmelikleri de var.",
      "caption": "Bazı ulusal yönetmelikler ve tamamen ya da kısmen türedikleri ana yönetmelik. Arjantin’inkiler mavi."
    },
    {
      "k": "h",
      "t": "Her değer maddesi ve üç kaynakla"
    },
    {
      "k": "p",
      "t": "Stabileo’nun kullandığı her katsayı geldiği maddeyi taşır ve biri resmî metin ya da onu yürürlüğe koyan hukuki düzenleme olmak üzere üç kaynakta doğrulanır. Her formülün metinden yazılmış, adında madde numarası geçen bir testi vardır. İki kaynak uyuşmadığında, fark çözülene kadar değer geçici olarak işaretli kalır."
    },
    {
      "k": "p",
      "t": "Bu inceleme beklemediğimiz şeyler ortaya çıkardı. CIRSOC 101, 102, 201 ve 301’in 2005 baskıları INTI’nin sitesinden ücretsiz indirilebiliyor. Başka ülkelerin birçok yönetmeliği de son iki yılda yeni baskıya geçti; örneğin Şili’nin rüzgâr yönetmeliği (NCh 432:2025) ya da 2026’da ASCE 7-22’yi izlemeye başlayan Dominik Cumhuriyeti yönetmeliği."
    },
    {
      "k": "h",
      "t": "Neredeyiz"
    },
    {
      "k": "table",
      "caption": "Her ailenin yönetmelikleri ve durumları.",
      "head": [
        "Aile",
        "Yönetmelikler",
        "Durum"
      ],
      "rows": [
        [
          "Arjantin",
          "CIRSOC 101, 102, 104, 201 ve 301, INPRES-CIRSOC 103",
          "Bugün Stabileo’da"
        ],
        [
          "Amerika Birleşik Devletleri",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "Geliştiriliyor"
        ],
        [
          "Avrupa ve Birleşik Krallık",
          "EN 1990, 1991, 1992, 1993 ve 1998, Birleşik Krallık ulusal ekleriyle",
          "Geliştiriliyor"
        ],
        [
          "Türkiye",
          "TS 500, TS 498, TBDY 2018",
          "Geliştiriliyor"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Ayrıca Latin Amerika’nın geri kalanında, Asya’da, Orta Doğu’da, Afrika’da, Kanada’da ve Okyanusya’da neyin geçerli olduğunu belgeledik: hangi yönetmelik yürürlükte, hangi ana yönetmelikten geliyor ve uygulamak için ne eksik. Geliştirilen yönetmelikler, CIRSOC ile aynı testleri geçtikçe Stabileo’ya ekleniyor."
    },
    {
      "k": "h",
      "t": "Doğrulamayı başkaları yapmalı"
    },
    {
      "k": "p",
      "t": "Bir yönetmeliğin doğru uygulandığını, onu yazmamış biri onaylamalı. Bu yüzden tüm yönetmelikler için aynı referans vaka setini hazırladık: bir ofis katı, alçak bir binaya rüzgâr, bir çatıya kar, depreme maruz üç katlı betonarme bir çerçeve, betonarme bir kiriş ve kolon, çelik çubuklar ve iki birleşim."
    },
    {
      "k": "p",
      "t": "Bir vaka, farklı kurumlardan iki katkıcı onu yeniden ürettiğinde doğrulanmış sayılır. Bir katsayı ya da tablo değeri tam olarak tutmalı; geri kalanı için toleranslar tablodakilerdir. Fark daha büyükse toleransı genişletmek yerine nedenini veride, formülde, örnekte ya da yönetmelik metninde ararız."
    },
    {
      "k": "table",
      "caption": "Bir vakanın doğrulanmış sayılması için toleranslar.",
      "head": [
        "Büyüklük",
        "Tolerans, %"
      ],
      "rows": [
        [
          "Bir yük, bir iç kuvvet ya da bir dayanım",
          "0,5"
        ],
        [
          "Tüm yapıya ait bir sonuç",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "En çok, ülkelerinin yönetmeliğini öğreten üniversite kürsülerini arıyoruz; çünkü çözülmüş örnekleri ve hesapları tekrarlayabilecek öğrencileri var. Ayrıca onu her gün kullanan mühendislik bürolarını ve onu yazan kurumları. Her katkı, kaynak olarak kurumun adıyla vakanın testine kaydedilir."
    },
    {
      "k": "p",
      "t": "Bu yönetmeliklerden biriyle ders veriyor ya da hesap yapıyorsanız ve katılmak isterseniz, bize yazın."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Çözücünün sonuçlarını nasıl kontrol ediyoruz:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "CIRSOC 201 ile çözülmüş bir kontrol örneği:"
    }
  ]
};

export default body;
