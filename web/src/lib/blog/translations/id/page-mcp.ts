import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo di asisten AI Anda",
  metaTitle: "Stabileo MCP: analisis struktur di Claude, Codex, dan Cursor",
  description: "Minta portal, pelat, atau gudang kepada Claude, Codex, atau Cursor. Mesin terbuka Stabileo menghitung di komputer Anda dan menggambar diagram di obrolan.",
  eyebrow: "Stabileo MCP · beta",
  lead: "Jelaskan sebuah struktur seperti kepada rekan kerja. Asisten Anda memodelkannya, mesin Stabileo menghitungnya di komputer Anda, dan diagramnya muncul di percakapan. Sebuah tautan membuka model yang sama di Stabileo, agar Anda bisa melanjutkannya di sana.",
  action: {
    label: "Pasang",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Tanyakan seperti ini",
    },
    {
      k: "p",
      t: "Empat pertanyaan sehari-hari, dengan angka yang diberikan Stabileo untuk masing-masing. Hal yang tidak disebutkan, seperti mutu baja atau bresing, ditentukan oleh asisten Anda dan disampaikan kepada Anda. Angka Anda bisa sedikit berbeda.",
    },
    {
      k: "ask",
      t: "Gudang baja bentang 20 m, panjang 30 m, dan tinggi 7 m: kolom HEB 240, batang tepi IPE 200, dan gording UPN 140. Beban mati 0,3 kN/m² dan beban hidup 0,5 kN/m² pada atap. Kombinasikan 1.2D + 1.6L dan tunjukkan gaya aksialnya.",
      answer: "Model dengan 353 batang, lengkap dengan rangka batang, kolom, gording, dan bresing, dihitung dan digambar di obrolan.",
      figures: [
        ["20,7 t", "baja"],
        ["−279,7 kN", "gaya aksial terbesar, pada batang tepi atas"],
        ["51,7 mm", "perpindahan vertikal terbesar akibat 1.2D + 1.6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Diagram gaya aksial gudang pada tampilan yang dibuka Stabileo di dalam obrolan",
      },
    },
    {
      k: "ask",
      t: "Portal bentang 6 m dan tinggi 4 m, kolom HEB 200 terjepit dan balok IPE 300, beban mati 15 kN/m pada balok dan angin 10 kN di puncak. Untuk 1.2D + 1.6W, program lain memberi reaksi vertikal 58,5 kN dan 52 kN, serta 36,3 kN·m di dasar kanan. Apakah kamu setuju?",
      answer: "Setiap angka mendapat penilaiannya sendiri, dengan toleransi yang dipakai untuk menilainya.",
      figures: [
        ["58,5 kN", "sesuai: Stabileo memberi 58,55 kN"],
        ["36,3 kN·m", "besarnya sama, tandanya berlawanan: periksa perjanjian tanda"],
        ["52 kN", "berbeda: Stabileo memberi 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Diagram momen lentur portal akibat 1.2D + 1.6W pada tampilan yang dibuka Stabileo di dalam obrolan",
      },
    },
    {
      k: "ask",
      t: "Rangka batang sejajar bentang 24 m dengan batang tepi HEB 100, memikul 4 kN/m di luar berat sendiri, separuh pada tiap batang tepi. Bandingkan tinggi 1,2 sampai 2,8 m. Berapa tinggi terkecil yang menjaga lendutan di bawah L/500?",
      answer: "Kelima varian dihitung, lendutan dan berat bajanya dibandingkan, dan jawabannya 1,6 m: batasnya 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Pelat 6 × 5 m setebal 16 cm di atas balok 30 × 40 cm, dengan bukaan tangga 1 × 2 m dan beban 5 kN/m² di luar berat sendiri. Berapa lendutannya, dan apa yang terjadi pada momen di samping bukaan?",
      answer: "Dengan ukuran jaring separuhnya, lendutan tetap dan momen di sudut bukaan terus membesar, seperti pada setiap model elemen hingga. Stabileo mengingatkannya: rancang dengan nilai rata-rata pada satu jalur dan kesampingkan nilai puncaknya.",
      figures: [
        ["4,8 mm", "lendutan, dengan jaring 25 cm maupun 12,5 cm"],
        ["11,4 kN·m/m", "momen di tengah bentang, jauh dari bukaan"],
        ["16,6 → 20,0 kN·m/m", "momen di sudut, dari satu jaring ke jaring lainnya"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Peta warna momen lentur pada pelat, dengan puncaknya di salah satu sudut bukaan",
      },
    },
    {
      k: "h",
      t: "Pemasangan",
      id: "install",
    },
    {
      k: "p",
      t: "Gratis selama masa beta, termasuk untuk penggunaan komersial. Tidak perlu akun Stabileo maupun kunci AI. Claude Desktop sudah membawa semua yang diperlukan; asisten lain memerlukan Node.js 20 atau lebih baru.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Unduh ekstensinya.",
          "Buka berkasnya. Jika tidak terjadi apa-apa, seret ke Pengaturan › Ekstensi di Claude Desktop.",
          "Pilih folder untuk model Anda, lalu setujui.",
        ],
        download: "Unduh untuk Claude Desktop",
        terminal: "Tempelkan ini di terminal:",
        cursor: "Tambahkan ke Cursor",
        file: "Atau tambahkan ini di ~/.cursor/mcp.json:",
        copy: "Salin",
        copied: "Tersalin",
        check: "Untuk memeriksa apakah sudah berfungsi:",
        other: "Asisten lain",
        otherText: "Program apa pun yang menjalankan server MCP lokal dapat memulainya dengan perintah ini:",
      },
    },
    {
      k: "h",
      t: "Apa yang disampaikan tentang setiap angka",
    },
    {
      k: "ul",
      items: [
        "Kasus beban atau kombinasi asalnya, dan apakah berat sendiri sudah termasuk.",
        "Apakah mesin membuktikan batas galat angka itu, atau mengapa tidak bisa.",
        "Apakah iterasinya konvergen. Hasil yang tidak setimbang ditandai sebagai demikian.",
        "Di mana nilai maksimumnya: batang dan posisinya, atau titik pada pelat.",
      ],
    },
    {
      k: "h",
      t: "Apa lagi yang bisa dilakukan",
    },
    {
      k: "ul",
      items: [
        "Ragam getar, tekuk, P-Delta, dan spektrum respons, untuk kasus beban atau kombinasi yang Anda sebutkan.",
        "Model SAP2000, ETABS, STAAD.Pro, SAF, dan IFC, masuk dan keluar. Model SAP2000 atau ETABS juga dapat dibandingkan dengan hasil program tersebut.",
        "Laporan perhitungan dalam PDF, dan berkas yang mengulang perhitungan bit demi bit di komputer lain dengan versi yang sama.",
        "Skrip OpenSees, untuk memeriksa hasil dengan mesin lain.",
      ],
    },
    {
      k: "h",
      t: "Ke mana model Anda pergi",
    },
    {
      k: "p",
      t: "Perhitungan berjalan di komputer Anda. Server tidak membuka koneksi ke internet, tidak mengirim data penggunaan, dan hanya menulis di folder yang Anda pilih.",
    },
    {
      k: "note",
      t: "Asisten Anda tetap mengirim percakapan ke penyedianya: apa yang Anda tulis, serta model dan hasil yang diterimanya dari Stabileo. Jika proyeknya rahasia, baca dulu ketentuan penyedia itu.",
    },
    {
      k: "h",
      t: "Apa yang tetap menjadi bagian Anda",
    },
    {
      k: "p",
      t: "Batang, sambungan, dan fondasi tidak diperiksa terhadap standar, dan beban angin atau gempa tidak dibuat. Pemeriksaan standar ada di Stabileo PRO, pada model yang sama. Pertimbangan teknik dan tanggung jawab atas desain tetap pada Anda.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Dokumentasi dan kode sumber",
      t: "Setiap alat, batasannya, dan apa yang sudah diuji:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Untuk bertukar model dengan program lain dari aplikasi:",
    },
  ],
  faqTitle: "Pertanyaan umum",
  faq: [
    {
      q: "Bekerja dengan asisten apa saja?",
      a: "Dengan yang menjalankan server MCP lokal, antara lain Claude Desktop, Claude Code, Codex, Cursor, VS Code, dan Gemini CLI. ChatGPT, Claude, dan Gemini di peramban tidak dapat menjalankan program di komputer Anda, sehingga tidak dapat memakainya.",
    },
    {
      q: "Apakah berbayar?",
      a: "Tidak. Gratis selama masa beta, termasuk untuk penggunaan komersial, dan kodenya terbuka dengan lisensi AGPL-3.0. Asisten Anda memiliki paket dan batasnya sendiri.",
    },
    {
      q: "Apakah saya harus bisa memprogram?",
      a: "Tidak. Di Claude Desktop Anda cukup membuka satu berkas. Asisten lain memerlukan satu perintah yang Anda salin dari halaman ini.",
    },
    {
      q: "Bolehkah hasilnya dipakai dalam proyek?",
      a: "Seperti program analisis lainnya: setelah Anda memeriksa modelnya. Buka di Stabileo, tinjau tumpuan, penampang, beban, dan kombinasi, lalu bandingkan hasil yang menentukan dengan hitungan tangan.",
    },
  ],
};

export default body;
