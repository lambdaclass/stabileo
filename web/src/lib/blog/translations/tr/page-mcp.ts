import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Yapay zekâ asistanınızda Stabileo",
  metaTitle: "Stabileo MCP: Claude, Codex ve Cursor içinde yapısal analiz",
  description: "Claude, Codex veya Cursor’dan bir çerçeve, döşeme ya da hangar isteyin. Stabileo’nun açık çözücüsü bilgisayarınızda hesaplar ve diyagramları sohbette çizer.",
  eyebrow: "Stabileo MCP · beta",
  lead: "Bir yapıyı, bir meslektaşınıza anlatır gibi tarif edin. Asistanınız modeli kurar, Stabileo’nun çözücüsü onu bilgisayarınızda hesaplar ve diyagramlar sohbete geri gelir. Bir bağlantı aynı modeli Stabileo’da açar; üzerinde çalışmaya oradan devam edersiniz.",
  action: {
    label: "Kurun",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Şöyle sorun",
    },
    {
      k: "p",
      t: "Günlük işten dört soru ve Stabileo’nun her biri için verdiği değerler. Soruda belirtilmeyenleri, örneğin çelik sınıfını veya çaprazları, asistanınız belirler ve size söyler. Sizin değerleriniz biraz farklı olabilir.",
    },
    {
      k: "ask",
      t: "20 m açıklıklı, 30 m uzunluğunda ve 7 m yüksekliğinde bir çelik hangar: HEB 240 kolonlar, IPE 200 başlıklar ve UPN 140 aşıklar. Çatıda 0,3 kN/m² ölü ve 0,5 kN/m² hareketli yük. 1.2D + 1.6L ile birleştir ve eksenel kuvvetleri göster.",
      answer: "Kafes kirişleri, kolonları, aşıkları ve çaprazlarıyla 353 çubuklu bir model, hesaplanmış ve sohbette çizilmiş olarak.",
      figures: [
        ["20,7 t", "çelik"],
        ["−279,7 kN", "en büyük eksenel kuvvet, bir üst başlıkta"],
        ["51,7 mm", "1.2D + 1.6L altında en büyük düşey yer değiştirme"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Hangarın eksenel kuvvet diyagramı, Stabileo’nun sohbet içinde açtığı görünümde",
      },
    },
    {
      k: "ask",
      t: "6 m açıklıklı ve 4 m yüksekliğinde bir çerçeve, ankastre HEB 200 kolonlar ve IPE 300 kiriş, kirişte 15 kN/m ölü yük ve tepede 10 kN rüzgâr. 1.2D + 1.6W için başka bir program 58,5 kN ve 52 kN düşey mesnet tepkisi, sağ tabanda da 36,3 kN·m veriyor. Katılıyor musun?",
      answer: "Her değer, değerlendirmede kullanılan toleransla birlikte kendi yargısını alır.",
      figures: [
        ["58,5 kN", "uyuşuyor: Stabileo 58,55 kN veriyor"],
        ["36,3 kN·m", "aynı büyüklük, ters işaret: işaret kabulü kontrol edilmeli"],
        ["52 kN", "farklı: Stabileo 49,4 kN veriyor"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Çerçevenin 1.2D + 1.6W altındaki eğilme momenti diyagramı, Stabileo’nun sohbet içinde açtığı görünümde",
      },
    },
    {
      k: "ask",
      t: "HEB 100 başlıklı, 24 m açıklıklı paralel başlıklı bir kafes kiriş; öz ağırlığına ek olarak, yarısı her başlıkta olmak üzere 4 kN/m taşıyor. 1,2 ile 2,8 m arasındaki yükseklikleri karşılaştır. Sehimi L/500’ün altında tutan en küçük yükseklik hangisi?",
      answer: "Beş seçeneği hesaplar, her birinin sehimini ve çelik ağırlığını karşılaştırır ve 1,6 m yanıtını verir: sınır 48 mm’dir.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "30 × 40 cm kirişlere oturan, 16 cm kalınlığında, 6 × 5 m bir döşeme; 1 × 2 m merdiven boşluğu ve öz ağırlığa ek 5 kN/m² yük var. Sehim ne kadar ve boşluğun yanındaki momente ne oluyor?",
      answer: "Ağ yarıya indirildiğinde sehim değişmez; boşluğun köşesindeki moment ise her sonlu eleman modelinde olduğu gibi büyümeyi sürdürür. Stabileo bunu bildirir: boyutlandırmada bir şerit boyunca ortalamayı kullanın, tepe değeri bir yana bırakın.",
      figures: [
        ["4,8 mm", "sehim, 25 cm ağda da 12,5 cm ağda da"],
        ["11,4 kN·m/m", "boşluktan uzakta açıklık momenti"],
        ["16,6 → 20,0 kN·m/m", "köşedeki moment, bir ağdan ötekine"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Döşemedeki eğilme momentinin renk haritası, tepe değeri boşluğun bir köşesinde",
      },
    },
    {
      k: "h",
      t: "Kurulum",
      id: "install",
    },
    {
      k: "p",
      t: "Beta süresince ücretsizdir, ticari kullanım da dahil. Stabileo hesabı ya da yapay zekâ anahtarı gerekmez. Claude Desktop gereken her şeyi içerir; diğer asistanlar Node.js 20 veya üstünü ister.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Uzantıyı indirin.",
          "Dosyayı açın. Bir şey olmazsa dosyayı Claude Desktop’ta Settings › Extensions üzerine sürükleyin.",
          "Modelleriniz için klasörü seçin ve onaylayın.",
        ],
        download: "Claude Desktop için indir",
        terminal: "Bunu bir terminale yapıştırın:",
        cursor: "Cursor’a ekle",
        file: "Ya da bunu ~/.cursor/mcp.json dosyasına ekleyin:",
        copy: "Kopyala",
        copied: "Kopyalandı",
        check: "Çalıştığını denetlemek için:",
        other: "Diğer asistanlar",
        otherText: "Yerel MCP sunucularını çalıştıran her program onu şu komutla başlatabilir:",
      },
    },
    {
      k: "h",
      t: "Her değer için size söyledikleri",
    },
    {
      k: "ul",
      items: [
        "Hangi yük durumuna veya kombinasyona ait olduğu ve öz ağırlığı içerip içermediği.",
        "Çözücünün o değer için bir hata sınırı kanıtlayıp kanıtlamadığı, kanıtlayamadıysa nedeni.",
        "Yinelemenin yakınsayıp yakınsamadığı. Dengede olmayan bir sonuç bu şekilde işaretlenir.",
        "En büyük değerin yeri: çubuk ve çubuk boyunca konumu ya da döşemenin noktası.",
      ],
    },
    {
      k: "h",
      t: "Başka neler yapar",
    },
    {
      k: "ul",
      items: [
        "Belirttiğiniz yük durumu veya kombinasyon için titreşim modları, burkulma, P-Delta ve tepki spektrumu.",
        "SAP2000, ETABS, STAAD.Pro, SAF ve IFC modelleri, iki yönde de. Bir SAP2000 veya ETABS modelini o programın sonuçlarıyla da karşılaştırır.",
        "PDF olarak bir hesap raporu ve aynı sürümü taşıyan başka bir bilgisayarda hesabı bit düzeyinde aynen yineleyen bir dosya.",
        "Sonuçları başka bir çözücüyle sınamak için bir OpenSees betiği.",
      ],
    },
    {
      k: "h",
      t: "Modeliniz nereye gider",
    },
    {
      k: "p",
      t: "Hesap bilgisayarınızda çalışır. Sunucu internete hiçbir bağlantı açmaz, kullanım verisi göndermez ve yalnızca seçtiğiniz klasöre yazar.",
    },
    {
      k: "note",
      t: "Asistanınız ise sohbeti kendi sağlayıcısına gönderir: yazdıklarınızı, Stabileo’dan aldığı modeli ve sonuçları. Proje gizliyse önce o sağlayıcının koşullarını okuyun.",
    },
    {
      k: "h",
      t: "Size kalan",
    },
    {
      k: "p",
      t: "Çubukları, birleşimleri veya temelleri yönetmeliğe göre kontrol etmez; rüzgâr ya da deprem yükü üretmez. Yönetmelik kontrolleri, aynı model üzerinde, Stabileo PRO’dadır. Mühendislik yargısı ve projenin sorumluluğu sizde kalır.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Belgeler ve kaynak kod",
      t: "Her araç, sınırları ve nelerin denendiği:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Uygulamadan başka programlarla model alışverişi için:",
    },
  ],
  faqTitle: "Sık sorulan sorular",
  faq: [
    {
      q: "Hangi asistanlarla çalışır?",
      a: "Yerel MCP sunucularını çalıştıranlarla: Claude Desktop, Claude Code, Codex, Cursor, VS Code ve Gemini CLI bunlardan bazılarıdır. Tarayıcıdaki ChatGPT, Claude ve Gemini bilgisayarınızda program başlatamaz, bu yüzden onu kullanamaz.",
    },
    {
      q: "Ücretli mi?",
      a: "Hayır. Beta süresince ticari kullanım dahil ücretsizdir ve kodu AGPL-3.0 lisansıyla açıktır. Asistanınızın kendi planı ve kendi sınırları vardır.",
    },
    {
      q: "Programlama bilmem gerekir mi?",
      a: "Hayır. Claude Desktop’ta bir dosya açarsınız. Diğer asistanlar için bu sayfadan kopyalayacağınız tek bir komut yeter.",
    },
    {
      q: "Sonuçları bir projede kullanabilir miyim?",
      a: "Her analiz programında olduğu gibi, modeli inceledikten sonra. Stabileo’da açın, mesnetleri, kesitleri, yükleri ve kombinasyonları gözden geçirin, belirleyici sonuçları bir el hesabıyla karşılaştırın.",
    },
  ],
};

export default body;
