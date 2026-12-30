import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Model dunia JEPA tidak mengalahkan fisika ketika pemeriksaan murah dan eksak",
  "excerpt": "Kami melatih model dunia JEPA untuk membantu merancang rangka atap baja. Perkiraan fisika sederhana dan solver yang cepat memberi hasil yang sama baik atau lebih baik. Apa yang kami uji, apa yang berhasil, dan di mana pembelajaran masih bisa membantu.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) melatih jaringan untuk memprediksi representasi internal dari apa yang terjadi berikutnya, bukan setiap detailnya. Kami ingin tahu apakah model yang dilatih seperti ini dapat membantu program merancang atap baja yang lebih ringan. Dalam pengujian kami, model ini tidak mengalahkan fisika sederhana. Penelitian ini sudah kami arsipkan, dan tidak ada kodenya di Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Grafik garis baja terpasang, dalam kilogram, setelah masing-masing dari 16 perubahan pada sepasang rangka atap. Dimulai dari 9.031 kg, mencapai puncak 9.417 kg pada perubahan ke-6, dan berakhir di 8.847 kg.",
      "caption": "Satu jalur desain yang direkam: baja terpasang (kg) setelah setiap perubahan. Desain harus lebih berat dulu sebelum menjadi lebih ringan. Beban sintetis."
    },
    {
      "k": "h",
      "t": "Pertanyaannya"
    },
    {
      "k": "p",
      "t": "Pencarian desain mencoba banyak perubahan kecil pada struktur: pipa yang lebih tebal, satu pengaku lebih sedikit. Setiap perubahan harus diperiksa. Jika model terlatih dapat memprediksi hasilnya, pencarian dapat memakai pemeriksaannya untuk kandidat terbaik. Ini hanya menguntungkan jika prediksinya lebih baik daripada yang sudah diberikan fisika sederhana, atau jika pemeriksaan itu mahal."
    },
    {
      "k": "h",
      "t": "Cara kami mengujinya"
    },
    {
      "k": "ul",
      "items": [
        "Strukturnya berupa atap baja sintetis dari pasangan rangka, dengan beban yang dibangkitkan.",
        "Model JEPA belajar mengoreksi perkiraan fisika. Kami membandingkannya dengan perkiraan itu saja, dan dengan koreksi yang sama yang dilatih langsung pada galatnya, tanpa JEPA.",
        "Atap uji tidak dipakai dalam pelatihan.",
        "Solver Rust milik Stabileo menghitung ulang desain terpilih secara independen."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Penelitian yang diarsipkan",
      "t": "Kode, data, dan hasilnya diarsipkan pada sebuah tag dan tidak dipelihara:"
    },
    {
      "k": "h",
      "t": "Prediksinya hampir tidak membaik"
    },
    {
      "k": "p",
      "t": "Lolos palsu adalah galat yang berbahaya: prediksi mengatakan desain memenuhi, tetapi solver mengatakan gagal. Pada 653.280 kombinasi perubahan, JEPA mengurangi lolos palsu dari 7.101 menjadi 6.924. Koreksi yang sama yang dilatih langsung menguranginya menjadi 6.907. Keduanya juga menolak sedikit lebih banyak desain yang sebenarnya memenuhi."
    },
    {
      "k": "table",
      "caption": "Prediksi salah pada 653.280 kombinasi",
      "head": [
        "Prediksi",
        "Lolos palsu",
        "Tolak palsu"
      ],
      "rows": [
        [
          "Fisika saja",
          "7.101",
          "1.743"
        ],
        [
          "Fisika + koreksi langsung",
          "6.907",
          "1.779"
        ],
        [
          "Fisika + koreksi JEPA",
          "6.924",
          "1.831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
      "label": "Studi hibrida",
      "t": "Perbandingan lengkap beserta kontrolnya:"
    },
    {
      "k": "h",
      "t": "Pencarian yang lebih canggih juga tidak membantu"
    },
    {
      "k": "p",
      "t": "Pada 96 atap baru, setiap metode mendapat 32 pemeriksaan. Dua pencarian memakai prediksi JEPA yang sama: pencarian pohon (PUCT, jenis yang dipakai AlphaZero) dan pencarian terbaik-dahulu, yang selalu mengambil kandidat paling menjanjikan. Pohon menang 1 kali, seri 75 kali, dan kalah 20 kali. Pencarian terbaik-dahulu rata-rata menghemat 789,02 kg baja yang dibeli dengan prediksi JEPA, dan 789,44 kg dengan fisika saja."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
      "label": "Hasil pohon dan terbaik-dahulu",
      "t": "96 atap, metode demi metode:"
    },
    {
      "k": "p",
      "t": "Dalam studi lain, pada 96 pasang rangka, pencarian memindahkan satu pengaku setiap kali. Perencana itu mempelajari sebuah strategi dan tidak memakai JEPA. Aturan sederhana menghemat sedikit lebih banyak baja: mulai dari ujung dengan pipa diagonal yang lebih besar. Kami menemukan aturan itu dengan mengamati apa yang dilakukan strategi terlatih."
    },
    {
      "k": "table",
      "caption": "Rata-rata baja terpasang yang dihemat per pasang, dengan 48 pemeriksaan",
      "head": [
        "Metode",
        "Penghematan (kg)"
      ],
      "rows": [
        [
          "Aturan sederhana",
          "57,95"
        ],
        [
          "Perencana terlatih",
          "56,66"
        ],
        [
          "Pencarian pohon terlatih",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
      "label": "Studi pengaku",
      "t": "Cara pengaku berpindah dan biaya setiap pencarian:"
    },
    {
      "k": "h",
      "t": "Apa yang berhasil"
    },
    {
      "k": "p",
      "t": "Membiarkan desain menjadi lebih berat dulu. Pada 42 dari 43 pasang rangka yang dapat diperbaiki, setiap jalur yang memenuhi menuju desain lebih ringan selalu menambah baja lebih dulu. Ini berlaku untuk perubahan satu batang dan prosedur penentuan ukuran kami."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
      "label": "Lebih berat dulu, lebih ringan kemudian",
      "t": "Jalur dan puncaknya:"
    },
    {
      "k": "p",
      "t": "Pencarian eksak dengan urutan yang baik. Pada gudang 30 m, kami mengurutkan 33 susunan pengaku menurut berat dan menguji angkat angin lebih dulu. Pencarian menemukan susunan teringan yang sama seperti memeriksa semuanya, dengan 6 perhitungan alih-alih 66. Waktu median turun dari 1.356 ms menjadi 97 ms. Pencarian ini tidak memakai jaringan saraf."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
      "label": "Pencarian pengaku gudang",
      "t": "Susunan dan waktunya:"
    },
    {
      "k": "p",
      "t": "Membeli baja untuk banyak atap sekaligus. Berbagi pipa 12 m di antara 1.000 atap mengurangi pesanan sebesar 239,9 t dibandingkan pesanan terpisah, dan kelompok 16 atap mempertahankan 74% penghematan itu. Cadangan itu penting. Dalam percobaan ini, menentukan ulang ukuran desain untuk beban 5% lebih besar menaikkan pesanan bersama menjadi 10.088,9 t, dibandingkan 10.089,6 t untuk pesanan terpisah semula. Hampir seluruh penghematan habis."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Studi pesanan bersama",
      "t": "Pesanan menurut ukuran kelompok dan uji 5%:"
    },
    {
      "k": "p",
      "t": "Belajar di dekat tekuk. Dalam studi berikutnya, jaringan lain mengoreksi model fisika yang lebih kuat. Ini bukan JEPA. Pada atap yang dekat dengan tekuk, jaringan itu menurunkan prediksi salah tentang memenuhi atau gagal dari 1,388% menjadi 0,427%. Dengan 12 pemeriksaan penuh per atap, desainnya tidak menjadi lebih ringan secara terukur. Analisis kami sesudahnya menunjukkan bahwa pemeriksaan itu sendirilah yang memperbaiki prediksi."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
      "label": "Rangkaian perubahan dan tekuk",
      "t": "Kedua hasil beserta intervalnya:"
    },
    {
      "k": "h",
      "t": "Batasan"
    },
    {
      "k": "ul",
      "items": [
        "Rangka memakai sendi ideal, dan sebagian besar batang hanya memikul gaya aksial.",
        "Analisisnya linear. Ada faktor tekuk linear, tetapi tidak ada respons nonlinear.",
        "Tidak ada desain yang diperiksa terhadap standar. Sambungan dan tahap konstruksi tidak disertakan.",
        "Atap dan bebannya sintetis. Hasilnya berlaku untuk pembangkit ini dan jumlah pemeriksaan ini."
      ]
    },
    {
      "k": "note",
      "t": "Desain ini adalah contoh penelitian. Jangan gunakan untuk fabrikasi atau konstruksi."
    },
    {
      "k": "h",
      "t": "Di mana model seperti ini bisa membantu"
    },
    {
      "k": "p",
      "t": "Pemeriksaan statis atap ini berlangsung dalam milidetik dan eksak untuk modelnya, jadi prediksi hanya bisa menghemat sedikit. Menurut kami pembelajaran lebih berpeluang ketika pemeriksaan lambat atau struktur nyatanya tidak pasti. Kasus berikut belum kami uji:"
    },
    {
      "k": "ul",
      "items": [
        "Analisis riwayat waktu nonlinear dan seismik, yang setiap perhitungannya lambat.",
        "Pemantauan kesehatan struktur, ketika sensor memberi banyak data dan sedikit contoh kerusakan."
      ]
    },
    {
      "k": "p",
      "t": "Pencarian pengaku dan pemotongan bersama mungkin kembali sebagai fitur Stabileo, dibangun ulang di atas mesin Rust dengan pemeriksaan standar. Sampai saat itu keduanya tetap di arsip."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cara kami memeriksa hasil solver:"
    }
  ]
};

export default body;
