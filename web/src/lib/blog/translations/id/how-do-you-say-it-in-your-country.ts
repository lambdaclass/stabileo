import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Bagaimana menyebutnya di negara Anda? Varian regional di Stabileo",
  "excerpt": "Beton disebut hormigón di Buenos Aires dan concreto di Lima. Kini Stabileo memungkinkan Anda memilih varian negara Anda di sebelah bahasa, dan menerbitkan glosarium di baliknya, yang disusun dari dokumen resmi tiap negara.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo berbicara dalam enam belas bahasa, tetapi satu bahasa tidak diucapkan dengan cara yang sama di semua tempat. Gambar dari Buenos Aires menulis hormigón, platea, dan columna; gambar dari Lima menulis concreto, losa de cimentación, dan columna; gambar dari Madrid menulis hormigón, losa de cimentación, dan pilar. Insinyur di London menulis storey dan centre, di Chicago story dan center. Mulai versi ini Anda dapat memilih varian negara Anda, dan program menamai segala sesuatu sebagaimana dinamai di sana."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Panel pengaturan Stabileo: di bagian Umum, pemilih bahasa menampilkan Español dan, di sebelah kanannya, pemilih varian terbuka dengan tujuh negara, masing-masing dengan benderanya: Argentina (bawaan), Uruguay, Cile, Peru, Kolombia, Meksiko, dan Spanyol.",
      "caption": "Pemilih varian berada di sebelah kanan bahasa, di Pengaturan dan di bilah atas. Pemilih ini hanya muncul untuk bahasa yang memiliki varian.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Cara memilihnya"
    },
    {
      "k": "ul",
      "items": [
        "Buka Pengaturan, bagian Umum. Di sebelah kanan bahasa ada pemilih kedua berisi negara-negara bahasa tersebut, masing-masing dengan benderanya. Pemilih yang sama ada di sebelah bahasa di bilah atas.",
        "Bahasa Spanyol memiliki tujuh varian: Argentina, yang menjadi bawaan, Uruguay, Cile, Peru, Kolombia, Meksiko, dan Spanyol. Bahasa Inggris memiliki lima: Amerika Serikat, sebagai bawaan, Britania Raya, Kanada, India, dan Australia. Bahasa Portugis memiliki dua: Brasil, sebagai bawaan, dan Portugal.",
        "Yang berubah adalah nama benda: hormigón atau concreto, platea atau losa de cimentación, ejaan Inggris Britania atau Amerika, ficheiro atau arquivo. Angka, satuan, peraturan desain, dan hasil tetap sama.",
        "Pilihan diingat untuk setiap bahasa. Jika Anda belum pernah memilih, Stabileo mulai dengan negara yang diminta peramban Anda dan, jika negara itu tidak ada dalam daftar, dengan varian bawaan."
      ]
    },
    {
      "k": "h",
      "t": "Glosarium antarnegara"
    },
    {
      "k": "glossary",
      "t": "Pilih bahasa untuk melihat, konsep demi konsep, istilah yang dipakai tiap negara. Istilah yang disorot adalah yang berbeda dari yang dipakai sebagian besar negara; di bawahnya, istilah lain yang juga dipakai.",
      "main": "Perbedaan utama",
      "secondary": "Perbedaan sekunder",
      "concept": "Konsep",
      "sources": "Sumber per negara",
      "words": "kata dihitung",
      "suggest": "Usulkan istilah dari negara Anda",
      "codes": "peraturan",
      "site": "dokumen proyek"
    },
    {
      "k": "note",
      "t": "Tanda pisah berarti dokumen yang terkumpul sejauh ini tidak memakai satu pun kandidat. Itu tidak berarti konsep tersebut tidak punya nama di sana: di situlah kami butuh bantuan."
    },
    {
      "k": "h",
      "t": "Cara kami menyusunnya"
    },
    {
      "k": "p",
      "t": "Untuk setiap negara kami mengumpulkan dokumen resmi dalam dua lapis: pertama peraturan desain, yang istilahnya wajib dipakai pada gambar dan laporan perhitungan; lalu spesifikasi publik, dokumen tender, dan daftar harga, tempat muncul kosakata lapangan sehari-hari yang tidak dipakai peraturan. Kami mengekstrak teksnya dan menghitung setiap istilah kandidat per negara, dalam kemunculan per 100.000 kata. Sebuah istilah menang di suatu negara ketika istilah itu mendominasi sumber resminya dan tidak ada sumber sekunder yang membantahnya."
    },
    {
      "k": "table",
      "caption": "Dokumen yang dihitung sejauh ini",
      "head": [
        "Bahasa",
        "Negara",
        "Dokumen",
        "Kata"
      ],
      "rows": [
        [
          "Spanyol",
          "7",
          "31",
          "1.869.528"
        ],
        [
          "Inggris",
          "5",
          "8",
          "388.018"
        ],
        [
          "Portugis",
          "2",
          "8",
          "155.474"
        ],
        [
          "Prancis",
          "3",
          "4",
          "123.225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Kata yang berubah makna"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho adalah tulangan spiral dalam CIRSOC Argentina dan balok pengikat dinding bata di Spanyol.",
        "Solera adalah kanstin di Cile, balok pengikat di Peru, dan pelat di atas tanah di Spanyol.",
        "First floor adalah lantai setinggi jalan di Amerika Serikat dan Kanada, dan lantai di atasnya di Britania Raya.",
        "Dalam bahasa Prancis, dokumen dari Prancis, Senegal, dan Burkina Faso berbagi hampir seluruh kosakata teknisnya, jadi untuk saat ini aplikasi mempertahankan satu bahasa Prancis. Perbedaannya ada pada sedikit kata lapangan, seperti blok beton atau talang."
      ]
    },
    {
      "k": "h",
      "t": "Apa yang masih kurang, dan cara membantu"
    },
    {
      "k": "p",
      "t": "Beberapa negara masih tercakup tipis. Uruguay tidak memiliki peraturan desain yang tersedia bebas, sehingga istilahnya berasal dari dokumen proyek; Peru bergantung pada draf peraturannya tahun 2019; Meksiko masih belum memiliki peraturan betonnya; dan belum ada dokumen dari Quebec maupun dari Afrika berbahasa Portugis. Profesi dan peralatan, seperti tukang batu, mandor, atau tukang besi, hampir tidak muncul dalam dokumen resmi."
    },
    {
      "k": "p",
      "t": "Jika negara Anda menyebutnya dengan cara lain, gunakan tombol di bawah glosarium. Setiap usulan diperiksa terhadap sedikitnya dua sumber independen sebelum masuk ke aplikasi, dan glosarium diperbarui di setiap versi."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Cara Stabileo menangani peraturan desain setiap negara:"
    }
  ]
};

export default body;
