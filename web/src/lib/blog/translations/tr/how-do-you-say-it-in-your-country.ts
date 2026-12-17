import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ülkenizde nasıl söyleniyor? Stabileo'da bölgesel dil çeşitleri",
  "excerpt": "Beton Buenos Aires'te hormigón, Lima'da concreto diye geçer. Stabileo artık dilin yanında ülkenizin çeşidini seçmenize izin veriyor ve arkasındaki sözlüğü, her ülkenin resmî belgelerinden derleyerek yayımlıyor.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo on altı dil konuşuyor, ama bir dil her yerde aynı konuşulmaz. Buenos Aires'ten bir pafta hormigón, platea ve columna der; Lima'dan biri concreto, losa de cimentación ve columna; Madrid'den biri hormigón, losa de cimentación ve pilar. Londra'da çalışan bir mühendis storey ve centre yazar, Chicago'daki story ve center. Bu sürümden itibaren ülkenizin çeşidini seçebilirsiniz ve program nesneleri orada adlandırıldığı gibi adlandırır."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Stabileo ayarlar paneli: Genel bölümünde dil seçici Español gösteriyor ve sağında çeşit seçici, her biri bayrağıyla yedi ülkeyle açık: Arjantin (varsayılan), Uruguay, Şili, Peru, Kolombiya, Meksika ve İspanya.",
      "caption": "Çeşit seçici, ayarlarda ve üst çubukta dilin sağında yer alır. Yalnızca çeşitleri olan dillerde görünür.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Nasıl seçilir"
    },
    {
      "k": "ul",
      "items": [
        "Ayarları açın, Genel bölümü. Dilin sağında, o dilin ülkelerini bayraklarıyla gösteren ikinci bir seçici vardır. Aynı seçici üst çubukta dilin yanında da bulunur.",
        "İspanyolcanın yedi çeşidi var: varsayılan olan Arjantin, Uruguay, Şili, Peru, Kolombiya, Meksika ve İspanya. İngilizcenin beş çeşidi var: varsayılan olan Amerika Birleşik Devletleri, Birleşik Krallık, Kanada, Hindistan ve Avustralya. Portekizcenin iki çeşidi var: varsayılan olan Brezilya ve Portekiz.",
        "Değişen, nesnelerin adıdır: hormigón ya da concreto, platea ya da losa de cimentación, İngiliz ya da Amerikan yazımı, ficheiro ya da arquivo. Sayılar, birimler, yönetmelikler ve sonuçlar aynı kalır.",
        "Seçim her dil için ayrı hatırlanır. Hiç seçim yapmadıysanız Stabileo tarayıcınızın istediği ülkeyle başlar, o ülke listede yoksa varsayılan çeşitle başlar."
      ]
    },
    {
      "k": "h",
      "t": "Ülkeler arası sözlük"
    },
    {
      "k": "glossary",
      "t": "Bir dil seçin ve kavram kavram her ülkenin hangi terimi kullandığını görün. Vurgulanan terim, ülkelerin çoğunun söylediğinden farklı olandır; altında kullanılan diğer terimler yer alır.",
      "main": "Başlıca farklar",
      "secondary": "İkincil farklar",
      "concept": "Kavram",
      "sources": "Ülkelere göre kaynaklar",
      "words": "sayılan kelime",
      "suggest": "Ülkenizden bir terim önerin",
      "codes": "yönetmelik",
      "site": "şantiye belgesi"
    },
    {
      "k": "note",
      "t": "Tire, şimdiye kadar toplanan belgelerin adaylardan hiçbirini kullanmadığı anlamına gelir. Kavramın orada bir adı olmadığı anlamına gelmez: yardıma ihtiyaç duyduğumuz yerler tam olarak bunlardır."
    },
    {
      "k": "h",
      "t": "Nasıl oluşturduk"
    },
    {
      "k": "p",
      "t": "Her ülke için resmî belgeleri iki katmanda topladık: önce terimleri paftalarda ve hesap raporlarında zorunlu olan tasarım yönetmelikleri; sonra yönetmeliklerin kullanmadığı günlük şantiye sözcüklerinin geçtiği kamu teknik şartnameleri, ihale belgeleri ve birim fiyat listeleri. Metni çıkardık ve her aday terimi ülke başına, 100.000 kelimede geçiş sayısı olarak saydık. Bir terim, bir ülkenin resmî kaynaklarında baskın olduğunda ve hiçbir ikincil kaynak onunla çelişmediğinde o ülkede kazanır."
    },
    {
      "k": "table",
      "caption": "Şimdiye kadar sayılan belgeler",
      "head": [
        "Dil",
        "Ülke",
        "Belge",
        "Kelime"
      ],
      "rows": [
        [
          "İspanyolca",
          "7",
          "31",
          "1.869.528"
        ],
        [
          "İngilizce",
          "5",
          "8",
          "388.018"
        ],
        [
          "Portekizce",
          "2",
          "8",
          "155.474"
        ],
        [
          "Fransızca",
          "3",
          "4",
          "123.225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Anlam değiştiren kelimeler"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho, Arjantin CIRSOC'unda spiral donatı, İspanya'da ise yığma bir duvarın hatıl kirişidir.",
        "Solera, Şili'de bordür taşı, Peru'da hatıl kirişi, İspanya'da ise zemine oturan döşemedir.",
        "First floor, Amerika Birleşik Devletleri ve Kanada'da zemin kat, Birleşik Krallık'ta ise onun üstündeki kattır.",
        "Fransızcada Fransa, Senegal ve Burkina Faso belgeleri teknik sözcüklerin neredeyse tamamını paylaşıyor; bu yüzden uygulama şimdilik tek bir Fransızca tutuyor. Farklar, beton blok ya da yağmur oluğu gibi birkaç şantiye kelimesinde."
      ]
    },
    {
      "k": "h",
      "t": "Eksik olanlar ve nasıl yardım edebilirsiniz"
    },
    {
      "k": "p",
      "t": "Bazı ülkeler henüz zayıf kapsanıyor. Uruguay'ın serbestçe erişilebilen bir tasarım yönetmeliği yok, bu yüzden terimleri şantiye belgelerinden geliyor; Peru yönetmeliklerinin 2019 taslaklarına dayanıyor; Meksika'nın beton yönetmeliği hâlâ eksik; Québec'ten ve Portekizce konuşulan Afrika'dan ise henüz belge yok. Duvarcı, şantiye şefi ya da demirci gibi meslekler ve aletler resmî belgelerde neredeyse hiç geçmiyor."
    },
    {
      "k": "p",
      "t": "Ülkenizde farklı söyleniyorsa sözlüğün altındaki düğmeyi kullanın. Her öneri uygulamaya girmeden önce en az iki bağımsız kaynakla karşılaştırılır ve sözlük her sürümle güncellenir."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Stabileo'nun her ülkenin yönetmelikleriyle nasıl çalıştığı:"
    }
  ]
};

export default body;
