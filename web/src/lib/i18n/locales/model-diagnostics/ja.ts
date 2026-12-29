import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "節点ばねは、各板の地盤反力係数、浮上がりの設定、水平拘束と一致している必要があります。板を確認し、基礎の設定を再適用してください。",
  "foundation.mixedSoilSelection": "個別のシェルとばね付きの板全体が基礎節点を共有しています。割り当てを分けるか、互換性のある板全体を選択してください。",
  "diag.model.flangeTwice": "スラブもモデル化されている下の T 形断面の梁：剛性でフランジが二重に算入されます。ウェブを長方形として、スラブをシェルとしてモデル化してください。設計では設計データからフランジを考慮します。",
  "diag.tooltip.MODEL_FLANGE_TWICE": "T 形断面とモデル化したスラブ：フランジが二重に算入されます",
  "pro.plates.diag.looseCorner": "他と接続されていない節点を持つ板（部材、支点、他の板なし）：そこでは荷重が伝達されません",
  "plates.meshedAtAnalysisKept": "解析前に {n} 枚の板をメッシュ分割しました（{cells} 要素）。残りの {kept} 枚はメッシュを保持しました。",
  "svc.engine.conflictingConstraints": "自由度 {dof}（節点 {node}）は {n} 個の拘束で拘束されています。最後の拘束のみが適用されます",
  "diag.detail.nodes": "節点",
  "diag.detail.cases": "ケース",
  "diag.detail.computed": "計算値",
  "diag.detail.limit": "限界値",
  "diag.detail.ratio": "比",
  "diag.detail.value": "値",
  "diag.detail.dofIndices": "自由度",
  "diag.detail.n": "個数",
  "diag.detail.add": "追加",
  "diag.detail.change": "変更",
  "diag.detail.remove": "削除",
  "plates.analysisStale": "これらの板は古いメッシュで解析されました：{names}。メッシュとしては有効ですが、モデルの最新の変更を反映していません。メッシュ分割するか、「解析前にメッシュ分割」をオンにしてください。",
  "xls.err.duplicatePhysicalColumn": "物理柱 {k} が複数回現れています。",
  "xls.err.duplicateLoadSheet": "{sheet} という名前のシートは 1 つだけ許可されます。",
  "plates.diag.looseCorner": "他と接続されていない節点を持つ板（部材、支点、他の板なし）：そこでは荷重が伝達されません",
};

export default messages;
