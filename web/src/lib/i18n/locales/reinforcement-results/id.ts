import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Pemeriksaan joint tidak tersedia. Verifikasi penampang dan gaya aksial kolom yang tercantum.",
  "seisDes.issue.reinforcementUnassessed": "Batang utama tidak dapat diperiksa tanpa penampang dan tulangannya. Tinjau detail seismik.",
  "seisDes.issue.confinementUnassessed": "Pengekangan tidak terverifikasi. Periksa gaya aksial yang tercatat dan tata letak sengkang sebelum membuat detail kolom ini.",
  "detailing.cutoff.unverified": "Balok {element}, x = {x} m. Tahanan geser lokal dan tulangan tidak memastikan bahwa batang tulangan boleh berakhir di sini.",
  "detailing.schedule.beforeSplice": "{length} m sebelum sambungan lewatan",
  "detailing.schedule.spliceNote": "Tanda {mark} ({length} m) lebih panjang dari batang stok {stock} m dan memerlukan sambungan lewatan.",
  'project.adoptedReinforcementIgnored': "Versi ini mengabaikan tulangan pilihan yang tersimpan dalam proyek dan menggunakan tulangan hasil desain.",
  "wall.curtainCover": "Dinding tidak dapat memuat batang tulangan yang bersilangan dengan selimut yang ditentukan. Tinjau tebal, selimut, ukuran batang, dan jumlah lapis.",
  'wall.boundaryBarCount': "Masukkan jumlah batang tulangan tepi pada setiap ujung dinding sebagai bilangan bulat nol atau lebih.",
  'wall.boundaryOverlap': "Batang tulangan tepi di kedua ujung dinding saling bertumpuk. Gunakan lebih sedikit batang tepi atau yang lebih kecil, atau periksa panjang dinding.",
  'wall.tensionAtOpenings': "Tarik pada bukaan dinding memerlukan penampang neto dan tulangan menerus yang melintasinya.",
  'wall.tensionRequiresBarLayout': "Tarik dan lentur gabungan memerlukan tata letak tulangan vertikal.",
  'wall.tensionShearEdition': "Tarik dan geser gabungan pada dinding tidak dapat diperiksa untuk edisi {edition}.",
};

export default messages;
