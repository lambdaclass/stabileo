import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo 与其他结构计算软件的集成",
  "metaTitle": "集成：Stabileo 与 SAP2000、ETABS、STAAD.Pro、Revit、Tekla 和 IDEA StatiCa",
  "description": "Stabileo 如何与其他结构分析软件交换模型：文件双向往返、通过 Stabileo Connect 实时联动，以及对比结果的第二意见。",
  "eyebrow": "集成",
  "lead": "Stabileo 与团队已在使用的软件并肩工作。模型可以从其他软件导入或发回，通过文件或实时联动，其结果也可以与 Stabileo 的结果对比。位于 PRO 的 项目 › 联动 中。",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "软件及连接方式",
      "head": [
        "软件",
        "通过文件",
        "实时",
        "传递内容"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k 双向",
          "通过 Stabileo Connect",
          "模型；截面与杆端内力传回；用于第二意见的结果"
        ],
        [
          "ETABS",
          ".e2k 双向",
          "通过 Stabileo Connect",
          "含楼层的模型；用于第二意见的结果"
        ],
        [
          "STAAD.Pro",
          ".std 双向",
          "通过 Stabileo Connect",
          "模型；截面与杆端内力传回"
        ],
        [
          "Revit",
          "其导出文件",
          "Revit 插件",
          "分析模型"
        ],
        [
          "Tekla Structures",
          "其导出文件",
          "Tekla 桥接",
          "分析模型"
        ],
        [
          "IDEA StatiCa",
          "带内力的节点",
          "—",
          "节点验算结果传回，未通过的排在最前"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF 双向",
          "—",
          "模型"
        ],
        [
          "IFC 4",
          "结构分析视图",
          "—",
          "模型"
        ],
        [
          "Excel",
          "表格双向",
          "—",
          "模型与结果"
        ]
      ]
    },
    {
      "k": "h",
      "t": "通过文件"
    },
    {
      "k": "p",
      "t": "所有格式都经过同一个交换模型，采用 SI 单位、Z 轴向上。无法传递的内容会在替换你模型中的任何内容之前列出。楼板和墙以网格化的壳单元导入，更新时保留楼板上的面荷载。"
    },
    {
      "k": "h",
      "t": "实时联动：Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect 是一个小型服务程序，运行在你的 Windows 电脑上，与该软件及其许可证在一起。配对后，联动的模型只更新发生变化的部分，截面与杆端内力会传回。在你打开其对话框之前，不会建立任何连接。"
    },
    {
      "k": "h",
      "t": "第二意见"
    },
    {
      "k": "p",
      "t": "求解来自 SAP2000 或 ETABS 的模型，并把支座反力、位移、杆件内力、周期和层间位移与该软件自身的结果对比。每一类结果被评为一致（2 % 以内）、接近（5 % 以内）或不同，每一行都能定位到对应的节点或杆件，对比结果可下载为 CSV。"
    },
    {
      "k": "note",
      "t": "这些集成处于测试阶段。Connect 尚无签名安装程序，实时适配器正在 Windows 上逐一与各软件核对。"
    }
  ],
  "faqTitle": "常见问题",
  "faq": []
};

export default body;
