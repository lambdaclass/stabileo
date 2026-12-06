import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Bredt atau Saint-Venant: teori torsi mana yang berlaku, dan berapa harga pilihan yang salah",
  "excerpt": "Untuk keempat tabung lingkaran dalam tabel, Bredt meremehkan puncak eksak permukaan luar τₒ. Perbandingan dengan rata-rata sepanjang dinding memiliki penyebut yang berbeda. Kasus 15% berada di luar asumsi dinding tipis.",
  "blocks": [
    {
      "k": "p",
      "t": "Tiga rumus berbeda memberikan tegangan geser akibat torsi. Untuk penampang yang sama, hasilnya dapat berbeda hingga beberapa orde besaran, dan mana yang berlaku bergantung pada jenis dinding penampang."
    },
    {
      "k": "p",
      "t": "Untuk tabung lingkaran, Saint-Venant dan Cauchy berimpit. Bredt dapat meremehkan puncak luar dan melebihkan rata-rata sepanjang dinding."
    },
    {
      "k": "h",
      "t": "Ketiga rumus"
    },
    {
      "k": "ul",
      "items": [
        "Cauchy, τ = T·r / Iₚ. Hanya untuk penampang lingkaran, dan di situ eksak: itu satu-satunya kasus ketika penampang datar tetap datar. Tegangan bertambah linear terhadap jari-jari, dari minimum di sisi dalam hingga maksimum di sisi luar.",
        "Bredt, τ = T / (2·Aₘ·t). Untuk sel tertutup berdinding tipis tunggal. Torsi dipikul oleh aliran geser yang bersirkulasi mengelilingi luas yang dilingkupi. Aₘ adalah luas yang dilingkupi garis tengah dinding, bukan oleh sisi luarnya; mencampuradukkan keduanya adalah kesalahan umum.",
        "Saint-Venant, τmax ≈ |T|·t / J dengan J = (1/3)·Σb·t³. Untuk penampang berdinding tipis terbuka. Tanpa lintasan tertutup, aliran harus berbalik arah melintasi tebal, itulah sebabnya tebal muncul berpangkat tiga."
      ]
    },
    {
      "k": "note",
      "t": "Saint-Venant sering disajikan sebagai \"teori penampang terbuka\", padahal ia adalah teori umum, dan dua lainnya adalah kasus khusus darinya dengan solusi bentuk tertutup. Pada penampang lingkaran, solusinya persis sama dengan Cauchy, karena simetri lingkaran berarti penampang tidak mengalami pilin. Pada sel tertutup berdinding tipis tunggal, rumus Bredt mendekati solusinya."
    },
    {
      "k": "h",
      "t": "Puncak luar dan rata-rata sepanjang dinding"
    },
    {
      "k": "p",
      "t": "Untuk tabung lingkaran, tegangan geser eksak berubah linear terhadap jari-jari. Bredt memperkirakan rata-rata pada dinding tipis. Tabel membandingkan perkiraan itu dengan tegangan eksak pada permukaan luar, τₒ."
    },
    {
      "k": "table",
      "caption": "Tabung lingkaran berongga: seberapa jauh Bredt berada di bawah nilai eksak, menurut tebal dinding relatif.",
      "head": [
        "t / rₘ",
        "Contoh (rₘ = 50 mm)",
        "τ Bredt / τ eksak",
        "Bredt lebih rendah sebesar"
      ],
      "rows": [
        [
          "0.05",
          "dinding 2,5 mm",
          "0.976",
          "2.4 %"
        ],
        [
          "0.10",
          "dinding 5,0 mm",
          "0.955",
          "4.5 %"
        ],
        [
          "0.20",
          "dinding 10,0 mm",
          "0.918",
          "8.2 %"
        ],
        [
          "0.50",
          "dinding 25,0 mm",
          "0.850",
          "15.0 %"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Bredt lebih rendah pada keempat kasus. Untuk tabung dengan dinding 5 mm dan jari-jari rata-rata 50 mm, yang menurut kaidah praktis umum masih dihitung berdinding tipis, tegangan sebenarnya 4,7% lebih tinggi daripada yang dihitung. Dengan dinding 10 mm, 8,9%."
    },
    {
      "k": "quote",
      "t": "Pada t/rₘ = 0,50: Bredt/τₒ = 0,85 dan Bredt/τmean = 1,0625."
    },
    {
      "k": "p",
      "t": "Selisih 4,5% tidak menonjol dalam pemeriksaan desain, sehingga batang yang gagal dapat tampak memenuhi."
    },
    {
      "k": "img",
      "base": "blog/torsion-tube",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic dengan kantilever CHS 105×5 di bawah torsi 1 kN·m. Panel penampang terbuka pada Torsi: T = 1,00 kN·m, τmax = 13,34 MPa, J = 393,7 cm⁴, berlabel “Lingkaran — eksak”, diikuti tiga teori dimulai dari Saint-Venant.",
      "caption": "Tabung dari tabel di Stabileo: 13,34 MPa, dengan setiap teori terdaftar di bawahnya beserta rumusnya."
    },
    {
      "k": "embed",
      "query": "example=torsion-tube&inspect=1&open=torsion",
      "label": "Tabung yang sama di Stabileo: kantilever CHS 105×5 di bawah torsi 1 kN·m. Panel terbuka pada Torsi dan menampilkan Cauchy 13,34 MPa dan Bredt 12,73 MPa, yaitu 95% dari tabel di atas. Geser titiknya atau ubah penampangnya dan ketiga nilai diperbarui."
    },
    {
      "k": "h",
      "t": "Membuka dinding mengubah orde besaran"
    },
    {
      "k": "p",
      "t": "Di antara teori yang tumpang tindih, selisihnya beberapa persen. Antara dinding tertutup dan terbuka, selisihnya beberapa orde besaran. Ambil tabung persegi 100×100 mm dengan dinding 5 mm lalu belah memanjang: luasnya, beratnya, dan hampir seluruh kekakuan lenturnya tetap."
    },
    {
      "k": "table",
      "caption": "Tabung persegi 100×100×5 yang sama, tertutup dan dengan belahan memanjang, di bawah torsi 1 kN·m.",
      "head": [
        "",
        "Tertutup",
        "Terbelah",
        "Faktor"
      ],
      "rows": [
        [
          "J [mm⁴]",
          "4,286,875",
          "15,833",
          "271"
        ],
        [
          "τ [MPa]",
          "11.08",
          "315.79",
          "29"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Kekakuan torsi turun dengan faktor 271 dan tegangan naik dengan faktor 29. Profil kanal C dan tabung persegi dengan berat yang sama berperilaku sangat berbeda dalam torsi."
    },
    {
      "k": "note",
      "t": "Pilin tertahan dapat menimbulkan tegangan normal longitudinal dan mendistribusikan ulang geser."
    },
    {
      "k": "h",
      "t": "Apa yang dilakukan Stabileo dengan ini"
    },
    {
      "k": "p",
      "t": "Stabileo menampilkan ketiganya, masing-masing dengan rumus, suku-sukunya, dan nilainya. Yang tidak berlaku juga ditampilkan, beserta alasannya. Dan ketika dua teori sah untuk penampang yang sama, ia menunjukkan selisih di antara keduanya alih-alih diam-diam memilih salah satu."
    },
    {
      "k": "p",
      "t": "Titik berat, pusat geser, dan inti pusat ditangani dengan cara yang sama: dihitung langkah demi langkah, terlihat penuh, pada poligon penampang yang sebenarnya, bukan dari rumus untuk setiap bentuk."
    },
    {
      "k": "note",
      "t": "Untuk melihatnya, buka editor, gambar atau pilih sebuah batang, lalu buka Lanjutan → Analisis penampang → Torsi. Untuk tabung lingkaran Anda akan melihat Cauchy dan Bredt berdampingan, dengan persentase selisih di antara keduanya. Untuk profil kanal C Anda akan melihat Bredt ditandai tidak berlaku, beserta alasannya."
    },
    {
      "k": "h",
      "t": "Singkatnya"
    },
    {
      "k": "ol",
      "items": [
        "Apakah dinding membentuk satu sel tertutup berdinding tipis? Bredt, dengan Aₘ diukur pada garis tengah. Penampang multisel memerlukan aliran geser setiap sel.",
        "Apakah terbuka? Saint-Venant, dan tebal masuk berpangkat tiga: dinding yang paling tebal menentukan.",
        "Apakah lingkaran? Gunakan solusi lingkaran eksak. Bandingkan perkiraan Bredt dengan tegangan yang diperlukan pada lokasi dinding yang ditinjau.",
        "Apakah pilin dikekang? Maka Saint-Venant saja tidak cukup."
      ]
    },
    {
      "k": "p",
      "t": "Bagaimanapun, catat teori mana yang Anda gunakan bersama nilainya."
    },
    {
      "k": "link",
      "slug": "bars-or-finite-elements",
      "t": "Pertanyaan yang sama (teori mana yang berlaku, dan berapa harga pilihan yang salah) muncul saat memilih antara batang portal dan elemen hingga:"
    },
    {
      "k": "note",
      "t": "Angka-angka dalam tulisan ini berasal dari solusi bentuk tertutup untuk penampang yang disebutkan: tabung lingkaran berongga dengan Aₘ pada garis tengah, dan tabung persegi 100×100×5 dengan J tertutup dari Bredt dan J terbuka dari Saint-Venant. Anda dapat mereproduksinya di Stabileo dengan penampang yang sama."
    }
  ]
};

export default body;
