import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Alternatif STAAD.Pro yang gratis dan sumber terbuka, diuji pada contoh-contohnya sendiri",
  "description": "Empat contoh STAAD.Pro dibangun ulang di Stabileo dan dianalisis di kedua program, nilai demi nilai: apa yang sama, dan dari mana setiap perbedaan berasal.",
  "eyebrow": "Alternatif STAAD.Pro",
  "lead": "Stabileo adalah perangkat lunak analisis struktur gratis dan sumber terbuka (AGPL-3.0) yang berjalan di peramban Anda, tanpa instalasi, kunci lisensi, atau akun. Kami mengambil empat contoh yang disertakan dengan STAAD.Pro, membangunnya ulang di Stabileo node demi node, menganalisisnya di kedua program, dan membandingkan 229.866 nilai. Reaksi, translasi node, gaya aksial, momen, dan torsi sama di setiap titik. Sedikit perbedaan yang tersisa ada pada gaya geser dan rotasi, dan di bawah kami tunjukkan asal masing-masing: untuk gaya geser di dalam bentang, nilai Stabileo-lah yang eksak. Anda dapat membukanya dari halaman ini dan membandingkannya sendiri.",
  "blocks": [
    {
      "k": "h",
      "t": "Empat contoh STAAD.Pro, dianalisis di kedua program"
    },
    {
      "k": "p",
      "t": "Setiap contoh dibangun ulang dari berkas masukan STAAD (.std) oleh sebuah skrip: geometri dan penomoran yang sama, tumpuan, rilis, offset dan orientasi batang, material, penampang berdasarkan properti yang dinyatakan, kasus beban, beban, dan kombinasi. Beban yang dihasilkan STAAD sendiri, seperti gaya seismik atau beban luasan yang sudah didistribusikan ke balok, dimasukkan sebagai beban yang diterapkan STAAD. Kemudian kedua program menganalisis setiap model dan skrip kedua membandingkan setiap nilai: reaksi, perpindahan dan rotasi setiap node, dan enam gaya batang di 13 titik sepanjang setiap batang, untuk setiap kasus beban dan kombinasi."
    },
    {
      "k": "table",
      "caption": "Stabileo terhadap STAAD.Pro pada contoh-contohnya, diukur pada 3 Desember 2026. Toleransi: 0,5 % untuk gaya dan 1 % untuk perpindahan, dengan batas bawah 0,01 kN, 0,05 kN·m, 0,01 mm, dan 10⁻⁷ rad.",
      "head": [
        "Contoh STAAD.Pro",
        "Di Stabileo",
        "Nilai dibandingkan",
        "Dalam toleransi",
        "Sisanya"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Validasi 06: portal baja bidang, 5 lantai",
          "2076",
          "2076",
          "Tidak ada"
        ],
        [
          "Steel Framed Warehouse Example",
          "Validasi 02: gudang ringan dengan rangka atap",
          "28962",
          "28962",
          "Tidak ada"
        ],
        [
          "Area Loads Example",
          "Validasi 07: portal beton empat lantai dengan beban lantai",
          "18648",
          "18345",
          "277 gaya geser di dalam bentang, di mana nilai Stabileo sama dengan nilai eksak dan nilai STAAD menyimpang hingga 1,8 %; 26 rotasi node yang berbeda kurang dari 0,7 mikroradian"
        ],
        [
          "Cabled stayed Tower Example",
          "Validasi 05: menara rangka dengan kabel penahan",
          "180180",
          "179604",
          "576 gaya geser pada kabel penahan yang hanya menahan tarik, di mana STAAD melaporkan gaya geser tanpa momen yang menyertainya"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Perbedaannya, satu per satu"
    },
    {
      "k": "ul",
      "items": [
        "Gaya geser di dalam bentang (Area Loads Example): dengan mengintegrasikan beban setiap balok secara manual, gaya geser Stabileo sama dengan nilai eksak di ke-277 titik dan nilai STAAD menyimpang 0,5 % sampai 1,8 %. Pada balok 72, misalnya, 5,96 m dari node awalnya gaya geser eksaknya −16,33 kN, Stabileo memberikan −16,33 kN dan STAAD −16,68 kN. Momen kedua program sama di setiap titik.",
        "Rotasi node (Area Loads Example): berbeda kurang dari 0,7 mikroradian. Balok dalam contoh ini dianalisis dengan deformasi geser, dan Stabileo juga menyertakannya dalam gaya ujung jepit akibat beban bentang. Pada balok uji dengan beban yang sama, Stabileo sama dengan solusi eksak hingga enam angka.",
        "Gaya geser pada kabel penahan (Cabled stayed Tower Example): kabel penahan hanya menahan tarik. Dengan angin pada kabel, STAAD melaporkan gaya geser yang bervariasi sepanjang batang tetapi momen nol, padahal gaya geser seperti itu selalu disertai momen. Stabileo memperlakukannya sebagai batang rangka, hanya dengan gaya aksial, dan gaya aksial itu sama dengan milik STAAD di setiap titik."
      ]
    },
    {
      "k": "h",
      "t": "Buka di Stabileo PRO"
    },
    {
      "k": "p",
      "t": "Ini adalah contoh dasar yang disertakan dengan STAAD.Pro, dimodelkan satu banding satu. Setiap tautan membuka model di Stabileo PRO, di tab baru, dan menganalisisnya. Buka berkas yang sama di STAAD.Pro dan Anda dapat membandingkan node atau batang mana pun berdampingan: penomorannya sama, dengan Z ke atas alih-alih Y ke atas dan satuan SI."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Buka validasi 06 di Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, portal dua bentang lima lantai di bawah gaya seismik yang dihasilkan STAAD:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Buka validasi 02 di Stabileo PRO",
      "t": "Steel Framed Warehouse Example, tiga portal dengan rangka atap, gording, dan bracing:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Buka validasi 07 di Stabileo PRO",
      "t": "Area Loads Example, gedung beton dengan lantai tidak beraturan, diafragma kaku, dan beban lantai:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Buka validasi 05 di Stabileo PRO",
      "t": "Cabled stayed Tower Example, menara setinggi 57,6 m yang ditahan delapan belas kabel penahan yang hanya menahan tarik:"
    },
    {
      "k": "h",
      "t": "Cakupan perbandingan"
    },
    {
      "k": "ul",
      "items": [
        "Desain menurut peraturan: contoh-contoh itu juga menjalankan desain baja dan beton STAAD. Bagian itu tidak direproduksi; perbandingan mencakup analisis.",
        "Berkas STAAD: Stabileo belum dapat membuka berkas .std. Contoh-contoh ini diterjemahkan oleh skrip di luar aplikasi."
      ]
    },
    {
      "k": "h",
      "t": "Alat pemodelan dan ekspor hasil"
    },
    {
      "k": "p",
      "t": "Contoh-contoh itu menggunakan alat yang dipakai pengguna STAAD setiap hari, dan alat yang digunakannya ada di Stabileo PRO. Pengecualiannya adalah gaya seismik contoh pertama, yang dihasilkan menurut GB 50011 Tiongkok, yang di sini dimasukkan sebagai beban yang diterapkan."
    },
    {
      "k": "ul",
      "items": [
        "Geometri: ulangi sepanjang vektor atau mengelilingi sumbu, dengan batang penghubung antarsalinan; cermin; putar; pecah batang di titik persilangan; gabungkan batang segaris; nomori ulang berdasarkan posisi; isi lubang dengan pelat.",
        "Batang: rilis dan ujung semi-kaku, offset ujung dalam sumbu global atau lokal, sudut putar penampang, penampang berdasarkan properti yang dinyatakan, dan batang yang hanya menahan tarik, hanya menahan tekan, atau dibiarkan tidak aktif.",
        "Model: grup bernama, diafragma lantai kaku, tumpuan pegas, beban luasan yang didistribusikan ke balok berdasarkan luas tributari, dan berat sendiri per kasus dengan faktor dan arahnya sendiri.",
        "Analisis: kombinasi beban, P-Delta per kombinasi, tekuk, modal, dan spektrum respons.",
        "Hasil: buku kerja proyek Excel dengan reaksi, perpindahan, gaya ujung batang dan gaya sepanjang setiap batang, lendutan, selubung, nilai maksimum, dan statika untuk setiap kasus dan kombinasi (tabel yang dibaca perbandingan ini), serta laporan perhitungan."
      ]
    },
    {
      "k": "h",
      "t": "Kapan belum cocok"
    },
    {
      "k": "ul",
      "items": [
        "Jika Anda membutuhkan cakupan peraturan desain dan rekam jejak puluhan tahun dari program komersial yang mapan: desain menurut peraturan di Stabileo masih dalam pengembangan.",
        "Jika perusahaan Anda mensyaratkan perangkat lunak yang ditinjau secara independen oleh insinyur berlisensi: peninjauan itu belum dilakukan."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro adalah merek dagang Bentley Systems. Stabileo tidak berafiliasi dengan atau didukung oleh Bentley. Contoh-contoh disebutkan namanya agar Anda dapat menemukannya; model di halaman ini adalah buatan kami sendiri."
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
      "q": "Bisakah Stabileo membuka berkas STAAD.Pro?",
      "a": "Belum. Contoh di halaman ini diterjemahkan dari berkas masukan STAAD oleh skrip di luar aplikasi. Stabileo membuka gambar DXF dan IFC, berkasnya sendiri, dan templat Excel."
    },
    {
      "q": "Apakah Stabileo dan STAAD.Pro memberikan hasil yang sama?",
      "a": "Pada empat contoh yang kami bandingkan, reaksi, translasi node, gaya aksial, momen, dan torsi sama di setiap titik, dalam 0,5 % untuk gaya dan 1 % untuk perpindahan. Perbedaan yang tersisa ada pada beberapa gaya geser dan rotasi, dan halaman ini menjelaskan asal masing-masing."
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
