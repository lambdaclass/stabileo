import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 makalah terbuka: teorema yang terbukti dan rekaman gempa nyata",
  "excerpt": "Kami menerbitkan 19 makalah riset mekanika struktur di bawah CC BY 4.0, dengan 18 pustaka pembuktian Lean 4. Sepuluh matematika terapan dan verifikasi formal; sembilan rekayasa struktur, kegempaan, dan geoteknik. Apa temuan tiap jalur, dan apa yang bukan: alat desain.",
  "blocks": [
    {
      "k": "p",
      "t": "Pada 5 Desember kami menerbitkan rilis v8.3.0 dari riset mekanika struktur kami: 19 naskah karya Federico Carrone, Bautista Chesta, dan Diego Kingston (FIUBA dan Stabileo), lengkap dengan pembuktian, program verifikasi, dan datanya. Ada 20 rekaman di Zenodo, satu per makalah ditambah arsip lengkap, semuanya akses terbuka di bawah CC BY 4.0. Zenodo menyimpan cuplikan publik yang lengkap, sedangkan repositori Stabileo di GitHub memuat cermin rilis tersebut tanpa berkas internal yang privat."
    },
    {
      "k": "note",
      "t": "Riset, bukan alat desain. Semua ini pracetak: belum ada yang melewati penelaahan sejawat jurnal, dan jurnal yang disebut di bawah adalah sasaran, bukan penerimaan. Tidak ada isinya yang mengubah cara Stabileo menghitung hasil desain."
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
      "k": "h",
      "t": "Dua jenis makalah"
    },
    {
      "k": "p",
      "t": "Ke-19 makalah dibagi menurut apa yang diklaim dan bagaimana klaim itu diperiksa, bukan menurut topik. Sepuluh adalah matematika terapan: makalah ini bertanya apa yang benar secara eksak tentang suatu model mekanis dan menjawabnya dengan teorema, konstanta tajam, dan, untuk pernyataan berdimensi hingga tertentu, pembuktian yang diperiksa komputer. Sebagian besar ditulis untuk jurnal SIAM (SIAP, SICON), JMPS, CMAME, dan Structural and Multidisciplinary Optimization. Sembilan adalah rekayasa: makalah ini bertanya apa yang terjadi pada portal, isolator, pasangan bata, dan tanah di bawah gempa terekam atau beban nyata, dan di mana aturan praktik gagal. Jawabannya berupa simulasi nonlinier pada gerakan tanah terekam, sertifikat eksak, pemecah kedua yang independen bila relevan, dan pasal-pasal peraturan itu sendiri. Sebagian besar ditulis untuk Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics, dan Engineering Structures."
    },
    {
      "k": "p",
      "t": "Gempa muncul di kedua jalur, dan justru itulah maksud pembagiannya. Makalah 17 membuktikan seberapa jauh dua gedung linier dapat bergerak saling menjauh di bawah satu spektrum respons yang sama; Makalah 19 membawa pertanyaan yang sama ke gedung yang meleleh dan 149 gerakan tanah terekam, lalu menemukan di mana jawaban linier tidak lagi berlaku."
    },
    {
      "k": "h",
      "t": "Jalur 1: apa yang benar secara eksak"
    },
    {
      "k": "p",
      "t": "Makalah Jalur 1 menyatakan sebuah teorema lalu membuktikannya. Alatnya adalah alat analisis terapan: deviasi besar, kontrol minimaks, dualitas ukuran Radon, matriks transfer simplektik, dan teori spektral invers. Pernyataan berdimensi hingga tertentu, yang dipatok dalam pustaka Lean tiap makalah (aljabar, matriks, ketaksamaan energi, dan saksi rasional), dibuktikan ulang dalam Lean 4, sehingga komputer memeriksa setiap langkahnya. Bilangan yang tidak dapat ditulis dalam bentuk tertutup diapit dengan aritmetika interval berpembulatan terarah, atau dihitung secara eksak dalam aritmetika rasional. Setiap makalah menyebutkan pernyataan mana yang diperiksa mesin dan mana yang dibuktikan secara manual."
    },
    {
      "k": "table",
      "caption": "Jalur 1: matematika terapan, kontrol optimal, dan verifikasi formal.",
      "head": [
        "Makalah",
        "Pertanyaan",
        "Jurnal sasaran"
      ],
      "rows": [
        [
          "01",
          "Kapan osilator elastoplastis yang dibebani gravitasi runtuh di bawah guncangan acak yang lemah?",
          "JMPS / SIAP"
        ],
        [
          "02",
          "Apakah meminimalkan energi eksitasi komut dengan limit plastis-kaku pada batang geser berredaman?",
          "IJSS / JMPS"
        ],
        [
          "08",
          "Dapatkah batas galat elemen hingga 3D disertifikasi secara eksak oleh pemeriksa yang diperiksa mesin?",
          "CMAME"
        ],
        [
          "09",
          "Apa yang dapat dibuktikan tentang probabilitas keruntuhan di atas penghalang energi deterministik?",
          "Structural Safety"
        ],
        [
          "12",
          "Apakah rangka batang berbobot minimum dengan tekuk Euler optimal secara global, dan dapatkah hal itu disertifikasi?",
          "SMO"
        ],
        [
          "13",
          "Apakah suatu tensegritas superstabil, dan seberapa jauh sepasang kabel yang mengendur dapat melenting balik?",
          "IJSS / JSV"
        ],
        [
          "14",
          "Bagaimana batang di atas tumpuan berjarak acak mengalami tekuk?",
          "SIAP"
        ],
        [
          "15",
          "Apa yang dapat disertifikasi oleh spektrum getaran lengkap tentang kapasitas beban statis?",
          "SIAP"
        ],
        [
          "16",
          "Berapa harga yang dibayar isolator berlangkah terbatas karena tidak memiliki pratinjau gempa?",
          "SICON"
        ],
        [
          "17",
          "Seberapa jauh dua gedung linier dapat bergerak saling menjauh di bawah satu spektrum respons yang sama?",
          "SIAP"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Makalah 01: pada osilator elastoplastis yang didestabilisasi gravitasi (P-Δ) dan diguncang derau putih lemah, leleh pertama menyalakan jam keruntuhan. Waktu rata-rata hingga leleh pertama, hingga memasuki cekungan tak terkendali, dan hingga mencapai perpindahan runtuh memiliki satu eksponen Freidlin–Wentzell yang sama, S = c(1 − θ)·Fy·qy, selama pengerasan tetap di bawah rasio kekakuan gravitasi (α < θ). Setiap lintasan deterministik menuju keruntuhan menuntut biaya yang lebih besar secara tegas, sedikitnya lima kali lipat pada θ = 0,2 tanpa pengerasan. Ketika pengerasan kinematik mencapai rasio kekakuan gravitasi, fungsi laju melonjak: sebuah transisi fase dengan penskalaannya sendiri. Untuk portal ganda dua lantai, satu angka redistribusi menentukan mekanisme keruntuhan mana dari dua yang terjadi.",
        "Makalah 14: balok yang bertumpu pada bantalan yang dipisahkan celah acak mengalami tekuk pada beban yang ditentukan oleh satu celah terpanjangnya, setelah tiap celah dikoreksi terhadap kelenturan tetangganya. Pembuktiannya melalui matriks transfer simplektik 4×4 dan rekursi Riccati matriks, dan panjang tekuk terpusat mengikuti hukum nilai ekstrem Gumbel yang digeser oleh kelenturan tersebut.",
        "Makalah 15: untuk gedung geser elastis–plastis sempurna, himpunan lengkap frekuensi alami tidak menentukan beban runtuh plastis, dan makalah ini membatasi ambiguitas tersebut secara eksak. Data modal lengkap yang diukur di lantai pertama dan lantai teratas memang menentukan setiap rasio kekakuan dan massa hingga faktor skala, tanpa asumsi awal tentang massa. Susunan sensor berurutan di dasar atau di atap memiliki ambang eksak, dalam jumlah lantai yang diinstrumentasi, tempat rekonstruksi kekakuan beralih dari mungkin menjadi mustahil, dengan massa yang diketahui: massa yang diinstrumentasi dan massa total di atas susunan untuk susunan di dasar, massa atap yang diinstrumentasi untuk susunan di atap. Dengan dua ragam terukur dan massa yang diketahui, beban runtuh dapat disertifikasi di bawah syarat yang dinyatakan, bahkan ketika kekakuan lantai atas tidak dapat dipulihkan. Beberapa kasus diselesaikan dengan pembuktian interval Krawczyk hingga 55 digit.",
        "Makalah 16: harga minimaks eksak karena tidak memiliki pratinjau pada isolator berlangkah terbatas. Ketika gerakan tanah terlihat terlambat, ada langkah tajam yang di bawahnya upaya kontrol kasus terburuk membengkak seperti 1/δ. Pada kontinum pulsa dalam makalah ini konstantanya tepat v²/4, dua kali nilai untuk dua pulsa ekstrem. Tanpa pratinjau dan dengan langkah 0,25 m, sertifikat rasional eksak menunjukkan biayanya sedikitnya 19,80% di atas pasangan ekstrem inersia murni. Pada 83 gerakan tanah terekam yang disisihkan dari desain, pratinjau 2 detik memangkas rasio upaya dari sekitar 8,6 menjadi sekitar 1,5; angka terakhir itu numerik dan bersyarat.",
        "Makalah 17: perpindahan relatif terbesar dua osilator linier di bawah satu spektrum respons merupakan masalah ukuran minimum atas ukuran Radon, yang diselesaikan secara eksak. Pada limit selubung lambat masalah ini memiliki bentuk tertutup dalam dua rezim, dengan titik eksplisit tempat aturan akar jumlah kuadrat (SRSS) terlampaui, dan ekstremum berjari-jari sama bernilai √2 kali aturan selisih spektral limit. Pasal jarak antargedung dalam ASCE 7-22 §12.12.2 dan EN 1998-1 §4.4.2.7 adalah pertanyaan ini.",
        "Makalah 08: batas galat terjamin untuk elastisitas tetrahedral kuadratik 3D, dihitung secara eksak. Pemecah yang tidak dipercaya menyusun tegangan seimbang pada pembagian Alfeld, dengan setiap residu kesetimbangan tepat nol atas bilangan rasional; pemeriksa yang dibuktikan dalam Lean 4 menerima atau menolaknya. Pemeriksa itu memutar ulang hingga 50.400 sub-tetrahedron (245.889 derajat kebebasan) dalam 33,9 s, dan pada sudut Fichera penghalusan adaptif menurunkan batas galat relatif tersertifikasi dari 51,39% menjadi 21,38%.",
        "Makalah 12: rangka batang berbobot minimum setelah tekuk Euler diperhitungkan. Desain yang diskalakan ulang dari solusi Michell plastis ternyata hingga 39,7% lebih berat daripada desain layak yang tersertifikasi. Optimalitas global disertifikasi dengan pohon Positivstellensatz bercabang, dan pada rangka batang elastis titik optimum berada pada cabang degenerasi yang terlepas dari bagian dalam ruang desain.",
        "Makalah 02, 09, dan 13: kapan limit plastis-kaku dinamis komut dengan minimisasi energi pada batang geser berredaman, dengan titik trikritis dekat α = 0,3873 dan celah radiasi yang mematahkan komutasi, dibuktikan untuk model kontak stasioner tereduksi sementara hasil PDE kontinum yang bersesuaian masih terbuka (02); batas non-asimtotik untuk probabilitas keruntuhan di atas penghalang energi deterministik, dibangun dari ukuran Gauss Mathlib (09); dan superstabilitas Connelly pada tensegritas yang diperiksa dalam aritmetika rasional eksak, dengan batas lenting balik untuk sepasang kabel yang mengendur (13)."
      ]
    },
    {
      "k": "h",
      "t": "Jalur 2: apa yang terjadi di bawah gempa nyata"
    },
    {
      "k": "p",
      "t": "Makalah Jalur 2 berangkat dari sebuah struktur dan sebuah aturan yang dipakai para insinyur. Modelnya nonlinier: sendi plastis, kontak, gesekan kering, goyangan, aliran non-asosiatif. Gerakan tanahnya terekam, bukan sintetis: Makalah 04 dan 19 memakai 149 rekaman dari 21 gempa antara 1999 dan 2023. Makalah 04 dan 19 diperiksa terhadap pemecah independen, OpenSeesPy 3.8.0, dan analisis dinamis inkremental Makalah 04 berjalan pada pemecah nonlinier milik Stabileo sendiri, dengan faktorisasi pita dan pembaruan Woodbury. Makalah 10 dan 11 justru bertumpu pada sertifikat rasional eksak dan saksi keruntuhan. Aturan yang diuji disebutkan pasal demi pasal: ASCE 7-22, Eurocode 8, SRSS, DDC Kasai, linearisasi ekuivalen, reduksi Davis. Ketika sebuah aturan gagal, makalahnya menyebutkan di mana dan seberapa besar."
    },
    {
      "k": "table",
      "caption": "Jalur 2: rekayasa struktur, kegempaan, dan geoteknik.",
      "head": [
        "Makalah",
        "Pertanyaan",
        "Jurnal sasaran"
      ],
      "rows": [
        [
          "03",
          "Apakah limit kekakuan elastis menuju kaku bersifat reguler ketika energi guncangan terbatas?",
          "IJSS / JMPS"
        ],
        [
          "04",
          "Dapatkah selubung geser menghentikan pemusatan keruntuhan di lantai atas pada portal momen baja?",
          "EESD / Engineering Structures"
        ],
        [
          "05",
          "Kapan linearisasi ekuivalen salah menilai energi gempa yang dibutuhkan untuk keruntuhan?",
          "EESD / Earthquake Spectra"
        ],
        [
          "06",
          "Berapa intensitas Arias terkecil yang menggulingkan blok bergoyang?",
          "EESD / PRSA"
        ],
        [
          "07",
          "Berapa intensitas Arias terkecil yang mendorong isolator pendulum gesek hingga perpindahan tertentu?",
          "EESD / SIAP"
        ],
        [
          "10",
          "Mengapa batas bawah aman untuk pasangan bata sambungan kering turun saat gesekan naik, dan bagaimana memperbaikinya?",
          "IJSS / CMAME"
        ],
        [
          "11",
          "Kapan reduksi asosiatif Davis untuk tanah dan batuan tidak aman?",
          "Computers and Geotechnics"
        ],
        [
          "18",
          "Batas bawah energi untuk leleh biaksial dan torsi diafragma (pracetak kerja)",
          "Engineering Structures"
        ],
        [
          "19",
          "Apakah asimetri leleh mematahkan aturan jarak untuk gedung yang berdampingan?",
          "EESD"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Makalah 04: portal momen baja planar tanpa dinding pengisi yang diidealkan, yang diproporsikan dengan profil gaya lateral ekuivalen ASCE 7-22, cenderung runtuh di lantai-lantai atasnya. Kontinum geser dengan kekakuan parabolik memiliki polinomial Legendre ganjil sebagai ragamnya, yang menghasilkan amplifikasi bentuk tertutup untuk lantai atas. Pada arketipe 4 hingga 20 lantai, 149 rekaman, dan 99.028 uji Stabileo seri utama, yang diperiksa terhadap OpenSeesPy: pada portal 8 lantai dengan redaman modal, redistribusi gaya geser memangkas pemusatan keruntuhan di separuh atas dari 73,2% menjadi 3,4%, dengan baja 1,3% lebih sedikit dan intensitas runtuh 24,4% lebih tinggi. Selubung lantai atas menghilangkan keruntuhan lantai teratas yang menentukan (0 dari 149) dari 8 hingga 20 lantai. Selubung ini jelas mengungguli distribusi Chao–Goel–Lee pada 8 dan 12 lantai; pada 20 lantai perbandingannya belum terselesaikan. Arketipe ini menghilangkan gaya geser dasar minimum ASCE 7-22, dan setiap arketipe 20 lantai melampaui batas koefisien stabilitas, sehingga semuanya model riset, bukan desain yang memenuhi peraturan.",
        "Makalah 19: dua gedung linier yang identik tidak pernah berbenturan, dan Makalah 17 memberikan zona aman bagi SRSS ketika keduanya berbeda. Asimetri leleh menghancurkan pembatalan itu. Makalah ini membuktikan lima teorema eksak dan memeriksanya dengan empat model histeretik: batas universal operator play berlaku dengan 0 pelanggaran pada 2.384 pasangan rekaman–konfigurasi (dan 0 pada 1.043 dalam studi kedua). Dengan satu gedung elastis dan yang lain didesain untuk faktor reduksi kekuatan 6, keduanya berperiode 1,0 s, SRSS dari puncak yang tercapai terlampaui pada 55,7% hingga 63,1% rekaman, tergantung modelnya; DDC linier-ekuivalen selalu berada di bawah SRSS; dan 1.341 riwayat OpenSeesPy menegaskan kecenderungan itu.",
        "Makalah 06 dan 07: energi gerakan tanah terkecil, diukur sebagai intensitas Arias, yang menggulingkan blok bergoyang yang langsing, atau mendorong isolator pendulum gesek hingga perpindahan tertentu, atas setiap eksitasi yang mungkin. Untuk blok, infimumnya tepat 2 dalam satuan ternormalisasi untuk restitusi 0 < r ≤ 1/2, didekati oleh penggulingan dalam waktu hingga, dan satu tumbukan tunggal mengunggulinya untuk setiap r di atas 1/2: sebuah transisi fase. Untuk isolator, jumlah pembalikan optimal bertambah melalui kaskade tak hingga transisi orde pertama ketika gesekan berkurang; dorongan monoton optimal di atas μ = 0,37315…, dan ketika gesekan ternormalisasi menuju nol, nilai minimum mendekati 16μ/π, dua kali prediksi linier-ekuivalen (Den Hartog).",
        "Makalah 10 dan 11 mempelajari analisis batas gesek non-asosiatif. Pada pilar pasangan bata dua blok, batas bawah konveks standar turun sedikitnya 0,3685 tepat ketika gesekan mencapai 1/√2, padahal gesekan yang lebih besar hanya dapat membuat pilar lebih kuat. Penyebabnya adalah kontak tanpa beban yang memungkinkan gelincir terpisah tanpa biaya; syarat tanda lokal menghilangkannya, dan sertifikat rasional eksak memberikan batas bawah ujung ke ujung. Untuk tanah dan batuan, reduksi Davis tahun 1968 ternyata tidak aman pada seluruh rentang sudut dilatansi: pada susunan blok yang dapat direproduksi, reduksi ini melebihkan beban runtuh sebenarnya sebesar 9,1% dan 16,24% pada dua sudut di antaranya, sementara plastisitas asosiatif melebihkannya sebesar 24,3%.",
        "Makalah 03 dan 05: di bawah guncangan berenergi terbatas, membiarkan dasar menjadi kaku adalah limit singular: energi yang dibutuhkan untuk mencapai suatu perpindahan melonjak sedikitnya sebesar rasio massa, dan mekanisme keruntuhan yang diprediksi dapat berbalik (03). Pada limit disipasi lemah, linearisasi ekuivalen salah menilai energi yang dibutuhkan untuk keruntuhan dengan faktor eksak 2/(α + 1) untuk peredam dengan eksponen kecepatan α: konservatif untuk gesekan Coulomb dan peredam fluida sub-linier, eksak hanya untuk redaman viskos linier, tidak konservatif untuk hambatan super-linier (05).",
        "Makalah 18 adalah pracetak kerja tahap awal. Makalah ini belum melewati audit buta internal kami, dan hasilnya sebaiknya dibaca sebagai draf."
      ]
    },
    {
      "k": "h",
      "t": "Mengapa kedua jalur saling melengkapi"
    },
    {
      "k": "p",
      "t": "Simulasi saja hanya menunjukkan bahwa suatu aturan gagal pada kasus-kasus yang dijalankan. Teorema menunjukkan di mana aturan itu pasti gagal dan seberapa besar, lalu simulasi pada rekaman nyata menunjukkan seberapa sering hal itu terjadi dalam praktik. Kedua jalur sengaja dipasangkan: Makalah 17 membuktikan gambaran jarak linier dan Makalah 19 menunjukkan bahwa pelelehan mematahkannya; Makalah 05 membuktikan hukum kegagalan linearisasi ekuivalen pada disipasi lemah dan Makalah 07 menemukan nilai minimum pendulum gesek mendekati dua kali nilai linier-ekuivalennya ketika gesekan menuju nol; Makalah 10 dan 11 membuktikan mengapa reduksi Davis dan relaksasi konveks gagal serta memberikan batas tersertifikasi yang tidak gagal."
    },
    {
      "k": "p",
      "t": "Pekerjaan rekayasa ini juga memperkaya perangkat lunaknya. Makalah 04 berjalan pada pemecah dinamis nonlinier Stabileo, yang cocok dengan OpenSeesPy 3.8.0 pada 47 dari 48 kasus acuan. Satu-satunya ketidakcocokan berasal dari bug di OpenSees sendiri: IMKBilin::revertToLastCommit() tidak memulihkan kekakuan tangennya, dan rasio simpangan antarlantai puncak di lantai keempat pada portal terkendali berubah dari 7,72% menjadi 10,03%. Kami menuliskannya sebagai laporan bug untuk OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Laporan bug IMKBilin pada OpenSees 3.8.0",
      "t": "Bug tersebut, cara mereproduksinya, dan portal A/B yang memperlihatkannya:"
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
        "Pemecah dinamis nonlinier Makalah 04 ada di pull request #2740 dan belum masuk ke main. Aplikasi tidak menjalankan analisis tersebut.",
        "Makalah 18 adalah pracetak kerja, dan jurnal sasaran hanyalah sasaran."
      ]
    },
    {
      "k": "h",
      "t": "Di mana menemukannya"
    },
    {
      "k": "p",
      "t": "Setiap makalah memiliki rekaman Zenodo sendiri dengan naskah, suplemen bila ada, arsip artefak, dan checksum SHA-256. Arsip lengkap adalah cuplikan publik yang utuh: naskah beserta sumbernya, pustaka Lean, dan skrip verifikasi. Repositori Stabileo di GitHub memuat cermin rilis di research/papers, tanpa berkas internal yang privat, dan ke-19 makalah tercantum dalam katalog di stabileo.com/research sebagai “Proposed” (diusulkan): makalah itu dikutip di sana, dan belum ada yang menjadi halaman yang dapat dijalankan. Daftar DOI dan manifes yang meng-hash setiap berkas yang diterbitkan diberi cap waktu dengan OpenTimestamps, dikirim ke empat kalender publik independen yang menambatkannya di Bitcoin."
    },
    {
      "k": "table",
      "caption": "Ke-20 rekaman Zenodo dari rilis v8.3.0. Setiap DOI dapat dibuka di doi.org.",
      "head": [
        "Makalah",
        "Jalur",
        "DOI"
      ],
      "rows": [
        [
          "Arsip lengkap",
          "Keduanya",
          "10.5281/zenodo.24876554"
        ],
        [
          "01",
          "Matematika",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Matematika",
          "10.5281/zenodo.24876314"
        ],
        [
          "03",
          "Rekayasa",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Rekayasa",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Rekayasa",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Rekayasa",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Rekayasa",
          "10.5281/zenodo.24876341"
        ],
        [
          "08",
          "Matematika",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Matematika",
          "10.5281/zenodo.24876348"
        ],
        [
          "10",
          "Rekayasa",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Rekayasa",
          "10.5281/zenodo.24876355"
        ],
        [
          "12",
          "Matematika",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Matematika",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Matematika",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Matematika",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Matematika",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Matematika",
          "10.5281/zenodo.24876375"
        ],
        [
          "18",
          "Rekayasa",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Rekayasa",
          "10.5281/zenodo.24876385"
        ]
      ]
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
      "caption": "stabileo.com/research, tempat ke-19 makalah bergabung dengan katalog."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Bagaimana Stabileo Research memeriksa makalah yang dijalankannya, dan pengujiannya sendiri:"
    }
  ]
};

export default body;
