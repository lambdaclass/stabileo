import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Peraturan bangunan dari seluruh dunia, diverifikasi bersama orang yang menggunakannya",
  "excerpt": "Agar Stabileo dapat bekerja di negara lain, Stabileo membutuhkan peraturan bangunan setiap negara. Beginilah cara kami menambahkannya, cara kami memeriksa setiap nilai, dan alasan kami ingin verifikasi akhir dilakukan oleh kelompok keahlian universitas dan insinyur di setiap negara.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo menghasilkan beban dan menjalankan pemeriksaan desain dengan peraturan proyek. Saat ini peraturan itu adalah CIRSOC: beban mati dan hidup, angin, salju, aksi seismik dan termal, serta desain elemen dengan CIRSOC 201 dan 301. Agar insinyur di Meksiko, Turki, atau Indonesia dapat menggunakannya dengan cara yang sama, Stabileo membutuhkan peraturan mereka, dan itulah yang sedang kami kerjakan."
    },
    {
      "k": "h",
      "t": "Sebagian besar peraturan memiliki peraturan induk"
    },
    {
      "k": "p",
      "t": "Sebelum menulis kode apa pun, kami mensurvei peraturan bangunan yang berlaku di setiap negara dan asal-usulnya. Sebagian besar diturunkan dari beberapa peraturan induk: ASCE 7 untuk beban, ACI 318 untuk beton, AISC 360 untuk baja, dan Eurocode. CIRSOC 201-2025 mengikuti ACI 318-19, CIRSOC 101 dan 102 mengikuti ASCE 7-22, dan CIRSOC 301 mengikuti AISC 360."
    },
    {
      "k": "p",
      "t": "Itu menentukan urutan pekerjaan. Setelah solver menjalankan peraturan induk, setiap peraturan turunan sebagian besar adalah profil data: faktor, tabel, dan prosedur yang berbeda. Jika suatu peraturan tidak mengatur sesuatu, program mengisi celah itu dari peraturan induknya dan menyebutkan asal setiap nilai."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Diagram dengan lima peraturan induk di kiri (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 sampai 1998, dan EN 1992-1-1) dan, di kanan masing-masing, peraturan nasional yang diturunkan darinya beserta kode negaranya, termasuk peraturan CIRSOC Argentina.",
      "caption": "Beberapa peraturan nasional dan peraturan induk asal turunannya, seluruhnya atau sebagian. Peraturan Argentina berwarna biru."
    },
    {
      "k": "h",
      "t": "Setiap nilai dengan pasalnya dan tiga sumber"
    },
    {
      "k": "p",
      "t": "Setiap faktor yang digunakan Stabileo membawa pasal asalnya dan dikonfirmasi dalam tiga sumber, salah satunya teks resmi atau instrumen hukum yang memberlakukannya. Setiap rumus memiliki uji yang ditulis dari teks, dengan nomor pasal di namanya. Jika dua sumber berbeda, nilainya tetap ditandai sementara sampai perbedaannya terselesaikan."
    },
    {
      "k": "p",
      "t": "Peninjauan itu menemukan hal-hal yang tidak kami duga. Edisi 2005 CIRSOC 101, 102, 201, dan 301 dapat diunduh gratis dari situs web INTI. Dan beberapa peraturan di negara lain berganti edisi dalam dua tahun terakhir, seperti peraturan angin Chili (NCh 432:2025) atau peraturan Republik Dominika, yang pada 2026 beralih ke ASCE 7-22."
    },
    {
      "k": "h",
      "t": "Posisi kami saat ini"
    },
    {
      "k": "table",
      "caption": "Peraturan di setiap keluarga dan statusnya.",
      "head": [
        "Keluarga",
        "Peraturan",
        "Status"
      ],
      "rows": [
        [
          "Argentina",
          "CIRSOC 101, 102, 104, 201, dan 301, INPRES-CIRSOC 103",
          "Sudah di Stabileo"
        ],
        [
          "Amerika Serikat",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "Dalam pengembangan"
        ],
        [
          "Eropa dan Britania Raya",
          "EN 1990, 1991, 1992, 1993, dan 1998, dengan Lampiran Nasional Britania Raya",
          "Dalam pengembangan"
        ],
        [
          "Turki",
          "TS 500, TS 498, TBDY 2018",
          "Dalam pengembangan"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Kami juga telah mendokumentasikan apa yang berlaku di Amerika Latin lainnya, Asia, Timur Tengah, Afrika, Kanada, dan Oseania: peraturan mana yang berlaku, dari peraturan induk mana asalnya, dan apa yang diperlukan untuk mengimplementasikannya. Peraturan yang sedang dikembangkan masuk ke Stabileo setelah lulus uji yang sama dengan CIRSOC."
    },
    {
      "k": "h",
      "t": "Verifikasinya harus datang dari orang lain"
    },
    {
      "k": "p",
      "t": "Benar tidaknya implementasi suatu peraturan harus dikonfirmasi oleh orang yang tidak menulisnya. Karena itu kami menyusun satu set kasus acuan untuk setiap peraturan: lantai kantor, angin pada gedung rendah, salju pada atap, portal beton tiga lantai terhadap gempa, balok dan kolom beton, elemen baja, dan dua sambungan."
    },
    {
      "k": "p",
      "t": "Sebuah kasus dianggap terverifikasi jika dua kolaborator dari organisasi berbeda mereproduksinya. Faktor atau nilai tabel harus sama persis; untuk yang lain, toleransinya sesuai tabel. Jika perbedaannya lebih besar, kami mencari penyebabnya pada masukan, rumus, contoh yang dikerjakan, atau teks peraturan, alih-alih memperlebar toleransi."
    },
    {
      "k": "table",
      "caption": "Toleransi agar sebuah kasus dianggap terverifikasi.",
      "head": [
        "Besaran",
        "Toleransi, %"
      ],
      "rows": [
        [
          "Beban, gaya, atau kekuatan",
          "0,5"
        ],
        [
          "Hasil seluruh struktur",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Terutama kami mencari kelompok keahlian universitas yang mengajarkan peraturan negaranya, karena mereka memiliki contoh yang dikerjakan dan mahasiswa yang dapat mengulang perhitungannya. Juga perusahaan rekayasa yang menggunakannya setiap hari, dan badan yang menyusunnya. Setiap kolaborasi dicatat dalam uji kasusnya, dengan organisasi sebagai sumber."
    },
    {
      "k": "p",
      "t": "Jika Anda mengajar atau mendesain dengan salah satu peraturan ini dan ingin ikut serta, hubungi kami."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cara kami memeriksa hasil solver:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Pemeriksaan CIRSOC 201 yang dikerjakan:"
    }
  ]
};

export default body;
