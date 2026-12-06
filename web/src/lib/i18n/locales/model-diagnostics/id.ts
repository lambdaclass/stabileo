import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "Pegas nodal harus sesuai dengan kekakuan tanah dasar, pengaturan uplift, dan kekangan horizontal setiap pelat. Tinjau pelat dan terapkan ulang pengaturan pondasinya.",
  "foundation.mixedSoilSelection": "Satu cangkang individual dan satu pelat pegas utuh berbagi titik simpul pondasi. Pisahkan penetapannya atau pilih pelat utuh yang kompatibel.",
  "diag.model.flangeTwice": "Balok dengan penampang T di bawah pelat yang juga dimodelkan: sayap dihitung dua kali dalam kekakuannya. Modelkan badan sebagai persegi panjang dan pelat sebagai cangkang; sayap diperhitungkan dalam desain dari Data desain.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "Penampang T dan pelat termodelkan: sayap dihitung dua kali",
  "pro.plates.diag.looseCorner": "Pelat dengan titik simpul yang tidak terhubung ke apa pun (tanpa batang, tumpuan, atau pelat lain): tidak ada beban yang disalurkan di sana",
  "plates.meshedAtAnalysisKept": "{n} pelat dibuatkan mesh sebelum analisis ({cells} elemen); {kept} lainnya mempertahankan mesh-nya.",
  "svc.engine.conflictingConstraints": "Derajat kebebasan {dof} (titik simpul {node}) diikat oleh {n} kekangan; hanya yang terakhir yang berlaku",
  "diag.detail.nodes": "titik simpul",
  "diag.detail.cases": "kasus",
  "diag.detail.computed": "terhitung",
  "diag.detail.limit": "batas",
  "diag.detail.ratio": "rasio",
  "diag.detail.value": "nilai",
  "diag.detail.dofIndices": "derajat kebebasan",
  "diag.detail.n": "jumlah",
  "diag.detail.add": "untuk ditambahkan",
  "diag.detail.change": "untuk diubah",
  "diag.detail.remove": "untuk dihapus",
  "plates.analysisStale": "Pelat ini diselesaikan dengan mesh yang sudah usang: {names}. Mesh tersebut masih valid, tetapi tidak mengikuti perubahan terbaru model; buat ulang mesh-nya atau aktifkan «Mesh sebelum analisis» agar mengikutinya.",
  "xls.err.duplicatePhysicalColumn": "Kolom fisik {k} muncul lebih dari sekali.",
  "xls.err.duplicateLoadSheet": "Hanya satu lembar bernama {sheet} yang diizinkan.",
  "plates.diag.looseCorner": "Pelat dengan titik simpul yang tidak terhubung ke apa pun (tanpa batang, tumpuan, atau pelat lain): tidak ada beban yang disalurkan di sana",
};

export default messages;
