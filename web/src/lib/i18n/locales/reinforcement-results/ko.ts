import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "접합부 검토를 사용할 수 없습니다. 목록의 기둥 단면과 축력을 확인하세요.",
  "seisDes.issue.reinforcementUnassessed": "단면과 철근이 없으면 주요 부재를 검토할 수 없습니다. 내진 상세를 확인하세요.",
  "seisDes.issue.confinementUnassessed": "구속이 검증되지 않았습니다. 이 기둥을 상세 설계하기 전에 기록된 축력과 띠철근 배치를 확인하세요.",
  "detailing.cutoff.unverified": "보 {element}, x = {x} m. 국부 전단강도와 철근으로는 철근을 여기서 끝내도 되는지 확인할 수 없습니다.",
  "detailing.schedule.beforeSplice": "이음까지 {length} m",
  "detailing.schedule.spliceNote": "마크 {mark}({length} m)는 {stock} m 정척 철근보다 길어 이음이 필요합니다.",
  'project.adoptedReinforcementIgnored': "이 버전은 프로젝트에 저장된 채택 배근을 무시하고 설계 배근을 사용합니다.",
  "wall.curtainCover": "지정한 피복으로는 벽에 교차 철근을 넣을 수 없습니다. 두께, 피복, 철근 직경, 배근 층 수를 확인하세요.",
  'wall.boundaryBarCount': "벽 양쪽 끝의 경계 철근 개수를 0 이상의 정수로 입력하세요.",
  'wall.boundaryOverlap': "벽 양쪽 끝의 경계 철근이 서로 겹칩니다. 경계 철근 개수를 줄이거나 더 가는 철근을 사용하거나 벽 길이를 확인하세요.",
  'wall.tensionAtOpenings': "벽체 개구부 인장 검토에는 순단면과 그 단면을 관통하는 연속 철근이 필요합니다.",
  'wall.tensionRequiresBarLayout': "인장과 휨의 조합 검토에는 수직 철근 배치가 필요합니다.",
  'wall.tensionShearEdition': "{edition} 판으로는 벽체의 인장과 전단 조합을 검토할 수 없습니다.",
};

export default messages;
