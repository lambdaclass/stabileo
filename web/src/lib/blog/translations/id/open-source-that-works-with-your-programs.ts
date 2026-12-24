import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Sumber terbuka yang bekerja dengan program yang sudah Anda pakai",
  "excerpt": "Stabileo kini membuka model dari SAP2000, ETABS, STAAD.Pro, Revit, Tekla, dan IDEA StatiCa lalu mengirimkannya kembali, lewat berkas atau langsung. Mengapa program sumber terbuka harus bisa bicara dengan perangkat lunak komersial, dan apa artinya bagi sebuah biro.",
  "blocks": [
    {
      "k": "p",
      "t": "Biro struktur jarang bekerja dengan satu program saja. Gedung dimodelkan di satu program, sambungan dirancang di program lain, gambar keluar dari program ketiga, dan pemeriksa sering mengeceknya dengan program keempat. Alat baru yang tidak bisa bicara dengan yang lain menambah satu salinan model lagi yang harus diselaraskan secara manual, dan dari salinan itulah kesalahan masuk."
    },
    {
      "k": "p",
      "t": "Karena itu Stabileo, yang gratis dan bersumber terbuka, kini bertukar model dengan program yang dipakai biro setiap hari: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures, dan IDEA StatiCa, ditambah SAF dan IFC untuk lainnya. Model masuk, diselesaikan dan diperiksa di Stabileo, lalu kembali beserta penampang dan gaya ujungnya."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, panel Proyek, dengan gudang baja yang sudah diselesaikan di tampilan 3D. Kartu Tautan, mencantumkan STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures, dan IDEA StatiCa, dengan tombol untuk membuka model dari program lain, mengekspor model untuk program lain, terhubung langsung, dan meminta pendapat kedua.",
      "caption": "Kartu Tautan di PRO › Proyek: lewat berkas, langsung, atau sebagai pendapat kedua atas hasilnya."
    },
    {
      "k": "h",
      "t": "Terbuka dan terhubung"
    },
    {
      "k": "p",
      "t": "Karena Stabileo bersumber terbuka, siapa pun bisa membaca apa yang dihitung solvernya dan bagaimana caranya: semuanya ada di kode dan di pengujian. Menghubungkannya dengan program tertutup itulah yang membuatnya berguna dalam pekerjaan sehari-hari. Biro tidak perlu memindahkan seluruh praktiknya ke program baru untuk mendapatkan perhitungan kedua yang bisa dibaca baris demi baris."
    },
    {
      "k": "h",
      "t": "Pendapat kedua untuk model yang sama"
    },
    {
      "k": "p",
      "t": "Penggunaan paling langsung adalah pendapat kedua. Model dari SAP2000 atau ETABS diselesaikan ulang di Stabileo, lalu reaksi, perpindahan, gaya batang, periode, dan simpangan antarlantainya dibandingkan baris demi baris dengan hasil program itu sendiri. Setiap ekspor SAP2000 publik yang konsisten yang kami coba sesuai dalam 0,3 %. Di bagian yang berbeda, barisnya mengarah ke simpul atau batangnya."
    },
    {
      "k": "table",
      "caption": "Diperiksa dengan data nyata",
      "head": [
        "Apa",
        "Nilai"
      ],
      "rows": [
        [
          "Contoh STAAD.Pro yang diterbitkan Bentley, diperiksa",
          "7"
        ],
        [
          "Selisih reaksi terbesar pada contoh-contoh itu (%)",
          "1"
        ],
        [
          "Selisih terbesar pada ekspor SAP2000 publik yang konsisten (%)",
          "0,3"
        ],
        [
          "Pendapat kedua dinilai sesuai hingga (%)",
          "2"
        ],
        [
          "Pendapat kedua dinilai dekat hingga (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Lewat berkas atau langsung"
    },
    {
      "k": "p",
      "t": "Setiap pertukaran melewati satu model dalam satuan SI, dan apa pun yang tidak dapat ikut dicantumkan sebelum ada yang diganti. Dengan Stabileo Connect, program Windows kecil yang berjalan di samping program Anda, tautannya langsung: pembaruan hanya membawa perubahan yang Anda terima, dalam satu langkah urungkan."
    },
    {
      "k": "p",
      "t": "Integrasi ini masih beta dan gratis selama kami memeriksa masing-masing dengan program aslinya."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Semua program, cara kerja setiap tautan, dan yang direncanakan:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cara kami memeriksa hasil solver:"
    }
  ]
};

export default body;
