import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Di mana aturan struktural gagal: 19 makalah terbuka, bukti Lean, dan 149 rekaman gempa",
  "excerpt": "Dengan baja 1,3 % lebih sedikit, disebar mengikuti selubung Legendre, porsi keruntuhan portal 8 lantai di separuh atasnya turun dari 73,2 % ke 3,4 %. Gesekan lebih besar menurunkan batas standar pilar batu. 19 makalah terbuka tentang di mana aturan struktural gagal. Bukan alat desain.",
  "blocks": [
    {
      "k": "p",
      "t": "Ambil portal momen baja 8 lantai yang diidealkan, diproporsikan dengan profil gaya lateral ekivalen ASCE 7-22, lalu guncang hingga runtuh dengan 149 rekaman gerakan tanah. Dengan redaman modal, lantai teratas menentukan keruntuhan pada 108 dari 149 rekaman. Sekarang distribusikan ulang geser desain mengikuti selubung Legendre, dengan hasil baja 1,3 % lebih sedikit. Porsi keruntuhan yang terlokalisasi di separuh atas turun dari 73,2 % menjadi 3,4 %, dan intensitas keruntuhan naik 24,4 %: dibutuhkan guncangan yang lebih kuat untuk merobohkan portal."
    },
    {
      "k": "p",
      "t": "Ambil pilar dari dua blok batu dengan sambungan kering dan naikkan gesekan di antara keduanya. Gesekan yang lebih besar hanya bisa membuat pilar lebih kuat. Namun batas bawah konveks standar untuk beban runtuhnya turun, setidaknya 0,3685, tepat ketika koefisien gesek mencapai 1/√2."
    },
    {
      "k": "p",
      "t": "Letakkan dua bangunan identik berdampingan, keduanya dengan periode 1,0 s. Menurut teori linear keduanya bergerak serempak dan tidak pernah bersentuhan. Biarkan satu tetap elastis, rancang yang lain dengan faktor reduksi kekuatan 6 sehingga meleleh, dan kombinasi akar jumlah kuadrat (SRSS) yang dipakai untuk memisahkan bangunan terlampaui pada 55,7 % hingga 63,1 % dari 149 rekaman gerakan tanah, tergantung model histeretisnya."
    },
    {
      "k": "p",
      "t": "Semua ini berasal dari rilis v8.3.0 riset mekanika struktur kami, yang diterbitkan pada 5 Desember: 19 makalah terbuka oleh Federico Carrone, Bautista Chesta, dan Diego Kingston (FIUBA dan Stabileo), di bawah CC BY 4.0, dengan 18 pustaka Lean 4 yang dibangun tanpa satu pun sorry (62.618 baris, 1.603 deklarasi terbukti) dan, hanya dalam rangkaian utama Makalah 04, 99.028 percobaan gempa nonlinear pada 149 akselerogram terekam. Sepuluh makalah adalah matematika terapan dan verifikasi formal (Jalur 1); sembilan adalah rekayasa struktur, kegempaan, dan geoteknik (Jalur 2). Pembagian ini disengaja. Simulasi saja bisa ditepis sebagai kasus-kasus yang kebetulan dijalankan, dan teorema saja sebagai model yang diidealkan. Bersama-sama, teorema mengatakan di mana sebuah aturan pasti gagal dan seberapa besar, dan rekaman gerakan tanah mengatakan seberapa sering hal itu terjadi."
    },
    {
      "k": "p",
      "t": "Ada 20 rekaman di Zenodo, satu per makalah ditambah arsip lengkap, semuanya akses terbuka. Zenodo menyimpan cuplikan publik lengkap, dan repositori Stabileo di GitHub menampung cermin rilis tanpa berkas internal yang privat."
    },
    {
      "k": "note",
      "t": "Riset, bukan alat desain. Semua ini pracetak: belum ada yang melewati penelaahan sejawat jurnal, dan jurnal yang disebut di bawah adalah sasaran, bukan penerimaan. Tidak ada isinya yang mengubah cara Stabileo menghitung hasil desain."
    },
    {
      "k": "h",
      "t": "Baja lebih sedikit, tanpa keruntuhan lantai teratas, dan sebuah bug di OpenSees"
    },
    {
      "k": "p",
      "t": "Portal momen baja bidang tanpa pengisi yang diidealkan dan diproporsikan dengan profil gaya lateral ekivalen ASCE 7-22 cenderung runtuh di lantai-lantai atasnya. Pada arketipe 8 lantai dengan redaman modal, 73,2 % keruntuhan terlokalisasi di separuh atas, dan lantai teratas saja menentukan pada 108 dari 149 rekaman. Makalah 04 menjelaskan alasannya dengan sepotong matematika klasik."
    },
    {
      "k": "p",
      "t": "Modelkan portal sebagai kontinum geser yang kekakuannya menurun seperti parabola terhadap tinggi, dan ragam getarnya ternyata adalah polinomial Legendre ganjil. Menuju atap, ragam kedua dan ketiga membawa daya ungkit geser lantai 4 dan 8 kali lipat dari ragam pertama. Itu memberikan amplifikasi bentuk tertutup untuk lantai-lantai atas, dan sebuah selubung untuk memproporsikannya. Pada portal 8 lantai dengan redaman modal, mendistribusikan ulang geser dengan selubung itu memangkas lokalisasi keruntuhan di separuh atas dari 73,2 % menjadi 3,4 %, dengan baja 1,3 % lebih sedikit dan intensitas keruntuhan 24,4 % lebih tinggi."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Gambar tiga panel dari Makalah 04: bentuk ragam Legendre yang naik hingga 4 dan 8 kali daya ungkit ragam pertama di atap, diagram batang di mana keruntuhan Lantai 8 turun dari 108 dari 149 menjadi nol, dan peningkatan kapasitas untuk portal 4 hingga 20 lantai.",
      "caption": "Makalah 04. (a) Daya ungkit atap Legendre ganjil: ragam 2 dan 3 mencapai 4× dan 8× daya ungkit geser lantai ragam pertama di atap. (b) Lantai penentu keruntuhan pada portal 8 lantai dengan redaman modal, 149 rekaman: profil ASCE 7-22 menempatkan 108 di Lantai 8; kedua selubung Legendre, yang dengan baja 1,3 % lebih sedikit dan yang menambah baja, tidak menempatkan satu pun di sana. (c) Peningkatan kapasitas dari 4 hingga 20 lantai, dengan selang kepercayaan 95 %."
    },
    {
      "k": "quote",
      "t": "Bajanya tidak perlu bertambah. Bajanya perlu berpindah."
    },
    {
      "k": "p",
      "t": "Selubung lantai atas menghilangkan keruntuhan penentu di lantai teratas (0 dari 149) dari 8 hingga 20 lantai. Selubung ini jelas mengungguli distribusi Chao–Goel–Lee pada 8 dan 12 lantai; pada 20 lantai perbandingannya belum terpecahkan. Dan ini adalah model riset, bukan desain: arketipe-arketipenya mengabaikan geser dasar minimum ASCE 7-22, dan setiap arketipe 20 lantai melampaui batas koefisien stabilitas."
    },
    {
      "k": "p",
      "t": "Analisis dinamik inkremental itu berjalan pada pemecah dinamik nonlinear milik Stabileo sendiri, dengan faktorisasi pita dan pembaruan Woodbury, sehingga diperiksa terhadap pemecah independen, OpenSeesPy 3.8.0. Hasilnya cocok pada 47 dari 48 kasus oracle. Ketidakcocokan dalam rangkaian verifikasi biasanya berarti ada bug dalam kode yang diverifikasi. Yang ini tidak: penyebabnya ada di OpenSees sendiri. IMKBilin::revertToLastCommit() tidak memulihkan kekakuan tangennya, dan rasio simpangan antarlantai puncak lantai keempat pada portal kontrol berubah dari 7,72 % menjadi 10,03 %. Kami menuliskannya sebagai laporan bug untuk OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Laporan bug IMKBilin pada OpenSees 3.8.0",
      "t": "Bug tersebut, cara mereproduksinya, dan portal A/B yang memperlihatkannya:"
    },
    {
      "k": "p",
      "t": "Makalah 03 mempertanyakan batas yang dianggap pasti oleh model portal: dasar yang kaku. Di bawah guncangan berenergi terbatas, membiarkan dasar menjadi kaku adalah limit singular. Energi yang dibutuhkan untuk mencapai suatu perpindahan melonjak setidaknya sebesar rasio massa, dan mekanisme keruntuhan yang diprediksi bisa berbalik."
    },
    {
      "k": "h",
      "t": "Leleh pertama memulai jam keruntuhan"
    },
    {
      "k": "p",
      "t": "Gravitasi membuat portal makin lemah makin jauh ia condong: efek P-Δ. Makalah 01 menyederhanakan masalah ini menjadi satu osilator elastoplastis yang didestabilisasi gravitasi dan mengguncangnya dengan derau putih lemah. Setiap lonjakan melewati leleh meninggalkan pergeseran plastis yang ditahan gravitasi, sehingga keseimbangan bergeser dan lonjakan berikutnya dimulai dari posisi yang lebih jauh: sebuah ratchet. Makalah ini membuktikan bahwa, selama pengerasan tetap di bawah rasio kekakuan gravitasi (α < θ), waktu rata-rata menuju leleh pertama, menuju masuk ke cekungan lari, dan menuju perpindahan runtuh berbagi satu eksponen Freidlin–Wentzell, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "Pada skala eksponensial yang mengatur kejadian langka, mencapai leleh pertama sama mahalnya dengan mencapai keruntuhan."
    },
    {
      "k": "p",
      "t": "Setiap jalur deterministik menuju keruntuhan secara tegas lebih mahal, setidaknya lima kali lebih mahal pada θ = 0,2 tanpa pengerasan. Dan ketika pengerasan kinematik mencapai rasio kekakuan gravitasi, fungsi laju melompat: sebuah transisi fase, dengan penskalaannya sendiri."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Gambar dua panel dari Makalah 01: diagram gaya–perpindahan P-Δ bilinear yang melunak setelah leleh, dan riwayat waktu di mana perpindahan dan memori plastis naik bertahap dari leleh pertama hingga keruntuhan.",
      "caption": "Makalah 01. (a) Histeresis P-Δ bilinear: setelah leleh, gaya pemulih melunak menuju lari gravitasi, dan setiap lonjakan plastis menggeser cabang elastis dan keseimbangannya. (b) Contoh lintasan di bawah derau lemah: leleh pertama, masuk ke cekungan lari, dan keruntuhan, dengan memori plastis yang naik bertahap seperti ratchet."
    },
    {
      "k": "p",
      "t": "Makalah yang sama menunjukkan bahwa pada portal ganda dua lantai, satu angka redistribusi menentukan mana dari dua mekanisme keruntuhan yang terjadi. Makalah 09 mengubah eksponen menjadi probabilitas: batas non-asimtotik pada probabilitas keruntuhan di atas penghalang energi deterministik, dibangun dari ukuran Gaussian di Mathlib."
    },
    {
      "k": "p",
      "t": "Makalah 14 membahas kejadian langka yang lain: balok yang bertumpu pada bantalan yang dipisahkan oleh celah acak. Balok itu menekuk pada beban yang ditentukan oleh satu celah terpanjangnya, setelah setiap celah dikoreksi terhadap kelenturan tetangganya. Buktinya melewati matriks transfer simplektik 4×4 dan rekursi Riccati matriks, dan panjang tekuk terpusat mengikuti hukum nilai ekstrem Gumbel yang digeser oleh kelenturan itu."
    },
    {
      "k": "h",
      "t": "Ketika “konservatif” justru keliru: gesekan, tanah, goyangan, dan isolator"
    },
    {
      "k": "p",
      "t": "Kembali ke pilar batu. Makalah 10 dan 11 mempelajari analisis batas gesek non-asosiatif, jenis yang mengatur pasangan batu sambungan kering, tanah, dan batuan. Pada pilar dua blok, batas bawah konveks standar turun setidaknya 0,3685 tepat ketika gesekan mencapai 1/√2, padahal gesekan yang lebih besar hanya bisa membuat pilar lebih kuat. Penyebabnya adalah kontak tanpa beban yang memungkinkan gelincir terbelah tanpa biaya. Sebuah syarat tanda lokal menghilangkannya, dan sertifikat rasional eksak memberikan batas bawah dari ujung ke ujung."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Gambar dua panel dari Makalah 10: pilar dari dua blok batu di bawah beban lateral, dan grafik beban runtuh terhadap gesekan di mana batas bawah standar turun tiba-tiba pada koefisien gesek 1/√2.",
      "caption": "Makalah 10. (a) Pilar bertopang dua blok. (b) Pengali beban runtuh terhadap gesekan: batas yang diperbaiki mengikuti nilai eksak, batas konveks dasar turun tak kontinu pada μ = 1/√2, dan batas asosiatif melampaui hingga ke zona tidak aman. Titik hijau adalah sertifikat rasional eksak yang diperiksa di Lean."
    },
    {
      "k": "p",
      "t": "Untuk tanah dan batuan, reduksi Davis tahun 1968 ternyata tidak aman pada seluruh rentang sudut dilatasi. Pada rakitan blok yang dapat direproduksi, reduksi itu melebih-lebihkan beban runtuh sebenarnya sebesar 9,1 % dan 16,24 % pada dua di antaranya, sementara plastisitas asosiatif melebih-lebihkannya sebesar 24,3 %."
    },
    {
      "k": "quote",
      "t": "“Konservatif” adalah klaim yang punya rentang. Makalah-makalah ini menemukan di mana rentang itu berakhir."
    },
    {
      "k": "p",
      "t": "Makalah 06 dan 07 mencari energi gerakan tanah terkecil, diukur sebagai intensitas Arias, yang menggulingkan blok goyang yang langsing atau mendorong isolator pendulum gesek ke perpindahan tertentu, atas setiap eksitasi yang mungkin. Untuk blok, infimumnya tepat 2 dalam satuan ternormalisasi untuk restitusi 0 < r ≤ 1/2, didekati dengan guling dalam waktu hingga, dan satu benturan tunggal mengunggulinya untuk setiap r di atas 1/2: sebuah transisi fase."
    },
    {
      "k": "p",
      "t": "Untuk isolator, jumlah pembalikan optimal bertambah melalui kaskade tak hingga transisi orde pertama seiring gesekan menurun. Dorongan monoton optimal di atas μ = 0,37315…, dan ketika gesekan ternormalisasi menuju nol, nilai minimum mendekati 16μ/π, dua kali prediksi linear ekivalen (Den Hartog). Makalah 05 menyatakan hukum umumnya: dalam limit disipasi lemah, linearisasi ekivalen salah menaksir energi yang dibutuhkan untuk kegagalan dengan faktor eksak 2/(α + 1) untuk peredam dengan eksponen kecepatan α. Linearisasi itu konservatif untuk gesekan Coulomb dan peredam fluida sublinear, eksak hanya untuk redaman viskos linear, dan tidak konservatif untuk hambatan superlinear."
    },
    {
      "k": "h",
      "t": "Dua bangunan berdampingan, dan harga tanpa peringatan"
    },
    {
      "k": "p",
      "t": "Di sinilah kedua jalur saling mengunci. Makalah 17 bertanya seberapa jauh dua osilator linear bisa bergerak terpisah di bawah satu spektrum respons, pertanyaan di balik pasal pemisahan bangunan ASCE 7-22 §12.12.2 dan EN 1998-1 §4.4.2.7. Ini adalah masalah ukuran minimum atas ukuran Radon, diselesaikan secara eksak. Dalam limit selubung lambat, masalah ini memiliki bentuk tertutup dalam dua rezim, dengan titik eksplisit di mana aturan SRSS terlampaui, dan ekstremum jari-jari sama adalah √2 kali aturan selisih spektral pembatas."
    },
    {
      "k": "p",
      "t": "Makalah 19 memasukkan asimetri leleh ke pasangan yang sama. Dua bangunan linear identik tidak pernah berbenturan, dan Makalah 17 memberikan zona aman untuk SRSS ketika keduanya berbeda; asimetri leleh menghancurkan pembatalan itu. Makalah ini membuktikan lima teorema eksak dan memeriksanya dengan empat model histeretis: batas operator play universal berlaku dengan 0 pelanggaran dalam 2.384 pasangan rekaman–konfigurasi, dan 0 dalam 1.043 pada studi kedua. Dengan satu bangunan elastis dan yang lain dirancang dengan faktor reduksi kekuatan 6, keduanya dengan periode 1,0 s, SRSS dari puncak yang dicapai terlampaui pada 55,7 % hingga 63,1 % rekaman, tergantung modelnya. DDC linear ekivalen selalu berada di bawah SRSS, dan 1.341 riwayat OpenSeesPy mengonfirmasi kecenderungan itu."
    },
    {
      "k": "quote",
      "t": "Teori linear mengatakan si kembar bergerak serempak. Biarkan salah satunya meleleh, dan aturan pemisahan terlampaui pada sebagian besar rekaman."
    },
    {
      "k": "p",
      "t": "Makalah 16 menghitung harga peringatan itu sendiri: berapa biayanya bagi isolator dengan langkah terbatas untuk melihat gerakan tanah terlambat. Ada langkah tajam di bawahnya upaya kendali kasus terburuk meledak seperti 1/δ. Atas kontinum pulsa dalam makalah, konstantanya tepat v²/4, dua kali nilai untuk dua pulsa ekstrem. Tanpa pratinjau dan dengan langkah 0,25 m, sertifikat rasional eksak menunjukkan biayanya setidaknya 19,80 % di atas pasangan ekstrem inersia murni. Pada 83 rekaman gerakan tanah yang dipisahkan dari desain, pratinjau 2 detik memangkas rasio upaya dari sekitar 8,6 menjadi sekitar 1,5; angka terakhir itu numerik dan bersyarat, bukan teorema."
    },
    {
      "k": "h",
      "t": "Komputer yang memeriksa bukti: mesh, rangka batang, kabel, dan sensor"
    },
    {
      "k": "p",
      "t": "Makalah 08 tidak meminta siapa pun memercayai pemecah elemen hingga. Pemecah yang tidak dipercaya untuk elastisitas tetrahedral kuadratik 3D membangun tegangan seimbang pada pembagian Alfeld, dengan setiap residu keseimbangan tepat nol atas bilangan rasional, dan pemeriksa yang dibuktikan di Lean 4 menerima atau menolaknya. Pemeriksa itu memutar ulang hingga 50.400 sub-tetrahedron (245.889 derajat kebebasan) dalam 33,9 s, dan pada sudut Fichera penghalusan adaptif menurunkan batas galat relatif tersertifikasi dari 51,39 % menjadi 21,38 %."
    },
    {
      "k": "p",
      "t": "Makalah 12 menangani rangka batang berat minimum begitu tekuk Euler disertakan. Jalan pintas yang jelas, menskalakan ulang solusi Michell plastis, menghasilkan desain hingga 39,7 % lebih berat daripada desain layak yang tersertifikasi. Optimalitas global disertifikasi dengan pohon Positivstellensatz bercabang, dan pada rangka batang elastis optimumnya berada pada cabang degenerat yang terlepas dari interior ruang desain."
    },
    {
      "k": "p",
      "t": "Makalah 13 memeriksa superstabilitas Connelly pada tensegritas dalam aritmetika rasional eksak, dengan batas snap-back untuk sepasang kabel yang mengendur. Makalah 15 bertanya apa yang dapat disertifikasi oleh pengukuran getaran. Untuk bangunan geser elastis–plastis sempurna, himpunan lengkap frekuensi alami tidak menetapkan beban runtuh plastis, dan makalah ini membatasi ambiguitasnya secara eksak. Data modal lengkap yang diukur di lantai pertama dan lantai teratas menetapkan setiap rasio kekakuan dan massa hingga skala, tanpa asumsi awal tentang massa. Larik sensor bersebelahan di dasar atau di atap memiliki ambang eksak, dalam jumlah lantai berinstrumen, di mana rekonstruksi kekakuan beralih dari mungkin menjadi mustahil, bila massanya diketahui: massa berinstrumen dan massa total di atas larik untuk larik dasar, massa atap berinstrumen untuk larik atap. Dengan dua ragam terukur dan massa yang diketahui, beban runtuh dapat disertifikasi dengan syarat yang dinyatakan bahkan ketika kekakuan lantai atas tidak dapat dipulihkan. Beberapa kasus diselesaikan dengan bukti interval Krawczyk yang dibawa hingga 55 digit."
    },
    {
      "k": "p",
      "t": "Makalah 02 bertanya kapan limit kaku-plastis dinamik komutatif dengan minimisasi energi pada batang geser teredam. Makalah ini menemukan titik trikritis dekat α = 0,3873 dan celah radiasi yang mematahkan komutativitas, dibuktikan untuk model kontak stasioner tereduksi; hasil PDE kontinum yang bersesuaian masih terbuka. Makalah 18, tentang batas bawah energi untuk leleh biaksial dan torsi diafragma, adalah pracetak kerja awal: makalah ini belum melewati audit buta internal kami, dan hasilnya harus dibaca sebagai draf."
    },
    {
      "k": "h",
      "t": "Dua jalur, sekilas"
    },
    {
      "k": "p",
      "t": "Jalur 1 menyatakan teorema dan membuktikannya, dengan perangkat analisis terapan: deviasi besar, kendali minimaks, dualitas ukuran Radon, matriks transfer simplektik, dan teori spektral invers. Pernyataan berdimensi hingga yang dipilih, yang dipatok dalam pustaka Lean setiap makalah (aljabar, matriks, ketaksamaan energi, dan saksi rasional), dibuktikan lagi di Lean 4, sehingga komputer memeriksa setiap langkahnya. Angka tanpa bentuk tertutup diapit dengan aritmetika interval dengan pembulatan terarah, atau dihitung secara eksak dalam aritmetika rasional. Sebagian besar menyasar jurnal SIAM (SIAP, SICON), JMPS, CMAME, dan Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Jalur 2 berangkat dari sebuah struktur dan aturan yang dipakai insinyur. Modelnya nonlinear: sendi plastis, kontak, gesekan kering, goyangan, aliran non-asosiatif. Gerakan tanahnya terekam, bukan sintetis: Makalah 04 dan 19 memakai 149 rekaman dari 21 gempa antara 1999 dan 2023, dan keduanya diperiksa terhadap OpenSeesPy 3.8.0, sementara Makalah 10 dan 11 bertumpu pada sertifikat rasional eksak dan saksi keruntuhan. Aturan yang diuji disebut pasal demi pasal (ASCE 7-22, Eurocode 8, SRSS, DDC Kasai, linearisasi ekivalen, reduksi Davis), dan ketika salah satunya gagal, makalah mengatakan di mana dan seberapa besar. Sebagian besar menyasar Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics, dan Engineering Structures."
    },
    {
      "k": "table",
      "caption": "Rilis v8.3.0 dalam angka. Setiap pustaka Lean dibangun tanpa satu pun sorry dan hanya memakai aksioma standar propext, Classical.choice, dan Quot.sound.",
      "head": [
        "Butir",
        "Jumlah"
      ],
      "rows": [
        [
          "Makalah",
          "19"
        ],
        [
          "Rekaman Zenodo (19 makalah dan arsip lengkap)",
          "20"
        ],
        [
          "Pustaka Lean 4",
          "18"
        ],
        [
          "Berkas Lean",
          "88"
        ],
        [
          "Deklarasi yang terbukti",
          "1.603"
        ],
        [
          "di antaranya theorem",
          "844"
        ],
        [
          "di antaranya lemma",
          "759"
        ],
        [
          "Baris kode Lean",
          "62.618"
        ],
        [
          "sorry",
          "0"
        ],
        [
          "Akselerogram terekam dalam Makalah 04 dan 19",
          "149"
        ],
        [
          "Gempa asal rekaman tersebut",
          "21"
        ],
        [
          "Uji Stabileo seri utama dalam Makalah 04",
          "99.028"
        ],
        [
          "Total kampanye Makalah 04, dengan 54 uji langkah halus",
          "99.082"
        ],
        [
          "Riwayat OpenSeesPy 3.8.0 dalam Makalah 19",
          "1.341"
        ],
        [
          "Berkas yang di-hash dalam manifes bercap waktu",
          "1.244"
        ]
      ]
    },
    {
      "k": "table",
      "caption": "Jalur 1: matematika terapan, kendali optimal, dan verifikasi formal. Setiap DOI dapat dibuka di doi.org.",
      "head": [
        "Makalah",
        "Pertanyaan",
        "Jurnal sasaran",
        "DOI"
      ],
      "rows": [
        [
          "01",
          "Kapan osilator elastoplastis yang dibebani gravitasi runtuh di bawah guncangan acak yang lemah?",
          "JMPS / SIAP",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Apakah meminimalkan energi eksitasi komut dengan limit plastis-kaku pada batang geser berredaman?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876314"
        ],
        [
          "08",
          "Dapatkah batas galat elemen hingga 3D disertifikasi secara eksak oleh pemeriksa yang diperiksa mesin?",
          "CMAME",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Apa yang dapat dibuktikan tentang probabilitas keruntuhan di atas penghalang energi deterministik?",
          "Structural Safety",
          "10.5281/zenodo.24876348"
        ],
        [
          "12",
          "Apakah rangka batang berbobot minimum dengan tekuk Euler optimal secara global, dan dapatkah hal itu disertifikasi?",
          "SMO",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Apakah suatu tensegritas superstabil, dan seberapa jauh sepasang kabel yang mengendur dapat melenting balik?",
          "IJSS / JSV",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Bagaimana batang di atas tumpuan berjarak acak mengalami tekuk?",
          "SIAP",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Apa yang dapat disertifikasi oleh spektrum getaran lengkap tentang kapasitas beban statis?",
          "SIAP",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Berapa harga yang dibayar isolator berlangkah terbatas karena tidak memiliki pratinjau gempa?",
          "SICON",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Seberapa jauh dua gedung linier dapat bergerak saling menjauh di bawah satu spektrum respons yang sama?",
          "SIAP",
          "10.5281/zenodo.24876375"
        ]
      ]
    },
    {
      "k": "table",
      "caption": "Jalur 2: rekayasa struktur, kegempaan, dan geoteknik, serta arsip lengkap rilis v8.3.0. Setiap DOI dapat dibuka di doi.org.",
      "head": [
        "Makalah",
        "Pertanyaan",
        "Jurnal sasaran",
        "DOI"
      ],
      "rows": [
        [
          "03",
          "Apakah limit kekakuan elastis menuju kaku bersifat reguler ketika energi guncangan terbatas?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Dapatkah selubung geser menghentikan pemusatan keruntuhan di lantai atas pada portal momen baja?",
          "EESD / Engineering Structures",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Kapan linearisasi ekuivalen salah menilai energi gempa yang dibutuhkan untuk keruntuhan?",
          "EESD / Earthquake Spectra",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Berapa intensitas Arias terkecil yang menggulingkan blok bergoyang?",
          "EESD / PRSA",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Berapa intensitas Arias terkecil yang mendorong isolator pendulum gesek hingga perpindahan tertentu?",
          "EESD / SIAP",
          "10.5281/zenodo.24876341"
        ],
        [
          "10",
          "Mengapa batas bawah aman untuk pasangan bata sambungan kering turun saat gesekan naik, dan bagaimana memperbaikinya?",
          "IJSS / CMAME",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Kapan reduksi asosiatif Davis untuk tanah dan batuan tidak aman?",
          "Computers and Geotechnics",
          "10.5281/zenodo.24876355"
        ],
        [
          "18",
          "Batas bawah energi untuk leleh biaksial dan torsi diafragma (pracetak kerja)",
          "Engineering Structures",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Apakah asimetri leleh mematahkan aturan jarak untuk gedung yang berdampingan?",
          "EESD",
          "10.5281/zenodo.24876385"
        ],
        [
          "Arsip lengkap",
          "Cuplikan publik lengkap: naskah dan sumbernya, pustaka Lean, dan skrip verifikasi",
          "—",
          "10.5281/zenodo.24876554"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Apa yang terbukti dan apa yang tidak"
    },
    {
      "k": "ul",
      "items": [
        "Pustaka Lean memeriksa pernyataan berdimensi hingga terpilih yang dipatok: aljabar, matriks, ketaksamaan energi, saksi interval dan rasional, teori ukuran berdimensi hingga. Bagian analitis dan stokastik, seperti estimasi Freidlin–Wentzell dalam Makalah 01, proses Poisson bertanda dalam Makalah 14, dan kekompakan lemah-* dalam Makalah 16, dibuktikan secara manual dalam naskah dan ditandai demikian.",
        "Model-modelnya sengaja diidealkan: osilator, rantai geser, portal arketipe, blok kaku. Batas yang dibuktikan untuk model tersebut bukanlah nilai desain untuk gedung nyata, dan tidak ada di sini yang menggantikan pemeriksaan menurut peraturan.",
        "Pemecah dinamik nonlinear Makalah 04 adalah pemecah riset yang dikembangkan dalam pull request #2740; aplikasi desain tidak menjalankan analisis tersebut.",
        "Makalah 18 adalah pracetak kerja, dan jurnal sasaran hanyalah sasaran."
      ]
    },
    {
      "k": "h",
      "t": "Tempat membaca, memverifikasi, dan menjalankannya"
    },
    {
      "k": "p",
      "t": "Setiap makalah memiliki rekaman Zenodo sendiri dengan naskah, suplemen bila ada, arsip artefak, dan checksum SHA-256. Arsip lengkap adalah cuplikan publik lengkap: naskah dan sumbernya, pustaka Lean, dan skrip verifikasi. Repositori Stabileo di GitHub menampung cermin rilis di research/papers, tanpa berkas internal yang privat. Di stabileo.com/research, 19 makalah ini memiliki bagian sendiri, “Riset orisinal oleh Stabileo”, dengan DOI Zenodo masing-masing dan filter per jalur. Di sana makalah-makalah itu tercantum sebagai “Diusulkan”: dikutip, dan belum ada yang menjadi halaman yang dapat dijalankan."
    },
    {
      "k": "p",
      "t": "Kami belum mengunggah naskahnya ke arXiv atau server pracetak lain, jadi untuk menetapkan kapan naskah itu ada, kami menerbitkan rilis di Zenodo dan menautkan hash kriptografisnya ke Bitcoin. Daftar DOI, ZENODO_DOIS.json, dan manifes yang meng-hash seluruh 1.244 berkas yang diterbitkan dengan SHA-256 diberi cap waktu dengan OpenTimestamps, diajukan ke empat kalender publik independen. Kedua bukti kini terkonfirmasi di Bitcoin, di blok 978935, 978939, dan 978951: siapa pun dapat memeriksa bahwa berkas yang persis sama sudah ada paling lambat pada blok-blok tersebut."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Rilis di repositori Stabileo, dengan pustaka Lean dan program verifikasinya:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "Cara memverifikasi cap waktu",
      "t": "Periksa sendiri bukti OpenTimestamps terhadap Bitcoin:"
    },
    {
      "k": "img",
      "base": "blog/research",
      "w": 1600,
      "h": 1000,
      "alt": "Halaman Stabileo Research, “Research in structural engineering”, dengan catatan “Research, not a design tool” dan entri pertama yang dapat dijalankan, portal Lee (1968), lengkap dengan jalur bebannya.",
      "caption": "stabileo.com/research, tempat 19 makalah ini memiliki bagian sendiri."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Bagaimana Stabileo Research memeriksa makalah yang dijalankannya, dan pengujiannya sendiri:"
    }
  ]
};

export default body;
