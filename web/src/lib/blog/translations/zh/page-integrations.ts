import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo 与其他结构计算软件的集成",
  "metaTitle": "集成：Stabileo 与 SAP2000、ETABS、STAAD.Pro、Revit、Tekla 和 IDEA StatiCa",
  "description": "Stabileo 如何与其他结构分析软件交换模型：文件双向往返、通过 Stabileo Connect 实时联动，以及对比结果的第二意见。",
  "eyebrow": "集成",
  "lead": "Stabileo 与团队已在使用的软件并肩工作。模型可以从其他软件导入或发回，通过文件或实时联动，其结果也可以与 Stabileo 的结果对比。位于 PRO 的 项目 › 联动 中。",
  "blocks": [
    {
      "k": "h",
      "t": "现已可用"
    },
    {
      "k": "table",
      "text": true,
      "caption": "各软件通过文件和实时联动交换的内容",
      "head": [
        "软件",
        "通过文件",
        "实时",
        "传递内容"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std 双向",
          "OpenSTAAD，通过 Stabileo Connect",
          "模型；截面与杆端内力传回"
        ],
        [
          "SAP2000",
          ".s2k 与 .$2k 双向",
          "CSI API，通过 Stabileo Connect",
          "模型；截面、杆端内力以及用于第二意见的结果"
        ],
        [
          "ETABS",
          ".e2k 与 .$et 双向",
          "CSI API，通过 Stabileo Connect",
          "含楼层、隔板和质量源的模型；用于第二意见的结果"
        ],
        [
          "Revit 2024–2027",
          "其导出文件，.json 格式",
          "Revit 插件",
          "分析模型；截面与杆端内力传回"
        ],
        [
          "Tekla Structures 2024–2026",
          "其导出文件，.json 格式",
          "Tekla 桥接",
          "分析模型；截面与杆端内力传回"
        ],
        [
          "IDEA StatiCa",
          "—",
          "通过 Stabileo Connect",
          "节点连同内力发出；CBFEM 验算结果传回，未通过的排在最前"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF（.xlsx）双向",
          "—",
          "模型"
        ],
        [
          "IFC 4",
          "结构分析视图，双向",
          "—",
          "模型"
        ],
        [
          "Excel",
          "表格双向",
          "—",
          "模型与结果"
        ],
        [
          "DXF",
          "平面图与框架，导入",
          "—",
          "用于建模的几何"
        ]
      ]
    },
    {
      "k": "h",
      "t": "在哪里"
    },
    {
      "k": "p",
      "t": "在 PRO 中打开“项目”。导入/导出下方的“联动”卡片列出各软件；项目已联动时，会显示软件和文档名称。其中有三组：通过文件、实时联动和对比结果。在你按下按钮之前，什么都不会运行。"
    },
    {
      "k": "h",
      "t": "通过文件"
    },
    {
      "k": "p",
      "t": "所有格式都经过同一个交换模型，采用 SI 单位、Z 轴向上。无法传递的内容会在替换任何内容之前列出，按 Ctrl+Z 可恢复原来的模型。楼板和墙以网格化的壳单元导入，楼板上的面荷载转为楼层荷载，在更新模型时保留。"
    },
    {
      "k": "h",
      "t": "实时联动：Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect 是一个小型 Windows 程序，与你的软件及其许可证一起运行，只在你自己的电脑上监听。浏览器通过一个只能使用一次的六位数代码与它配对。联动的项目会保存另一软件的编号；更新时只在一次撤销步骤中应用你选择的更改，截面与杆端内力在你接受更改列表后传回。每个适配器都会自检并指出需要修改的地方，只有在你打开其对话框时才会连接 Connect。"
    },
    {
      "k": "h",
      "t": "第二意见"
    },
    {
      "k": "p",
      "t": "求解来自 SAP2000 或 ETABS 的模型，把支座反力、基底反力、位移、同一位置的内力、周期和层间位移与该软件自身的结果对比；这些结果可以从表格、表格导出、打印的表格或通过 Connect 实时读取。每一类结果被评为一致（2 % 以内）、接近（5 % 以内）或不同，每一行都能定位到对应的节点或杆件，对比结果可下载为 CSV。"
    },
    {
      "k": "h",
      "t": "用真实数据核对"
    },
    {
      "k": "ul",
      "items": [
        "Bentley 发布的七个 STAAD.Pro 示例：合计与 STAAD 自身的静力校核一致，反力误差在 1 % 以内。",
        "公开的 SAP2000 导出文件：每个一致的导出文件与 Stabileo 的结果相差都在 0.3 % 以内。",
        "CSI 软件与 Stabileo 之间的符号约定，已用真实结果对全部六个内力分量核对。"
      ]
    },
    {
      "k": "h",
      "t": "计划中"
    },
    {
      "k": "table",
      "text": true,
      "caption": "接下来的内容，以及各自所需",
      "head": [
        "集成",
        "状态",
        "所需条件"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "准备中",
          "签名安装程序、下载页面，以及 Connect 与浏览器之间的双向认证"
        ],
        [
          "Rhino (.3dm)",
          "审核中",
          "把 Rhino 模型作为待分析的几何打开"
        ],
        [
          "RFEM",
          "计划中，实时",
          "Dlubal 的 API 许可证；目前 RFEM 模型通过 SAF 交换"
        ],
        [
          "RAM Structural System",
          "计划中",
          "通过 ISM 交换"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "测试中",
          "在 Windows 上用真实软件逐一核对每个实时适配器"
        ]
      ]
    },
    {
      "k": "note",
      "t": "这些集成处于测试阶段，目前免费。"
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "如需从 Claude、Codex 或 Cursor 中发起计算："
    }
  ],
  "faqTitle": "常见问题",
  "faq": []
};

export default body;
