import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "절점 스프링은 각 판의 지반반력계수, 들뜸 설정, 수평 구속과 일치해야 합니다. 판을 확인하고 기초 설정을 다시 적용하세요.",
  "foundation.mixedSoilSelection": "개별 쉘과 스프링 판 전체가 기초 절점을 공유합니다. 할당을 분리하거나 호환되는 판 전체를 선택하세요.",
  "diag.model.flangeTwice": "슬래브도 모델링된 아래의 T형 단면 보: 강성에서 플랜지가 두 번 계산됩니다. 웨브는 직사각형으로, 슬래브는 쉘로 모델링하세요. 설계에서는 설계 데이터에서 플랜지를 고려합니다.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "T형 단면과 모델링된 슬래브: 플랜지가 두 번 계산됩니다",
  "pro.plates.diag.looseCorner": "다른 것과 연결되지 않은 절점이 있는 판(부재, 지점, 다른 판 없음): 그곳에서는 하중이 전달되지 않습니다",
  "plates.meshedAtAnalysisKept": "해석 전에 판 {n}개를 메쉬 분할했습니다(요소 {cells}개). 나머지 {kept}개는 메쉬를 유지했습니다.",
  "svc.engine.conflictingConstraints": "자유도 {dof}(절점 {node})가 구속 {n}개로 묶여 있습니다. 마지막 구속만 적용됩니다",
  "diag.detail.nodes": "절점",
  "diag.detail.cases": "케이스",
  "diag.detail.computed": "계산값",
  "diag.detail.limit": "한계값",
  "diag.detail.ratio": "비",
  "diag.detail.value": "값",
  "diag.detail.dofIndices": "자유도",
  "diag.detail.n": "개수",
  "diag.detail.add": "추가",
  "diag.detail.change": "변경",
  "diag.detail.remove": "제거",
  "plates.analysisStale": "이 판들은 오래된 메쉬로 해석되었습니다: {names}. 유효한 메쉬이지만 모델의 최근 변경을 반영하지 않습니다. 메쉬 분할하거나 «해석 전 메쉬 분할»을 켜세요.",
  "xls.err.duplicatePhysicalColumn": "물리 기둥 {k}이(가) 두 번 이상 나타납니다.",
  "xls.err.duplicateLoadSheet": "이름이 {sheet}인 시트는 하나만 허용됩니다.",
  "plates.diag.looseCorner": "다른 것과 연결되지 않은 절점이 있는 판(부재, 지점, 다른 판 없음): 그곳에서는 하중이 전달되지 않습니다",
};

export default messages;
