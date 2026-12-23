import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrasi Stabileo dengan program struktur lain",
  "metaTitle": "Integrasi: Stabileo dengan SAP2000, ETABS, STAAD.Pro, Revit, Tekla, dan IDEA StatiCa",
  "description": "Cara Stabileo bertukar model dengan program lain: berkas bolak-balik, tautan langsung lewat Stabileo Connect, dan pendapat kedua tentang hasilnya.",
  "eyebrow": "Integrasi",
  "lead": "Stabileo bekerja berdampingan dengan program yang sudah dipakai tim Anda. Model masuk dari program lain atau kembali ke sana, lewat berkas atau langsung, dan hasilnya dapat dibandingkan dengan hasil Stabileo. Ada di PRO, pada Proyek › Tautan.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Program dan cara terhubungnya",
      "head": [
        "Program",
        "Lewat berkas",
        "Langsung",
        "Yang dikirim"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k bolak-balik",
          "Melalui Stabileo Connect",
          "Model; penampang dan gaya ujung kembali; hasil untuk pendapat kedua"
        ],
        [
          "ETABS",
          ".e2k bolak-balik",
          "Melalui Stabileo Connect",
          "Model beserta lantainya; hasil untuk pendapat kedua"
        ],
        [
          "STAAD.Pro",
          ".std bolak-balik",
          "Melalui Stabileo Connect",
          "Model; penampang dan gaya ujung kembali"
        ],
        [
          "Revit",
          "Ekspornya",
          "Add-in Revit",
          "Model analitis"
        ],
        [
          "Tekla Structures",
          "Ekspornya",
          "Jembatan Tekla",
          "Model analitis"
        ],
        [
          "IDEA StatiCa",
          "Sambungan beserta gayanya",
          "—",
          "Hasil pemeriksaan sambungan kembali, yang gagal lebih dulu"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF bolak-balik",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Tampilan analisis struktur",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Lembar kerja bolak-balik",
          "—",
          "Model dan hasilnya"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Lewat berkas"
    },
    {
      "k": "p",
      "t": "Setiap format melewati satu model pertukaran yang sama, dalam satuan SI dengan sumbu Z ke atas. Apa pun yang tidak dapat ikut dicantumkan sebelum ada yang diganti di model Anda. Pelat dan dinding masuk sebagai cangkang ber-mesh, dan beban area pada pelat tetap terjaga saat diperbarui."
    },
    {
      "k": "h",
      "t": "Langsung, melalui Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect adalah server kecil yang berjalan di komputer Windows Anda, di samping program itu dan dengan lisensinya. Setelah dipasangkan, model yang ditautkan hanya diperbarui dengan yang berubah, dan penampang serta gaya ujung dikirim kembali. Tidak ada yang tersambung sampai Anda membuka dialognya."
    },
    {
      "k": "h",
      "t": "Pendapat kedua"
    },
    {
      "k": "p",
      "t": "Selesaikan model dari SAP2000 atau ETABS dan bandingkan reaksi, perpindahan, gaya batang, periode, dan simpangan antarlantai dengan hasil program itu sendiri. Setiap kelompok dinilai sesuai (hingga 2 %), dekat (hingga 5 %), atau berbeda, setiap baris mengarah ke simpul atau batangnya, dan perbandingannya dapat diunduh sebagai CSV."
    },
    {
      "k": "note",
      "t": "Integrasi ini masih beta. Connect belum memiliki penginstal bertanda tangan, dan adaptor langsung sedang diperiksa terhadap setiap program di Windows."
    }
  ],
  "faqTitle": "Pertanyaan umum",
  "faq": []
};

export default body;
