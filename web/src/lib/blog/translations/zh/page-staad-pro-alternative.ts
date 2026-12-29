import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "免费开源的 STAAD.Pro 替代方案，用它自带的示例逐一核对",
  "description": "四个 STAAD.Pro 示例在 Stabileo 中重建，并在两个程序中逐值求解：哪些一致，每处差异从何而来。免费。",
  "eyebrow": "STAAD.Pro 替代方案",
  "lead": "Stabileo 是在浏览器中运行的免费开源（AGPL-3.0）结构分析软件，无需安装、许可证或账户。我们取用 STAAD.Pro 自带的四个示例，在 Stabileo 中逐个节点重建，在两个程序中分别求解，并比较了 229,866 个数值。支座反力、节点平动位移、轴力、弯矩和扭矩在每个点上都一致。剩下的少量差异出现在剪力和转角上，下文说明每一处的来源：对于跨内剪力，Stabileo 的结果就是精确值。您可以从本页打开这些模型，自己比较。",
  "blocks": [
    {
      "k": "h",
      "t": "四个 STAAD.Pro 示例，在两个程序中求解"
    },
    {
      "k": "p",
      "t": "每个示例都由脚本从其 STAAD 输入文件（.std）重建：相同的几何和编号、支座、释放、每根杆件的偏心和方向、材料、按声明属性定义的截面、荷载工况、荷载和组合。STAAD 自行生成的荷载，例如地震力或已分配到梁上的面荷载，按 STAAD 实际施加的荷载输入。随后两个程序分别求解每个模型，另一个脚本比较了每一个数值：支座反力、每个节点的位移和转角，以及每根杆件 13 个点上的六个内力，覆盖每个荷载工况和每个组合。"
    },
    {
      "k": "table",
      "caption": "Stabileo 与 STAAD.Pro 在其示例上的对比，测于 2026 年 12 月 3 日。容差：力 0.5%，位移 1%，下限为 0.01 kN、0.05 kN·m、0.01 mm 和 10⁻⁷ rad。",
      "head": [
        "STAAD.Pro 示例",
        "在 Stabileo 中",
        "比较的数值",
        "在容差以内",
        "其余"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "验证 06：平面钢框架，5 层",
          "2,076",
          "2,076",
          "无"
        ],
        [
          "Steel Framed Warehouse Example",
          "验证 02：带屋架的轻型仓库",
          "28,962",
          "28,962",
          "无"
        ],
        [
          "Area Loads Example",
          "验证 07：带楼面荷载的 4 层混凝土框架",
          "18,648",
          "18,345",
          "277 个跨内剪力：Stabileo 的与精确值一致，STAAD 的偏离最多 1.8%；26 个节点转角相差不到 0.7 微弧度"
        ],
        [
          "Cabled stayed Tower Example",
          "验证 05：拉索格构塔",
          "180,180",
          "179,604",
          "只受拉拉索中的 576 个剪力：STAAD 给出剪力，却没有与之相应的弯矩"
        ]
      ]
    },
    {
      "k": "h",
      "t": "逐项说明差异"
    },
    {
      "k": "ul",
      "items": [
        "跨内剪力（Area Loads Example）：对每根梁的荷载手算积分，Stabileo 的剪力在全部 277 个点上与精确值一致，STAAD 的偏离 0.5% 到 1.8%。例如 72 号梁，在距起始节点 5.96 m 处，精确剪力为 −16.33 kN，Stabileo 为 −16.33 kN，STAAD 为 −16.68 kN。两个程序的弯矩在每个点上都一致。",
        "节点转角（Area Loads Example）：相差不到 0.7 微弧度。该示例中的梁按考虑剪切变形计算，Stabileo 在跨内荷载的固端力中也考虑了剪切变形。在一根承受相同荷载的试验梁上，Stabileo 与精确解在六位有效数字内一致。",
        "拉索中的剪力（Cabled stayed Tower Example）：拉索只受拉。拉索受风时，STAAD 给出沿杆件变化的剪力，弯矩却为零，而这样的剪力总是伴随弯矩。Stabileo 将其作为只受轴力的桁架杆件处理，该轴力在每个点上都与 STAAD 一致。"
      ]
    },
    {
      "k": "h",
      "t": "在 Stabileo PRO 中打开"
    },
    {
      "k": "p",
      "t": "这些是 STAAD.Pro 自带的基础示例，一比一建模。每个链接在新标签页中用 Stabileo PRO 打开模型并求解。在 STAAD.Pro 中打开同一个文件，就可以逐个节点或杆件并排比较：编号相同，只是 Z 轴向上而非 Y 轴，并采用国际单位制。"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "在 Stabileo PRO 中打开验证 06",
      "t": "Analysis of a Frame Under Seismic Loads，一个两跨五层框架，承受 STAAD 生成的地震力："
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "在 Stabileo PRO 中打开验证 02",
      "t": "Steel Framed Warehouse Example，三榀带屋架、檩条和支撑的门式框架："
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "在 Stabileo PRO 中打开验证 07",
      "t": "Area Loads Example，一栋楼层不规则、带刚性楼板隔板和楼面荷载的混凝土建筑："
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "在 Stabileo PRO 中打开验证 05",
      "t": "Cabled stayed Tower Example，一座高 57.6 m、由十八根只受拉拉索固定的塔："
    },
    {
      "k": "h",
      "t": "比较涵盖的范围"
    },
    {
      "k": "ul",
      "items": [
        "规范设计：这些示例还运行了 STAAD 的钢结构和混凝土设计。这部分没有复现；比较只涵盖分析。",
        "STAAD 文件：Stabileo 目前还不能打开 .std 文件。这些示例是用应用之外的脚本转换的。"
      ]
    },
    {
      "k": "h",
      "t": "建模工具和结果输出"
    },
    {
      "k": "p",
      "t": "这些示例使用了 STAAD 用户每天都会用到的工具，其中用到的工具在 Stabileo PRO 中都有。唯一的例外是第一个示例中按中国规范 GB 50011 生成的地震力，在这里作为施加的荷载输入。"
    },
    {
      "k": "ul",
      "items": [
        "几何：沿向量或绕轴复制，并在副本之间生成连接杆件；镜像；旋转；在杆件交叉处打断；合并共线杆件；按位置重新编号；用板填充洞口。",
        "杆件：释放和半刚性端部、整体或局部坐标下的端部偏心、截面转角、按声明属性定义的截面，以及只受拉、只受压或不参与分析的杆件。",
        "模型：命名分组、楼层刚性隔板、弹性支座、按受荷面积分配到梁上的面荷载，以及每个工况各自带系数和方向的自重。",
        "分析：荷载组合、按组合的 P-Delta、屈曲、模态和反应谱分析。",
        "结果：一个 Excel 项目工作簿，包含每个工况和每个组合的支座反力、位移、杆端内力和沿每根杆件的内力、挠度、包络、最大值和平衡校核（正是本次比较读取的表格），以及一份计算书。"
      ]
    },
    {
      "k": "h",
      "t": "什么时候还不适合"
    },
    {
      "k": "ul",
      "items": [
        "如果您需要成熟商业程序所具备的设计规范范围和数十年的使用记录：Stabileo 的规范设计仍在开发中。",
        "如果贵公司要求软件经过持证工程师的独立审核：这项审核尚未进行。"
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro 是 Bentley Systems 的商标。Stabileo 与 Bentley 没有关联，也未获得其认可。列出示例名称是为了便于查找；本页的模型由我们自己建立。"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "我们如何检验结果，以及检验止于何处："
    }
  ],
  "faqTitle": "常见问题",
  "faq": [
    {
      "q": "Stabileo 能打开 STAAD.Pro 文件吗？",
      "a": "还不能。本页的示例是用应用之外的脚本从其 STAAD 输入文件转换而来的。Stabileo 可以打开 DXF 和 IFC 图纸、它自己的文件以及一个 Excel 模板。"
    },
    {
      "q": "Stabileo 和 STAAD.Pro 的结果相同吗？",
      "a": "在我们比较的四个示例中，支座反力、节点平动位移、轴力、弯矩和扭矩在每个点上都一致，力在 0.5% 以内，位移在 1% 以内。剩下的差异出现在少数剪力和转角上，本页说明了每一处的来源。"
    },
    {
      "q": "Stabileo 真的免费吗？",
      "a": "用于浏览器中结构分析的核心程序是开源的，对所有人免费。规范设计模块对高校和帮助我们测试的用户免费。Stabileo AI 对所有人（包括高校）均为付费，通过 Stabileo+ 订阅使用。如果你使用自己的 AI 服务商密钥，则由该服务商向你收费，不需要 Stabileo+。"
    },
    {
      "q": "它能在 Mac 或 Linux 上运行吗？",
      "a": "可以。它在任何现代浏览器中运行，不限操作系统。"
    }
  ]
};

export default body;
