import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo 走向世界：语言、型钢与规范",
  "metaTitle": "Stabileo 的语言、型钢截面与设计规范，按国家一览",
  "description": "Stabileo 目前有多少种语言、截面、材料，以及荷载、地震、混凝土、钢结构、木结构和桥梁规范；哪些即将推出，哪些已列入计划。",
  "eyebrow": "覆盖范围",
  "lead": "每个国家都有自己的语言、型钢截面和规范。本面板统计 Stabileo 已经提供的内容、即将推出的内容和已列入计划的内容。已提供的部分在每次发布网站时直接从程序代码中统计，因此面板会自动保持最新。",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "语言",
          "catalogues": "截面与材料库",
          "loads": "荷载",
          "design": "设计"
        },
        "areas": {
          "languages": "语言",
          "sections": "型钢截面",
          "materials": "材料",
          "loads": "荷载与组合",
          "wind": "风荷载",
          "seismic": "地震",
          "concrete": "钢筋混凝土",
          "steel": "钢结构",
          "masonry": "砌体",
          "timber": "木结构",
          "bridges": "桥梁"
        },
        "units": {
          "languages": {
            "one": "{n} 种语言",
            "other": "{n} 种语言"
          },
          "sections": {
            "one": "{n} 个截面",
            "other": "{n} 个截面"
          },
          "materials": {
            "one": "{n} 个等级",
            "other": "{n} 个等级"
          },
          "loads": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "wind": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "seismic": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "concrete": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "steel": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "masonry": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "timber": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          },
          "bridges": {
            "one": "{n} 部规范",
            "other": "{n} 部规范"
          }
        },
        "available": "已提供",
        "review": "即将推出",
        "planned": "已列入计划",
        "none": "尚未覆盖",
        "map": "在地图上查看",
        "mapNote": "每个国家按其所拥有内容中最好的状态着色。一种语言会为其作为官方语言的国家着色。EN 规范采用推荐值；在各国的国家附录中，目前只有英国的附录。"
      }
    },
    {
      "k": "h",
      "t": "如何统计"
    },
    {
      "k": "ul",
      "items": [
        "已提供：已经上线 stabileo.com 的内容。每次发布时根据程序中的截面库和规范列表统计。",
        "即将推出：已经完成、正在审查、尚未发布的内容。",
        "已列入计划：已写入路线图并确定了具体规范、但还没有进入审查的内容。",
        "截面逐个统计，按定义该截面的标准所属的国家或地区归类。材料指各地区提供的钢材、铝材、混凝土和木材等级。"
      ]
    },
    {
      "k": "h",
      "t": "规范“已提供”是什么意思"
    },
    {
      "k": "p",
      "t": "意思是 Stabileo 会应用它：按其条文进行验算，并在结果中注明每一条条文。已提供的规范在完成验证之前仍可能标注为试验性，例如目前的 CIRSOC 301。每种已提供的语言都是完整翻译的：程序、网站、博客和版本说明。"
    },
    {
      "k": "note",
      "t": "缺少你的语言或你所在国家的规范？请在程序中通过“发送留言”告诉我们。"
    }
  ],
  "faqTitle": "常见问题",
  "faq": [
    {
      "q": "面板多久更新一次？",
      "a": "每次发布网站时更新。已提供的部分在构建网站时从 Stabileo 的代码中统计，不需要任何人手动修改。"
    },
    {
      "q": "为什么已列入计划的规范还没有提供？",
      "a": "因为它必须先与官方文本和独立的算例进行核对。之后才会编写、测试并进入审查。"
    }
  ]
};

export default body;
