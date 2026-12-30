import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrasi Stabileo dengan program struktur lain",
  "metaTitle": "Integrasi: Stabileo dengan SAP2000, ETABS, STAAD.Pro, Revit, Tekla, dan IDEA StatiCa",
  "description": "Cara Stabileo bertukar model dengan program lain: berkas bolak-balik, tautan langsung lewat Stabileo Connect, dan pendapat kedua tentang hasilnya.",
  "eyebrow": "Integrasi",
  "lead": "Stabileo bekerja berdampingan dengan program yang sudah dipakai tim Anda. Model masuk dari program lain atau kembali ke sana, lewat berkas atau langsung, dan hasilnya dapat dibandingkan dengan hasil Stabileo. Ada di PRO, pada Proyek › Tautan.",
  "blocks": [
    {
      "k": "h",
      "t": "Tersedia sekarang"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Apa yang ditukar setiap program, lewat berkas dan langsung",
      "head": [
        "Program",
        "Lewat berkas",
        "Langsung",
        "Yang dikirim"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std bolak-balik",
          "OpenSTAAD, melalui Stabileo Connect",
          "Model; penampang dan gaya ujung kembali"
        ],
        [
          "SAP2000",
          ".s2k dan .$2k bolak-balik",
          "API CSI, melalui Stabileo Connect",
          "Model; penampang, gaya ujung, dan hasil untuk pendapat kedua"
        ],
        [
          "ETABS",
          ".e2k dan .$et bolak-balik",
          "API CSI, melalui Stabileo Connect",
          "Model beserta lantai, diafragma, dan sumber massanya; hasil untuk pendapat kedua"
        ],
        [
          "Revit 2024–2027",
          "Ekspornya, dalam .json",
          "Add-in Revit",
          "Model analitis; penampang dan gaya ujung kembali"
        ],
        [
          "Tekla Structures 2024–2026",
          "Ekspornya, dalam .json",
          "Jembatan Tekla",
          "Model analitis; penampang dan gaya ujung kembali"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Melalui Stabileo Connect",
          "Sambungan dikirim beserta gayanya; pemeriksaan CBFEM kembali, yang gagal lebih dulu"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) bolak-balik",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Tampilan analisis struktur, bolak-balik",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Lembar kerja bolak-balik",
          "—",
          "Model dan hasilnya"
        ],
        [
          "DXF",
          "Denah dan portal, masuk",
          "—",
          "Geometri untuk dimodelkan"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Letaknya"
    },
    {
      "k": "p",
      "t": "Di PRO, buka Proyek. Kartu Tautan, di bawah Impor/Ekspor, mencantumkan program-programnya, dan jika proyek tertaut, menyebut program dan dokumennya. Di dalamnya ada tiga kelompok: lewat berkas, langsung, dan bandingkan hasil. Tidak ada yang berjalan sampai Anda menekan tombol."
    },
    {
      "k": "h",
      "t": "Lewat berkas"
    },
    {
      "k": "p",
      "t": "Setiap format melewati satu model pertukaran yang sama, dalam satuan SI dengan sumbu Z ke atas. Apa pun yang tidak dapat ikut dicantumkan sebelum ada yang diganti, dan Ctrl+Z mengembalikan model Anda sebelumnya. Pelat dan dinding masuk sebagai cangkang ber-mesh, dan beban area pada pelat menjadi beban lantai yang tetap terjaga saat model diperbarui."
    },
    {
      "k": "h",
      "t": "Langsung, melalui Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect adalah program Windows kecil yang berjalan di samping program Anda, dengan lisensinya, dan hanya mendengarkan di komputer Anda sendiri. Peramban dipasangkan dengan kode enam digit yang hanya berlaku sekali. Proyek yang tertaut menyimpan ID program lain, pembaruan hanya menerapkan perubahan yang Anda pilih dalam satu langkah urungkan, dan penampang serta gaya ujung dikirim kembali setelah Anda menerima daftar perubahan. Setiap adaptor memeriksa dirinya sendiri dan menyebut apa yang perlu diperbaiki, dan Connect baru dihubungi saat Anda membuka dialognya."
    },
    {
      "k": "h",
      "t": "Pendapat kedua"
    },
    {
      "k": "p",
      "t": "Selesaikan model dari SAP2000 atau ETABS dan bandingkan reaksi, reaksi dasar, perpindahan, gaya pada stasiun yang sama, periode, dan simpangan antarlantai dengan hasil program itu sendiri, yang dibaca dari lembar kerja, ekspor tabel, tabel cetak, atau langsung melalui Connect. Setiap kelompok dinilai sesuai (hingga 2 %), dekat (hingga 5 %), atau berbeda, setiap baris mengarah ke simpul atau batangnya, dan perbandingannya dapat diunduh sebagai CSV."
    },
    {
      "k": "h",
      "t": "Diperiksa dengan data nyata"
    },
    {
      "k": "ul",
      "items": [
        "Tujuh contoh STAAD.Pro yang diterbitkan Bentley: total sama dengan pemeriksaan statika STAAD sendiri, dan reaksi dalam 1 %.",
        "Ekspor SAP2000 yang terbuka untuk umum: setiap ekspor yang konsisten sesuai dengan Stabileo dalam 0,3 %.",
        "Konvensi tanda antara program CSI dan Stabileo, diperiksa dengan hasil nyata untuk keenam komponen gaya."
      ]
    },
    {
      "k": "h",
      "t": "Direncanakan"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Yang akan datang, dan kebutuhan masing-masing",
      "head": [
        "Integrasi",
        "Status",
        "Yang dibutuhkan"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "Dalam persiapan",
          "Penginstal bertanda tangan, halaman unduhan, dan autentikasi dua arah antara Connect dan peramban"
        ],
        [
          "Rhino (.3dm)",
          "Dalam tinjauan",
          "Membuka model Rhino sebagai geometri untuk dianalisis"
        ],
        [
          "RFEM",
          "Direncanakan, langsung",
          "Lisensi API dari Dlubal; saat ini model RFEM lewat SAF"
        ],
        [
          "RAM Structural System",
          "Direncanakan",
          "Pertukaran melalui ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "Dalam uji",
          "Setiap adaptor langsung diperiksa dengan program aslinya di Windows"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Integrasi ini masih beta dan untuk saat ini gratis."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Untuk meminta perhitungan dari Claude, Codex, atau Cursor:"
    }
  ],
  "faqTitle": "Pertanyaan umum",
  "faq": []
};

export default body;
