import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "다른 구조 계산 프로그램과 Stabileo의 연동",
  "metaTitle": "연동: SAP2000, ETABS, STAAD.Pro, Revit, Tekla, IDEA StatiCa와 Stabileo",
  "description": "Stabileo가 다른 구조 해석 프로그램과 모델을 주고받는 방법: 파일 왕복, Stabileo Connect를 통한 실시간 연결, 결과를 비교하는 두 번째 의견.",
  "eyebrow": "연동",
  "lead": "Stabileo는 팀이 이미 쓰는 프로그램과 함께 동작합니다. 모델은 다른 프로그램에서 들어오거나 다시 돌아가며, 파일로도 실시간으로도 가능하고, 그 결과를 Stabileo의 결과와 비교할 수 있습니다. PRO의 프로젝트 › 연동에 있습니다.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "프로그램과 연결 방식",
      "head": [
        "프로그램",
        "파일",
        "실시간",
        "오가는 내용"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k 왕복",
          "Stabileo Connect로",
          "모델. 단면과 부재 끝 단면력이 돌아옴. 두 번째 의견용 결과"
        ],
        [
          "ETABS",
          ".e2k 왕복",
          "Stabileo Connect로",
          "층 정보를 포함한 모델. 두 번째 의견용 결과"
        ],
        [
          "STAAD.Pro",
          ".std 왕복",
          "Stabileo Connect로",
          "모델. 단면과 부재 끝 단면력이 돌아옴"
        ],
        [
          "Revit",
          "해당 프로그램의 내보내기",
          "Revit 애드인",
          "해석 모델"
        ],
        [
          "Tekla Structures",
          "해당 프로그램의 내보내기",
          "Tekla 브리지",
          "해석 모델"
        ],
        [
          "IDEA StatiCa",
          "단면력이 포함된 접합부",
          "—",
          "접합부 검토 결과가 돌아옴. 불만족 항목이 먼저"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF 왕복",
          "—",
          "모델"
        ],
        [
          "IFC 4",
          "구조 해석 뷰",
          "—",
          "모델"
        ],
        [
          "Excel",
          "시트 왕복",
          "—",
          "모델과 결과"
        ]
      ]
    },
    {
      "k": "h",
      "t": "파일로"
    },
    {
      "k": "p",
      "t": "모든 형식은 SI 단위, Z축 위쪽의 공통 교환 모델을 거칩니다. 넘어올 수 없는 항목은 모델의 내용을 바꾸기 전에 목록으로 보여 줍니다. 슬래브와 벽체는 메시가 나뉜 쉘로 들어오고, 슬래브의 면하중은 갱신할 때도 유지됩니다."
    },
    {
      "k": "h",
      "t": "실시간 연결: Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect는 Windows 컴퓨터에서 해당 프로그램과 그 라이선스 옆에서 동작하는 작은 서버입니다. 페어링하면 연결된 모델은 바뀐 부분만 갱신되고, 단면과 부재 끝 단면력이 돌아옵니다. 대화상자를 열기 전에는 아무것도 연결되지 않습니다."
    },
    {
      "k": "h",
      "t": "두 번째 의견"
    },
    {
      "k": "p",
      "t": "SAP2000이나 ETABS에서 온 모델을 해석하고, 반력, 변위, 부재력, 주기, 층간 변위를 해당 프로그램의 결과와 비교하세요. 각 항목은 일치(2 % 이내), 근접(5 % 이내), 상이로 평가되며, 각 행은 해당 절점이나 부재로 이어지고, 비교 결과는 CSV로 내려받을 수 있습니다."
    },
    {
      "k": "note",
      "t": "연동 기능은 베타입니다. Connect에는 아직 서명된 설치 프로그램이 없고, 실시간 어댑터는 Windows에서 각 프로그램과 대조하고 있습니다."
    }
  ],
  "faqTitle": "자주 묻는 질문",
  "faq": []
};

export default body;
