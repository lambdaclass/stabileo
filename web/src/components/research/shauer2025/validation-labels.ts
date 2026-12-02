import { researchLocale, rs } from '../i18n';
import { num } from '../shell/format';
export const checkMetadata = {
  "ex1: mesh identical to the reference (node and element fingerprints)": {
    "id": "mesh",
    "example": 1
  },
  "ex1: same number of load steps": {
    "id": "steps",
    "example": 1
  },
  "ex1: same number of staggered iterations at every step": {
    "id": "iterations",
    "example": 1
  },
  "ex1: maximum damage at every step": {
    "id": "damage",
    "example": 1
  },
  "ex1: stress at the bar centre at every step": {
    "id": "stress",
    "example": 1
  },
  "ex1: nodal damage at step 50": {
    "id": "damageField",
    "example": 1,
    "step": 50
  },
  "ex1: nodal damage at step 73": {
    "id": "damageField",
    "example": 1,
    "step": 73
  },
  "ex1: nodal displacement at step 50": {
    "id": "displacementField",
    "example": 1,
    "step": 50
  },
  "ex1: centre stress vs 1D AT2 homogeneous solution while max damage < 0.25": {
    "id": "analytic",
    "example": 1
  },
  "ex2: mesh identical to the reference (node and element fingerprints)": {
    "id": "mesh",
    "example": 2
  },
  "ex2: same number of load steps": {
    "id": "steps",
    "example": 2
  },
  "ex2: same number of staggered iterations at every step": {
    "id": "iterations",
    "example": 2
  },
  "ex2: peak force at the same load step": {
    "id": "peakStep",
    "example": 2
  },
  "ex2: peak force": {
    "id": "peak",
    "example": 2
  },
  "ex2: force at every step up to the peak": {
    "id": "preForce",
    "example": 2
  },
  "ex2: maximum damage at every step up to the peak": {
    "id": "preDamage",
    "example": 2
  },
  "ex2: force at every step, including fracture (comparison tolerance)": {
    "id": "force",
    "example": 2
  },
  "ex2: nodal damage at the peak step 56": {
    "id": "damageField",
    "example": 2,
    "step": 56
  },
  "ex2: nodal displacement at the peak step 56": {
    "id": "displacementField",
    "example": 2,
    "step": 56
  },
  "ex2: nodal damage at step 57, reference or its mirror image": {
    "id": "mirror",
    "example": 2,
    "step": 57
  },
  "ex2: nodal damage at step 78, reference or its mirror image": {
    "id": "mirror",
    "example": 2,
    "step": 78
  },
  "ex3: mesh identical to the reference (node and element fingerprints)": {
    "id": "mesh",
    "example": 3
  },
  "ex3: same number of load steps": {
    "id": "steps",
    "example": 3
  },
  "ex3: same number of staggered iterations at every step": {
    "id": "iterations",
    "example": 3
  },
  "ex3: peak force at the same load step": {
    "id": "peakStep",
    "example": 3
  },
  "ex3: force at every step up to the peak": {
    "id": "preForce",
    "example": 3
  },
  "ex3: force at every step, including fracture (comparison tolerance)": {
    "id": "force",
    "example": 3
  },
  "ex3: nodal damage at the peak step 56": {
    "id": "damageField",
    "example": 3,
    "step": 56
  },
  "ex3: nodal displacement at the peak step 56": {
    "id": "displacementField",
    "example": 3,
    "step": 56
  },
  "ex3: nodal damage at the last step 98, reference or its mirror image": {
    "id": "mirror",
    "example": 3,
    "step": 98
  }
} as const;
const labels: Record<string, Record<string, string>> = {
  "en": {
    "mesh": "Mesh fingerprints",
    "steps": "Load-step count",
    "iterations": "Iterations at every step",
    "damage": "Maximum damage at every step",
    "stress": "Centre stress at every step",
    "damageField": "Nodal damage",
    "displacementField": "Nodal displacement",
    "analytic": "Centre stress / 1D AT2 solution, max d < 0.25",
    "peakStep": "Peak-force step",
    "peak": "Peak force",
    "preForce": "Force through the peak",
    "preDamage": "Maximum damage through the peak",
    "force": "Force including fracture",
    "mirror": "Nodal damage, reference or mirror"
  },
  "es": {
    "mesh": "Huellas de malla",
    "steps": "Cantidad de pasos",
    "iterations": "Iteraciones en cada paso",
    "damage": "Daño máximo en cada paso",
    "stress": "Tensión central en cada paso",
    "damageField": "Daño nodal",
    "displacementField": "Desplazamiento nodal",
    "analytic": "Tensión central / solución AT2 1D, max d < 0.25",
    "peakStep": "Paso de fuerza máxima",
    "peak": "Fuerza máxima",
    "preForce": "Fuerza hasta el máximo",
    "preDamage": "Daño máximo hasta el pico",
    "force": "Fuerza incluida la fractura",
    "mirror": "Daño nodal, referencia o reflejo"
  },
  "pt": {
    "mesh": "Impressões da malha",
    "steps": "Quantidade de passos",
    "iterations": "Iterações em cada passo",
    "damage": "Dano máximo em cada passo",
    "stress": "Tensão central em cada passo",
    "damageField": "Dano nodal",
    "displacementField": "Deslocamento nodal",
    "analytic": "Tensão central / solução AT2 1D, max d < 0.25",
    "peakStep": "Passo de força máxima",
    "peak": "Força máxima",
    "preForce": "Força até o máximo",
    "preDamage": "Dano máximo até o pico",
    "force": "Força incluindo fratura",
    "mirror": "Dano nodal, referência ou espelho"
  },
  "de": {
    "mesh": "Netz-Prüfsummen",
    "steps": "Anzahl Lastschritte",
    "iterations": "Iterationen je Schritt",
    "damage": "Maximaler Schaden je Schritt",
    "stress": "Spannung in der Mitte je Schritt",
    "damageField": "Knotenschaden",
    "displacementField": "Knotenverschiebung",
    "analytic": "Spannung / 1D-AT2-Lösung, max d < 0.25",
    "peakStep": "Schritt der Spitzenkraft",
    "peak": "Spitzenkraft",
    "preForce": "Kraft bis zum Maximum",
    "preDamage": "Maximaler Schaden bis zum Maximum",
    "force": "Kraft einschließlich Bruch",
    "mirror": "Knotenschaden, Referenz oder Spiegelbild"
  },
  "fr": {
    "mesh": "Empreintes du maillage",
    "steps": "Nombre de pas",
    "iterations": "Itérations à chaque pas",
    "damage": "Endommagement maximal à chaque pas",
    "stress": "Contrainte centrale à chaque pas",
    "damageField": "Endommagement nodal",
    "displacementField": "Déplacement nodal",
    "analytic": "Contrainte / solution AT2 1D, max d < 0.25",
    "peakStep": "Pas du pic de force",
    "peak": "Force maximale",
    "preForce": "Force jusqu’au pic",
    "preDamage": "Endommagement maximal jusqu’au pic",
    "force": "Force, rupture comprise",
    "mirror": "Endommagement nodal, référence ou miroir"
  },
  "tr": {
    "mesh": "Ağ parmak izleri",
    "steps": "Yük adımı sayısı",
    "iterations": "Her adımdaki iterasyonlar",
    "damage": "Her adımda en büyük hasar",
    "stress": "Her adımda merkez gerilmesi",
    "damageField": "Düğüm hasarı",
    "displacementField": "Düğüm yer değiştirmesi",
    "analytic": "Merkez gerilmesi / 1D AT2 çözümü, max d < 0.25",
    "peakStep": "Tepe kuvvet adımı",
    "peak": "Tepe kuvvet",
    "preForce": "Tepeye kadar kuvvet",
    "preDamage": "Tepeye kadar en büyük hasar",
    "force": "Kırılma dahil kuvvet",
    "mirror": "Düğüm hasarı, referans veya ayna görüntüsü"
  },
  "hu": {
    "mesh": "Háló ujjlenyomatai",
    "steps": "Teherlépések száma",
    "iterations": "Iterációk minden lépésben",
    "damage": "Legnagyobb károsodás minden lépésben",
    "stress": "Középponti feszültség minden lépésben",
    "damageField": "Csomóponti károsodás",
    "displacementField": "Csomóponti elmozdulás",
    "analytic": "Középponti feszültség / 1D AT2 megoldás, max d < 0.25",
    "peakStep": "A csúcserő lépése",
    "peak": "Csúcserő",
    "preForce": "Erő a csúcsig",
    "preDamage": "Legnagyobb károsodás a csúcsig",
    "force": "Erő a töréssel együtt",
    "mirror": "Csomóponti károsodás, referencia vagy tükörkép"
  },
  'it': {
    "mesh": "Impronte della mesh",
    "steps": "Numero di passi di carico",
    "iterations": "Iterazioni a ogni passo",
    "damage": "Danno massimo a ogni passo",
    "stress": "Tensione al centro a ogni passo",
    "damageField": "Danno nodale",
    "displacementField": "Spostamento nodale",
    "analytic": "Tensione al centro / soluzione 1D AT2, max d < 0.25",
    "peakStep": "Passo del picco di forza",
    "peak": "Picco di forza",
    "preForce": "Forza attraverso il picco",
    "preDamage": "Danno massimo attraverso il picco",
    "force": "Forza con la frattura inclusa",
    "mirror": "Danno nodale, riferimento o specchio"
  },
  'ru': {
    "mesh": "Отпечатки сеток",
    "steps": "Число шагов нагружения",
    "iterations": "Итерации на каждом шаге",
    "damage": "Максимальное повреждение на каждом шаге",
    "stress": "Напряжение в центре на каждом шаге",
    "damageField": "Повреждение в узлах",
    "displacementField": "Перемещение в узлах",
    "analytic": "Напряжение в центре / решение 1D AT2, max d < 0.25",
    "peakStep": "Шаг пиковой силы",
    "peak": "Пиковая сила",
    "preForce": "Сила до пика включительно",
    "preDamage": "Максимальное повреждение до пика включительно",
    "force": "Сила, включая разрушение",
    "mirror": "Повреждение в узлах, эталон или зеркальное отражение"
  },
  'id': {
    "mesh": "Sidik jari mesh",
    "steps": "Jumlah langkah beban",
    "iterations": "Iterasi pada setiap langkah",
    "damage": "Kerusakan maksimum pada setiap langkah",
    "stress": "Tegangan di tengah pada setiap langkah",
    "damageField": "Kerusakan titik simpul",
    "displacementField": "Perpindahan titik simpul",
    "analytic": "Tegangan di tengah / solusi 1D AT2, d maks < 0.25",
    "peakStep": "Langkah gaya puncak",
    "peak": "Gaya puncak",
    "preForce": "Gaya hingga puncak",
    "preDamage": "Kerusakan maksimum hingga puncak",
    "force": "Gaya termasuk patah",
    "mirror": "Kerusakan titik simpul, referensi atau cermin"
  },
  'ja': {
    "mesh": "メッシュのフィンガープリント",
    "steps": "荷重ステップ数",
    "iterations": "各ステップの反復回数",
    "damage": "各ステップの最大損傷",
    "stress": "各ステップの中央の応力度",
    "damageField": "節点の損傷",
    "displacementField": "節点の変位",
    "analytic": "中央の応力度 / 1D AT2 の解、最大 d < 0.25",
    "peakStep": "ピーク力のステップ",
    "peak": "ピーク力",
    "preForce": "ピークまでの力",
    "preDamage": "ピークまでの最大損傷",
    "force": "破壊を含む力",
    "mirror": "節点の損傷、参照または鏡像"
  },
  'vi': {
    "mesh": "Dấu vân tay lưới",
    "steps": "Số bước tải",
    "iterations": "Số lần lặp ở mỗi bước",
    "damage": "Hư hại lớn nhất ở mỗi bước",
    "stress": "Ứng suất tại tâm ở mỗi bước",
    "damageField": "Hư hại tại nút",
    "displacementField": "Chuyển vị tại nút",
    "analytic": "Ứng suất tại tâm / nghiệm 1D AT2, d lớn nhất < 0.25",
    "peakStep": "Bước có lực đỉnh",
    "peak": "Lực đỉnh",
    "preForce": "Lực cho đến đỉnh",
    "preDamage": "Hư hại lớn nhất cho đến đỉnh",
    "force": "Lực kể cả giai đoạn đứt gãy",
    "mirror": "Hư hại tại nút, tham chiếu hoặc đối xứng"
  },
  'ko': {
    "mesh": "메쉬 지문",
    "steps": "하중 단계 수",
    "iterations": "모든 단계의 반복 횟수",
    "damage": "모든 단계의 최대 손상",
    "stress": "모든 단계의 중앙 응력",
    "damageField": "절점 손상",
    "displacementField": "절점 변위",
    "analytic": "중앙 응력 / 1D AT2 해, 최대 d < 0.25",
    "peakStep": "최대 힘 단계",
    "peak": "최대 힘",
    "preForce": "최대점까지의 힘",
    "preDamage": "최대점까지의 최대 손상",
    "force": "파단을 포함한 힘",
    "mirror": "절점 손상, 참조 또는 대칭 반사"
  },
  'pl': {
    "mesh": "Odciski siatek",
    "steps": "Liczba kroków obciążenia",
    "iterations": "Iteracje w każdym kroku",
    "damage": "Maksymalne uszkodzenie w każdym kroku",
    "stress": "Naprężenie w środku w każdym kroku",
    "damageField": "Uszkodzenie w węzłach",
    "displacementField": "Przemieszczenie węzła",
    "analytic": "Naprężenie w środku / rozwiązanie 1D AT2, max d < 0.25",
    "peakStep": "Krok siły szczytowej",
    "peak": "Siła szczytowa",
    "preForce": "Siła do szczytu włącznie",
    "preDamage": "Maksymalne uszkodzenie do szczytu włącznie",
    "force": "Siła łącznie z pęknięciem",
    "mirror": "Uszkodzenie w węzłach, odniesienie lub odbicie lustrzane"
  },
  "zh": {
    "mesh": "网格指纹",
    "steps": "荷载步数",
    "iterations": "每一步的迭代次数",
    "damage": "每一步的最大损伤",
    "stress": "每一步的中心应力",
    "damageField": "节点损伤",
    "displacementField": "节点位移",
    "analytic": "中心应力 / 一维 AT2 解，max d < 0.25",
    "peakStep": "峰值力所在步",
    "peak": "峰值力",
    "preForce": "直至峰值的力",
    "preDamage": "直至峰值的最大损伤",
    "force": "含断裂阶段的力",
    "mirror": "节点损伤，参考值或镜像"
  },
  "nl": {
    "mesh": "Vingerafdrukken van het elementennet",
    "steps": "Aantal belastingstappen",
    "iterations": "Iteraties bij elke stap",
    "damage": "Maximale schade bij elke stap",
    "stress": "Spanning in het midden bij elke stap",
    "damageField": "Schade in de knopen",
    "displacementField": "Verplaatsing van de knopen",
    "analytic": "Spanning in het midden / 1D AT2-oplossing, max d < 0.25",
    "peakStep": "Stap met de piekkracht",
    "peak": "Piekkracht",
    "preForce": "Kracht tot en met de piek",
    "preDamage": "Maximale schade tot en met de piek",
    "force": "Kracht inclusief breuk",
    "mirror": "Schade in de knopen, referentie of spiegelbeeld"
  }
};
const metrics: Record<string, Record<string, string>> = {
  "en": {
    "exact": "Exact",
    "relative difference": "Relative difference",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "es": {
    "exact": "Exacto",
    "relative difference": "Diferencia relativa",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "pt": {
    "exact": "Exato",
    "relative difference": "Diferença relativa",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "de": {
    "exact": "Exakt",
    "relative difference": "Relative Differenz",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "fr": {
    "exact": "Exact",
    "relative difference": "Écart relatif",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "tr": {
    "exact": "Tam",
    "relative difference": "Bağıl fark",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "hu": {
    "exact": "Pontos",
    "relative difference": "Relatív eltérés",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'it': {
    "exact": "Esatto",
    "relative difference": "Differenza relativa",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'ru': {
    "exact": "Точно",
    "relative difference": "Относительная разность",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'id': {
    "exact": "Eksak",
    "relative difference": "Selisih relatif",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "maks |Δd|",
    "max absolute difference / max |u|": "maks |Δu| / maks |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'ja': {
    "exact": "厳密",
    "relative difference": "相対差",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'vi': {
    "exact": "Chính xác",
    "relative difference": "Sai khác tương đối",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'ko': {
    "exact": "정확",
    "relative difference": "상대 차이",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  'pl': {
    "exact": "Dokładnie",
    "relative difference": "Różnica względna",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "zh": {
    "exact": "精确",
    "relative difference": "相对差异",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  },
  "nl": {
    "exact": "Exact",
    "relative difference": "Relatief verschil",
    "absolute difference / AT2 peak stress": "|Δσ| / σc",
    "max absolute difference": "max |Δd|",
    "max absolute difference / max |u|": "max |Δu| / max |u|",
    "absolute difference, kN": "|ΔF| (kN)"
  }
};
export function checkLabel(name: string): string {
  const meta = checkMetadata[name as keyof typeof checkMetadata];
  if (!meta) throw new Error(`Unknown validation check: ${name}`);
  return `${num(meta.example)} · ${labels[researchLocale()][meta.id].replace('0.25', num(0.25))}${'step' in meta ? ` · ${rs().step} ${num(meta.step)}` : ''}`;
}
export function metricLabel(metric: string): string {
  const value = metrics[researchLocale()][metric];
  if (!value) throw new Error(`Unknown metric: ${metric}`);
  return value;
}
