import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: dari gambar arsitektur ke model struktur",
  "excerpt": "Pratinjau asisten AI yang hadir pada awal 2027: berikan gambar arsitektur sebagai DXF, asisten mengusulkan struktur beton, lalu Anda meninjau, mengubah, dan menganalisisnya di program yang sama.",
  "blocks": [
    {
      "k": "p",
      "t": "Pemodelan gedung beton hampir selalu dimulai dengan cara yang sama: memuat gambar arsitektur, menentukan letak kolom, menghubungkannya dengan balok, menutup pelat, menempatkan tangga dan lift, baru kemudian menganalisis. Langkah inilah yang paling lama dan paling sedikit melibatkan keputusan rekayasa, dan langkah inilah yang kami serahkan kepada Stabileo AI."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Rekaman layar Stabileo PRO: Stabileo AI dinyalakan, gambar DXF sebuah blok hunian dimuat, AI mengusulkan struktur beton di atas gambar, usulan itu diterapkan, diperiksa dalam tampilan potongan per level, dan dianalisis, dengan momen pelat berwarna.",
      "caption": "Seluruh alur kerja pada blok hunian dengan lantai dasar dan tiga lantai atas. Jawaban AI disiapkan lebih dahulu; sisanya adalah aplikasi itu sendiri."
    },
    {
      "k": "h",
      "t": "Cara kerjanya"
    },
    {
      "k": "ol",
      "items": [
        "Buka Stabileo PRO dan nyalakan Stabileo AI.",
        "Muat gambar arsitektur sebagai DXF. Gambar itu menjadi templat di bawah model, dibaca dalam meter.",
        "AI membaca gambar dan mengusulkan struktur: grid kolom, balok dari kolom ke kolom, satu pelat per petak, tangga, dan lift.",
        "Tinjau usulan di atas gambar. Gunakan apa adanya, atau ubah dengan alat biasa.",
        "Analisis. Hasilnya berasal dari solver yang sama dengan yang digunakan seluruh Stabileo."
      ]
    },
    {
      "k": "p",
      "t": "Bersama model, AI menjelaskan apa yang dipahaminya. Dalam video, misalnya, gambar tidak memiliki lift: AI menempatkannya di samping koridor bersama, menyebutkannya dalam jawabannya, dan menyarankan untuk memindahkannya jika arsitek punya tempat lain."
    },
    {
      "k": "table",
      "caption": "Apa yang diusulkan AI untuk blok hunian dalam video.",
      "head": [
        "Elemen",
        "Jumlah"
      ],
      "rows": [
        [
          "Kolom",
          "40"
        ],
        [
          "Balok",
          "96"
        ],
        [
          "Pelat",
          "142"
        ],
        [
          "Dinding pasangan",
          "16"
        ],
        [
          "Tangga",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "AI mengusulkan; solver memutuskan"
    },
    {
      "k": "p",
      "t": "AI hanya membangun model: AI tidak menghitung gaya atau memeriksa penampang. Apa yang diusulkannya tetap di model sebagai kolom, balok, dan pelat biasa yang dapat ditinjau satu per satu, dan analisis dilakukan oleh solver yang sama seperti biasa, yang kami bandingkan dengan solusi terpublikasi dan ribuan uji otomatis. Insinyur tetap yang memutuskan dan menandatangani."
    },
    {
      "k": "h",
      "t": "Posisinya saat ini"
    },
    {
      "k": "p",
      "t": "Stabileo AI sedang dikembangkan dan hadir pada awal 2027 sebagai layanan berbayar; analisis tetap gratis. Kami mengujinya pada gambar nyata berbagai gedung: hunian, kantor, rumah, dan sebuah gereja."
    },
    {
      "k": "p",
      "t": "Dalam video, jawaban AI disiapkan lebih dahulu untuk gambar yang sama, karena fiturnya belum dirilis. Sisanya adalah aplikasi itu sendiri: memuat DXF, templat, draf di atas gambar, meshing pelat, dan analisis."
    },
    {
      "k": "p",
      "t": "Selain DXF, kami menguji pembangunan struktur dari gambar denah lantai dan dari percakapan. Jika Anda ingin mencobanya sebelum dirilis, hubungi kami."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Gagasan di baliknya, dipresentasikan di Konferensi Rekayasa Struktur Argentina:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Mengapa agen AI tidak seharusnya menghitung, dengan contoh yang dikerjakan:"
    }
  ]
};

export default body;
