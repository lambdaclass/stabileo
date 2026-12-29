import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "接合部の検定は利用できません。一覧の柱の断面と軸力を確認してください。",
  "seisDes.issue.reinforcementUnassessed": "断面と配筋がないと主要部材を検定できません。耐震詳細を確認してください。",
  "seisDes.issue.confinementUnassessed": "拘束は未検証です。この柱の詳細設計の前に、記録された軸力と帯筋の配置を確認してください。",
  "detailing.cutoff.unverified": "梁 {element}、x = {x} m。局所的なせん断耐力と配筋からは、鉄筋をここで終わらせてよいことを確認できません。",
  "detailing.schedule.beforeSplice": "継手まで {length} m",
  "detailing.schedule.spliceNote": "符号 {mark}（{length} m）は {stock} m の定尺鉄筋より長いため、継手が必要です。",
  'project.adoptedReinforcementIgnored': "このバージョンはプロジェクトに保存された採用配筋を無視し、設計配筋を使用します。",
  "wall.curtainCover": "指定したかぶりでは、壁に交差する鉄筋を収められません。厚さ、かぶり、鉄筋径、配筋の段数を確認してください。",
  'wall.boundaryBarCount': "壁の各端部の境界鉄筋の本数には、0 以上の整数を入力してください。",
  'wall.boundaryOverlap': "壁の両端の境界鉄筋が重なっています。境界鉄筋の本数を減らすか細い鉄筋にするか、壁の長さを確認してください。",
  'wall.tensionAtOpenings': "壁開口部の引張照査には純断面と、その断面を連続して通る鉄筋が必要です。",
  'wall.tensionRequiresBarLayout': "引張と曲げの組合せを照査するには縦筋の配置が必要です。",
  'wall.tensionShearEdition': "{edition} 年版に基づく壁の引張とせん断の組合せ照査はできません。",
};

export default messages;
