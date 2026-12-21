import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo di seluruh dunia: bahasa, profil, dan standar",
  "metaTitle": "Bahasa, profil baja, dan standar desain Stabileo, negara demi negara",
  "description": "Jumlah bahasa, profil, material, dan standar beban, gempa, beton, baja, kayu, dan jembatan di Stabileo, yang segera hadir, dan yang direncanakan.",
  "eyebrow": "Cakupan",
  "lead": "Setiap negara membawa bahasanya sendiri, profil bajanya sendiri, dan standarnya sendiri. Panel ini menghitung apa yang sudah tersedia di Stabileo, apa yang segera hadir, dan apa yang direncanakan. Yang tersedia dihitung dari kode program itu sendiri setiap kali situs diterbitkan, sehingga panel ini memperbarui dirinya sendiri.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Bahasa",
          "catalogues": "Katalog",
          "loads": "Beban",
          "design": "Desain"
        },
        "areas": {
          "languages": "Bahasa",
          "sections": "Profil baja",
          "materials": "Material",
          "loads": "Beban dan kombinasi",
          "wind": "Angin",
          "seismic": "Gempa",
          "concrete": "Beton bertulang",
          "steel": "Baja",
          "masonry": "Pasangan bata",
          "timber": "Kayu",
          "bridges": "Jembatan"
        },
        "units": {
          "languages": {
            "one": "{n} bahasa",
            "other": "{n} bahasa"
          },
          "sections": {
            "one": "{n} profil",
            "other": "{n} profil"
          },
          "materials": {
            "one": "{n} mutu",
            "other": "{n} mutu"
          },
          "loads": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "wind": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "seismic": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "concrete": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "steel": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "masonry": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "timber": {
            "one": "{n} standar",
            "other": "{n} standar"
          },
          "bridges": {
            "one": "{n} standar",
            "other": "{n} standar"
          }
        },
        "available": "Tersedia",
        "review": "Segera hadir",
        "planned": "Direncanakan",
        "none": "Belum tercakup",
        "map": "Lihat di peta",
        "mapNote": "Setiap negara mengambil status terbaik dari apa yang dimilikinya. Sebuah bahasa mewarnai negara-negara tempat bahasa itu resmi. Standar EN diterapkan dengan nilai yang direkomendasikan; dari lampiran nasional, sejauh ini baru milik Inggris yang ada.",
        "verifiedShare": "Terverifikasi penuh: {n}",
        "states": {
          "verified": "Terverifikasi",
          "partial": "Validasi tertunda",
          "incomplete": "Cakupan sebagian",
          "outdated": "Edisi sebelumnya"
        }
      }
    },
    {
      "k": "h",
      "t": "Cara menghitungnya"
    },
    {
      "k": "ul",
      "items": [
        "Tersedia: apa yang sudah ada di stabileo.com. Dihitung dari katalog dan daftar standar program setiap kali situs diterbitkan.",
        "Segera hadir: apa yang sudah selesai dan sedang ditinjau sebelum diterbitkan.",
        "Direncanakan: apa yang didokumentasikan di peta jalan, dengan standar yang sudah diidentifikasi, dan belum memiliki versi yang sedang ditinjau.",
        "Profil dihitung satu per satu, menurut negara atau wilayah standar yang mendefinisikannya. Material adalah mutu baja, aluminium, beton, dan kayu yang dibawa setiap wilayah.",
        "Terverifikasi berarti standar sudah dicocokkan dengan teks resminya dan dengan contoh perhitungan yang dipublikasikan; \"validasi tertunda\" berarti sudah diterapkan dan diuji, tetapi pencocokan itu belum selesai. Untuk profil dan material, verifikasi penuh menghitung yang sesuai dengan sumbernya: setiap profil, yang dibangun ulang dari dimensinya, cocok dengan luas dan momen inersia di tabelnya, dan setiap mutu dibaca langsung di standarnya."
      ]
    },
    {
      "k": "h",
      "t": "Apa artinya sebuah standar tersedia"
    },
    {
      "k": "p",
      "t": "Artinya Stabileo menerapkannya: Stabileo memeriksa dengan pasal-pasal standar itu dan mengutip setiap pasal di hasil. Standar yang tersedia masih bisa ditandai eksperimental selama verifikasinya diselesaikan, seperti CIRSOC 301 saat ini. Setiap bahasa yang tersedia diterjemahkan sepenuhnya: program, situs web, blog, dan catatan rilis."
    },
    {
      "k": "note",
      "t": "Bahasa Anda atau standar negara Anda belum ada? Tulis kepada kami dari program, dengan “Kirim komentar”."
    }
  ],
  "faqTitle": "Pertanyaan yang sering diajukan",
  "faq": [
    {
      "q": "Seberapa sering panel ini diperbarui?",
      "a": "Setiap kali situs web diterbitkan. Yang tersedia dihitung dari kode Stabileo saat situs dibangun, sehingga tidak bergantung pada siapa pun yang mengubahnya secara manual."
    },
    {
      "q": "Mengapa standar yang direncanakan belum tersedia?",
      "a": "Karena standar itu terlebih dahulu harus diperiksa terhadap teks resminya dan terhadap contoh soal yang independen. Baru setelah itu standar ditulis, diuji, dan dikirim untuk ditinjau."
    }
  ]
};

export default body;
