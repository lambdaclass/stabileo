import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Alternatif CYPECAD yang gratis dan sumber terbuka, dari denah hingga gambar penulangan",
  "description": "Satu gedung beton lengkap di Stabileo: denah arsitektur, beban sesuai standar, hasil, penulangan otomatis, serta gambar dalam DXF dan PDF.",
  "eyebrow": "Alternatif CYPECAD",
  "lead": "Stabileo adalah perangkat lunak analisis struktur gratis dan sumber terbuka (AGPL-3.0) yang berjalan di browser. Untuk menunjukkan cara kerjanya, kami mengerjakan satu gedung beton bertulang dari awal sampai akhir: dari denah arsitektur dalam DXF hingga 27 lembar gambar struktur dan penulangan, dengan beban sesuai standar, hasil yang diperiksa dengan hitungan tangan, dan penulangan otomatis. Tangkapan layar dan angkanya berasal dari gedung itu, termasuk bagian yang tidak memenuhi syarat. Desain beton masih dalam tahap uji, dan di bagian akhir kami sebutkan kapan CYPECAD tetap menjadi pilihan yang lebih baik.",
  "blocks": [
    {
      "k": "h",
      "t": "Gedungnya"
    },
    {
      "k": "p",
      "t": "Empat lantai berukuran 15 × 9 m di Buenos Aires, dengan toko di lantai dasar dan tiga lantai apartemen: total 540 m². Denah arsitekturnya kami gambar sendiri, dengan dinding, pintu, jendela, dan tangga. Kami memakai standar Argentina CIRSOC, beton H-30, dan baja ADN 420, tanpa beban gempa."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Tampilan 3D penulangan gedung empat lantai: anyaman tulangan pelat, balok dan kolom dengan sengkangnya, dua belas fondasi telapak, dan tangga berwarna magenta",
      "caption": "Sebanyak 9.522 batang tulangan gedung dalam tampilan 3D. Yang magenta adalah tulangan tangga: belum memenuhi syarat, dan aplikasi memisahkannya dari yang lain."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Struktur contoh.",
      "head": [
        "Elemen",
        "Jumlah dan ukuran"
      ],
      "rows": [
        [
          "Grid",
          "6 + 3 + 6 m kali 5 + 4 m, dengan 3,00 m antarlantai"
        ],
        [
          "Kolom",
          "12 buah 30 × 30 cm, dari fondasi hingga atap"
        ],
        [
          "Balok",
          "28 buah 20 × 50 cm, tujuh per lantai"
        ],
        [
          "Pelat",
          "21 panel masif, tebal 15 cm"
        ],
        [
          "Tangga",
          "Tiga tangga bentuk U, satu per tingkat, dengan anak tangga 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Dari denah arsitektur ke struktur"
    },
    {
      "k": "p",
      "t": "Di Pemodel › Gedung, pekerjaan berjalan langkah demi langkah: lantai, kolom dan dinding, balok, pelat, tangga, dan beban. Langkah pertama meminta elevasi dan denah, dalam DXF atau DWG. Berkas kami berisi dua denah berdampingan. Aplikasi memisahkannya, lalu kami menetapkan satu untuk lantai dasar dan satu lagi untuk tiga lantai di atasnya, dengan titik asal yang sama. Denah tetap berada di latar belakang sesuai skala, dan Anda menggambar di atasnya."
    },
    {
      "k": "p",
      "t": "Dengan dinding terlihat, kami menempatkan kolom di pertemuan dinding dan balok pada garis as. Kolom digambar sekali dan naik hingga level yang dipilih, dan apa yang digambar di Floor 1 berulang di lantai yang ditandai sama. Tangga dihitung terpisah: potongannya tampil saat Anda mendefinisikannya, proporsi anak tangganya diperiksa, dan reaksinya diteruskan ke balok."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO dengan denah arsitektur di latar belakang dan dua belas kolom 30 kali 30 di pertemuan dinding, di samping panel Gedung",
      "caption": "Dua belas kolom di atas denah lantai dasar. Di kanan, langkah-langkahnya dan daftar yang sudah digambar."
    },
    {
      "k": "p",
      "t": "Alur yang sama menerima pelat rusuk satu arah, pelat wafel, pelat berongga, pelat komposit, dan pelat pascatarik, dinding, serta kolom baja atau kayu. Semua yang digambar di denah langsung muncul di model 3D."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Model 3D gedung dengan kolom, balok, pelat, dan tangga, garis as bernomor, serta level dari lantai dasar hingga atap",
      "caption": "Model yang sudah selesai, dengan garis as dan level gedung."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI juga dapat mengusulkan struktur dari denah:"
    },
    {
      "k": "h",
      "t": "2. Beban, menurut standar"
    },
    {
      "k": "p",
      "t": "Di Beban, Anda memilih standar dan melengkapi data yang khusus untuk proyek. Kami memasukkan screed 8 cm, ubin, dan plafon (1,77 kN/m²), 2,00 kN/m² beban hidup hunian ditambah 0,75 untuk partisi ringan, serta angin dengan V = 45 m/s dan eksposur B. Dinding masuk sebagai beban garis pada balok: 6,5 kN/m di tiap lantai dan 1,5 kN/m untuk parapet atap."
    },
    {
      "k": "p",
      "t": "Sebelum mengubah model, aplikasi menampilkan keadaan sebelum dan sesudah. Di sini dihasilkan 164 kombinasi, 98 untuk kekuatan dan 66 untuk kemampuan layan, dengan 32 kasus angin yang mencakup arah, tekanan dalam, dan torsi. Aplikasi juga merinci asumsi yang dipakai, apa yang tidak dicakup, dan perhitungan setiap nilai beserta pasalnya. Beban yang dimasukkan sendiri tetap dipertahankan."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Dialog pembuatan beban otomatis menurut standar dengan tabel sebelum dan sesudah, kasus yang perlu diperhatikan, asumsi, dan apa yang tidak dicakup",
      "caption": "Rencana beban sebelum diterapkan. Ada peringatan bahwa beban ditambahkan ke kasus yang sudah berisi beban. Pada model ini memang itu yang kami inginkan, karena dinding dan tangga sudah ada di sana."
    },
    {
      "k": "p",
      "t": "Pembuat beban ini bekerja dengan standar CIRSOC, Eurocode dengan dan tanpa lampiran Inggris, ASCE 7, serta standar Brasil, Meksiko, Kolombia, Peru, Cile, Ekuador, Bolivia, India, Turki, Pakistan, Bangladesh, Vietnam, dan Indonesia."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Status setiap standar, negara demi negara:"
    },
    {
      "k": "h",
      "t": "3. Hasil, dibandingkan dengan hitungan tangan"
    },
    {
      "k": "p",
      "t": "Analisisnya tiga dimensi: pelat dibagi menjadi jaring elemen pelat dan setiap lantai bekerja sebagai diafragma kaku. Yang pertama kami periksa adalah keseimbangan. Kami menjumlahkan berat gedung dengan tangan dan membandingkannya dengan reaksi dua belas fondasi."
    },
    {
      "k": "table",
      "caption": "Beban vertikal, dijumlahkan dengan tangan, dalam kN. Reaksi dari program memberikan hasil yang sama: 5.474,41 kN beban mati dan 1.534,40 kN beban hidup.",
      "head": [
        "Beban",
        "Perhitungan",
        "Jumlah"
      ],
      "rows": [
        [
          "Pelat",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Screed, ubin, dan plafon",
          "540 m² × 1,77 kN/m², pada empat level",
          "955,80"
        ],
        [
          "Balok",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Kolom",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Dinding dan parapet",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Tangga",
          "Reaksi lengan tangga pada balok",
          "135,61"
        ],
        [
          "Total beban mati",
          "",
          "5.474,41"
        ],
        [
          "Beban hidup",
          "540 m² × 2,75 kN/m² + 49,40 kN dari tangga",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Dua penyederhanaan berada di sisi aman: bukaan tangga memikul beban pelat selain tangganya, dan atap memikul beban hidup lantai hunian."
    },
    {
      "k": "p",
      "t": "Setelah itu kami melihat perpindahan: 4,7 mm simpangan lateral akibat angin untuk tinggi 12 m, dan lendutan pelat paling besar 8,1 mm akibat 1,2 D + 1,6 L. Ini nilai elastis dengan penampang tidak retak. Setiap kasus, setiap kombinasi, dan selubungnya dapat dilihat dalam 3D dan tabel, serta diekspor ke Excel."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Model 3D berjaring dengan diagram momen lentur balok dan kolom untuk kombinasi 1,2 D plus 1,6 L",
      "caption": "Momen lentur akibat 1,2 D + 1,6 L, pada model berjaring."
    },
    {
      "k": "p",
      "t": "Jaring pelat berukuran 1 m. Kami mengulang analisis dan desain dengan 0,5 m: kolom dan fondasi mendapat tulangan yang sama, sedangkan pada balok dan pelat selisihnya satu batang atau satu tingkat jarak. Dengan kedua jaring, elemen yang memenuhi syarat tetap sama."
    },
    {
      "k": "h",
      "t": "4. Penulangan seluruh gedung"
    },
    {
      "k": "p",
      "t": "Lembar beton mengambil 98 kombinasi kekuatan dan mengusulkan tulangan balok, kolom, pelat, fondasi, dan tangga menurut standar yang dipilih, di sini CIRSOC 201-2025. Setiap baris menampilkan batang tulangan, sengkang, rasio antara gaya dan kapasitas, serta pemeriksaan yang menentukan. Usulan baru masuk ke proyek setelah Anda menerapkannya."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Yang diusulkan aplikasi untuk gedung ini.",
      "head": [
        "Elemen",
        "Memenuhi",
        "Tulangan"
      ],
      "rows": [
        [
          "Balok",
          "28 dari 28",
          "Tulangan menerus Ø10 dan Ø12, tulangan tambahan di tumpuan dan lapangan, sengkang Ø8 setiap 12,5 hingga 22,5 cm"
        ],
        [
          "Kolom",
          "48 dari 48",
          "8 Ø12, rasio tulangan 1,00 %, sengkang Ø6 setiap 17,5 cm"
        ],
        [
          "Pelat",
          "21 dari 21",
          "Ø8 setiap 15 hingga 17,5 cm"
        ],
        [
          "Fondasi telapak",
          "12 dari 12",
          "Ø16 setiap 20 cm, pada telapak 175 × 175 × 35 hingga 280 × 280 × 45 cm"
        ],
        [
          "Lengan tangga",
          "0 dari 6",
          "Ø8 setiap 10 cm, tetapi tebalnya kurang 5,7 cm"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Di samping lembar dapat dibuka hingga tiga tampilan gedung yang sama: denah, tulangan dan lendutan pelat, fondasi, portal sepanjang garis as, atau tulangan dalam 3D. Klik sebuah elemen pada tampilan, dan barisnya terbuka."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Lembar balok dengan 28 balok gedung, tulangan, sengkang, rasio, dan status OK, di samping portal as 2 dengan diagram momen pada keempat levelnya",
      "caption": "Lembar balok dan, di sampingnya, portal as 2 dengan momennya. Di bawah, penghitung mengingatkan bahwa enam lengan tangga masih harus diselesaikan."
    },
    {
      "k": "p",
      "t": "Setiap elemen dapat dibuka dan diubah: tulangan menerus, tulangan tambahan per tumpuan dan per bentang, sengkang per zona. Pada setiap perubahan, lembar menggambar ulang uraian tulangan dan mengulang pemeriksaan, lengkap dengan pasal dan hitungan langkah demi langkah. Sebuah garis baca bergerak sepanjang balok dan memberikan nilai di setiap titik: di V5, 2,00 m dari kolom C10, momennya 42,5 kN·m dan kapasitasnya 57,4 kN·m. Jika tidak ada tulangan yang cukup, aplikasi menyarankan penampang atau mutu beton yang memenuhi syarat."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Detail balok V5: tampak samping dengan tulangan A sampai E dan sengkangnya, diagram momen dan geser dengan nilai terhadap kapasitasnya, dan pembacaan di x = 2,00 m",
      "caption": "Balok V5. Di atas, tulangan dengan tanda dan panjangnya. Di bawah, momen dan geser berwarna, kapasitas dengan garis putus-putus, dan pembacaan di 2,00 m."
    },
    {
      "k": "p",
      "t": "Pada kolom, setiap kombinasi adalah satu titik di diagram interaksi, dalam dua bidang dan dalam 3D. Di lantai dasar, C6 mencapai 42 % kapasitasnya pada kombinasi terberat, dan aplikasi menunjukkan bahwa untuk gaya tersebut penampang 25 × 25 cm juga cukup."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Lembar kolom C6 dengan diagram interaksi N–Mx, N–My, dan Mx–My, permukaan 3D, penampang pada kapasitasnya, dan rangka tulangan di sampingnya",
      "caption": "Kolom C6 di lantai dasar: kombinasi di dalam diagram interaksi, penampang pada kapasitasnya, dan tulangannya di samping."
    },
    {
      "k": "p",
      "t": "Pada pelat, satu tampilan menunjukkan semua tulangan di denah dan tampilan lain menunjukkan tingkat pemanfaatannya. Di level pertama, titik yang paling terbebani adalah tumpuan di atas balok V2, sebesar 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Denah pelat level pertama dengan tulangan bawah dan atas yang digambar, masing-masing dengan tanda, diameter, jarak, dan panjang",
      "caption": "Pelat level pertama: tulangan bawah dan atas, dengan tanda, jarak, dan panjang."
    },
    {
      "k": "p",
      "t": "Seragamkan menggabungkan tulangan yang mirip dan mendesain ulang seluruh struktur untuk memeriksanya. Dengan biaya tambahan yang diizinkan 10 %, di sini susunan tulangan yang berbeda akan turun dari 19 menjadi 11 dan tanda tulangan dari 133 menjadi 111, dengan baja 2,3 % lebih banyak. Untuk contoh ini kami mempertahankan usulan semula."
    },
    {
      "k": "p",
      "t": "Tangga diserahkan kepada perencana. Lembar menggambar setiap tangga secara utuh dan memeriksanya dengan bentang 3,70 m, sampai tepi bordes. Untuk lentur, Ø8 setiap 10 cm sudah cukup, tetapi lengan tangga setebal 15 cm sedangkan tebal minimum tanpa menghitung lendutan adalah 20,7 cm. Pelat dapat dipertebal, balok bordes ditambahkan, atau tebal 15 cm dibuktikan dengan hitungan lendutan. Sampai saat itu, aplikasi menghitungnya di bagian bawah setiap lembar, mewarnainya magenta di 3D, dan tidak memasukkannya ke gambar."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Potongan tangga lantai dasar: lengan pertama dengan sembilan anak tangga, bordes, tumpuan, ukuran, dan tulangan Ø8 bernomor, serta lengan kedua berwarna abu-abu",
      "caption": "Tangga lantai dasar: lengan pertama dengan bordes, tumpuan, dan tulangannya, serta lengan kedua berwarna abu-abu."
    },
    {
      "k": "p",
      "t": "Untuk fondasi, aplikasi membandingkan lima susunan dengan daya dukung izin tanah yang sama. Kami memasukkan 150 kPa, nilai yang diasumsikan: nilai sebenarnya berasal dari penyelidikan tanah. Dua belas fondasi telapak setempat memenuhi syarat dengan 21,6 m³ beton, dan fondasi menerus dengan 47,5 m³. Fondasi rakit dan tiang, dengan data bawaan, masih memiliki elemen yang tidak memenuhi syarat."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Lembar fondasi dengan daya dukung izin tanah, perbandingan lima susunan fondasi, dan di sampingnya denah dengan anyaman tulangan dua belas fondasi",
      "caption": "Lima fondasi berdampingan, dan tulangan dua belas telapak di denah. Pilihan yang diterapkan masuk ke 3D, jadwal pembengkokan, dan gambar."
    },
    {
      "k": "p",
      "t": "Selain CIRSOC 201, tersedia standar beton untuk Amerika Serikat, Uni Eropa, Britania Raya, Spanyol, Italia, Brasil, Meksiko, Kolombia, Cile, Peru, India, Turki, Bangladesh, dan Indonesia. CIRSOC 201 dan IS 456 dari India sudah dibandingkan dengan contoh soal yang diterbitkan. Yang lain memiliki pengujiannya sendiri dan masih menunggu langkah itu."
    },
    {
      "k": "h",
      "t": "5. Gambar struktur dan penulangan"
    },
    {
      "k": "p",
      "t": "Gambar menyusun lembar berukuran A3, A1, atau A0, dengan level dan jenis elemen yang Anda pilih, lalu mengunduhnya dalam satu zip: satu DXF per lembar dan satu PDF berisi semuanya. Yang berulang digambar satu kali beserta jumlahnya: 48 ruas kolom cukup dalam empat gambar dan dua belas fondasi dalam enam gambar. Gedung ini menghasilkan 27 lembar A1: 19 untuk balok dan denah struktur, tiga untuk kolom, tiga untuk pelat, dan dua untuk fondasi."
    },
    {
      "k": "p",
      "t": "Lembar pertama memuat bahan, selimut beton, serta panjang penyaluran dan sambungan lewatan. Di denah struktur, tulangan ditulis di sepanjang setiap balok, dan denah fondasi memberikan ukuran serta elevasi setiap telapak."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Gambar hasil ekspor: denah struktur Floor 1 dengan garis as, ukuran, dan tulangan yang ditulis di sepanjang setiap balok",
      "caption": "Denah struktur Floor 1. Cuplikan lembar E-01, skala 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Gambar hasil ekspor: denah fondasi dengan garis as dan dua belas telapak, masing-masing dengan ukuran, elevasi, dan jarak dari garis as",
      "caption": "Denah fondasi, diukur dari garis as. Cuplikan lembar E-26, skala 1:50."
    },
    {
      "k": "p",
      "t": "Lembar balok memuat tampak samping, uraian tulangan, potongan, dan daftar tulangan."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Gambar hasil ekspor: tampak samping balok V5 dengan sengkangnya dan uraian tulangan A sampai E yang diberi ukuran",
      "caption": "Tampak samping dan uraian tulangan balok V5. Cuplikan lembar E-05, skala 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Gambar hasil ekspor: daftar tulangan balok V5 dengan tanda, diameter, sketsa, jumlah, panjang, dan berat",
      "caption": "Daftar tulangan balok yang sama: 97,9 kg baja."
    },
    {
      "k": "p",
      "t": "Yang tidak memenuhi syarat tidak ikut digambar. Saat mengekspor, aplikasi menyebutkan enam lengan tangga dan tidak menggambarnya. Selama modul masih dalam tahap uji, setiap lembar memuat peringatan itu di samping kepala gambar."
    },
    {
      "k": "p",
      "t": "Jadwal pembengkokan merangkum seluruh gedung: 11.007 kg baja dalam 9.337 batang, tanpa tangga, sekitar 20 kg per meter persegi. Dengan sisa potongan 10 %, pesanannya 12.108 kg. Jadwal ini diekspor ke CSV dan ke BVBS, format yang dibaca mesin pembengkok."
    },
    {
      "k": "h",
      "t": "Coba pada gedung yang mirip"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Buka gedungnya di Stabileo PRO",
      "t": "Pustaka Stabileo PRO memuat gedung beton empat lantai lain dengan beban yang sudah dibuat. Buka, tekan Hitung, lalu lanjutkan ke Lembar beton:"
    },
    {
      "k": "h",
      "t": "Kapan CYPECAD tetap menjadi pilihan yang lebih baik"
    },
    {
      "k": "ul",
      "items": [
        "Jika Anda akan memakai hasilnya tanpa pemeriksaan lain. Tinjauan internal menemukan kesalahan pada pembuatan beban otomatis dan pada desain beton, dan perbaikannya masih berjalan. Aplikasi memberi tahu hal ini dan meminta pemeriksaan independen.",
        "Jika Anda memerlukan perangkat lunak yang sudah dipakai puluhan tahun, atau yang sudah ditinjau insinyur berlisensi yang independen. Tinjauan itu belum dilakukan.",
        "Jika Anda perlu tahu seberapa dekat hasil kedua program. Kami tidak menghitung gedung ini di CYPECAD.",
        "Jika kantor Anda bertukar berkas CYPECAD. Stabileo tidak membuka maupun menulisnya.",
        "Jika gedungnya sangat besar. Analisis berjalan di memori browser, dan jaring yang rapat dengan banyak kasus angin dapat menghabiskannya."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Beban otomatis dan desain beton sedang diaudit",
      "t": "Kesalahan yang masih terbuka dipublikasikan satu per satu:"
    },
    {
      "k": "note",
      "t": "CYPECAD adalah merek dagang CYPE Ingenieros. Stabileo tidak berafiliasi dengan CYPE dan tidak didukung oleh CYPE. Gedung di halaman ini dan denah arsitekturnya kami buat sendiri."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cara kami memeriksa hasil, dan di mana pemeriksaan berhenti:"
    }
  ],
  "faqTitle": "Pertanyaan yang sering diajukan",
  "faq": [
    {
      "q": "Apakah Stabileo membuka berkas CYPECAD?",
      "a": "Tidak. Stabileo membuka gambar DXF dan DWG, model IFC, berkasnya sendiri, dan templat Excel. Untuk memindahkan gedung, Anda bisa mulai dari denah arsitektur yang sama."
    },
    {
      "q": "Apakah Stabileo dan CYPECAD memberikan hasil yang sama?",
      "a": "Kami belum mengukurnya. Untuk gedung di halaman ini, kami memeriksa keseimbangan dengan hitungan tangan dan mengulang analisis dengan jaring yang lebih rapat. Model batang kami bandingkan dengan program lain di halaman STAAD.Pro dan halaman keandalan."
    },
    {
      "q": "Apa yang dilakukan aplikasi sendiri, dan apa yang saya putuskan?",
      "a": "Aplikasi membuat beban, menganalisis, mengusulkan tulangan, dan menyusun lembar gambar. Anda menentukan letak kolom dan balok, penampang, data proyek, dan daya dukung tanah, lalu menerapkan atau mengubah setiap tulangan."
    },
    {
      "q": "Bolehkah saya menyerahkan gambar apa adanya?",
      "a": "Periksa dulu, seperti pada program apa pun. Saat ini gambar memuat peringatan bahwa modul masih dalam tahap uji, dan tanggung jawab tetap ada pada tenaga ahli yang menandatanganinya."
    },
    {
      "q": "Apakah Stabileo benar-benar gratis?",
      "a": "Program inti, untuk analisis struktur di browser, bersifat sumber terbuka dan gratis untuk semua orang. Modul desain sesuai standar gratis untuk universitas dan untuk siapa pun yang membantu kami mengujinya. Stabileo AI berbayar untuk semua orang, termasuk universitas, dengan langganan Stabileo+. Jika Anda memakai kunci sendiri dari penyedia AI, penyedia itulah yang menagih Anda dan Stabileo+ tidak diperlukan."
    },
    {
      "q": "Apakah berjalan di Mac atau Linux?",
      "a": "Ya. Stabileo berjalan di peramban modern mana pun, di sistem operasi apa pun."
    }
  ]
};

export default body;
