import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Tích hợp của Stabileo với các phần mềm kết cấu khác",
  "metaTitle": "Tích hợp: Stabileo với SAP2000, ETABS, STAAD.Pro, Revit, Tekla và IDEA StatiCa",
  "description": "Cách Stabileo trao đổi mô hình với phần mềm khác: tệp hai chiều, kết nối trực tiếp qua Stabileo Connect và ý kiến thứ hai về kết quả.",
  "eyebrow": "Tích hợp",
  "lead": "Stabileo làm việc cùng các phần mềm nhóm bạn đang dùng. Một mô hình được đưa vào từ phần mềm khác hoặc gửi trả lại, qua tệp hoặc trực tiếp, và kết quả của nó có thể so sánh với kết quả của Stabileo. Chúng nằm trong PRO, tại Dự án › Liên kết.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Phần mềm và cách kết nối",
      "head": [
        "Phần mềm",
        "Qua tệp",
        "Trực tiếp",
        "Những gì được truyền"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k hai chiều",
          "Qua Stabileo Connect",
          "Mô hình; tiết diện và nội lực đầu thanh được gửi lại; kết quả cho ý kiến thứ hai"
        ],
        [
          "ETABS",
          ".e2k hai chiều",
          "Qua Stabileo Connect",
          "Mô hình cùng các tầng; kết quả cho ý kiến thứ hai"
        ],
        [
          "STAAD.Pro",
          ".std hai chiều",
          "Qua Stabileo Connect",
          "Mô hình; tiết diện và nội lực đầu thanh được gửi lại"
        ],
        [
          "Revit",
          "Tệp xuất của nó",
          "Tiện ích bổ sung Revit",
          "Mô hình phân tích"
        ],
        [
          "Tekla Structures",
          "Tệp xuất của nó",
          "Cầu nối Tekla",
          "Mô hình phân tích"
        ],
        [
          "IDEA StatiCa",
          "Liên kết kèm nội lực",
          "—",
          "Kết quả kiểm tra liên kết được gửi lại, liên kết không đạt đứng đầu"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF hai chiều",
          "—",
          "Mô hình"
        ],
        [
          "IFC 4",
          "Chế độ xem phân tích kết cấu",
          "—",
          "Mô hình"
        ],
        [
          "Excel",
          "Bảng tính hai chiều",
          "—",
          "Mô hình và kết quả"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Qua tệp"
    },
    {
      "k": "p",
      "t": "Mọi định dạng đều đi qua cùng một mô hình trao đổi, theo đơn vị SI với trục Z hướng lên. Những gì không thể chuyển sang sẽ được liệt kê trước khi bất cứ thứ gì trong mô hình của bạn bị thay thế. Sàn và tường được đưa vào dưới dạng vỏ đã chia lưới, và tải phân bố trên sàn được giữ nguyên khi cập nhật."
    },
    {
      "k": "h",
      "t": "Trực tiếp, qua Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect là một máy chủ nhỏ chạy trên máy tính Windows của bạn, cạnh phần mềm đó và dùng giấy phép của nó. Sau khi ghép đôi, mô hình liên kết chỉ cập nhật những gì đã thay đổi, và tiết diện cùng nội lực đầu thanh được gửi lại. Không có gì kết nối cho đến khi bạn mở hộp thoại của nó."
    },
    {
      "k": "h",
      "t": "Ý kiến thứ hai"
    },
    {
      "k": "p",
      "t": "Giải một mô hình đến từ SAP2000 hoặc ETABS rồi so sánh phản lực, chuyển vị, nội lực thanh, chu kỳ và chuyển vị lệch tầng với kết quả của chính phần mềm đó. Mỗi nhóm được đánh giá là khớp (trong 2 %), gần (trong 5 %) hoặc khác, mỗi dòng dẫn tới nút hoặc thanh tương ứng, và bảng so sánh có thể tải về dạng CSV."
    },
    {
      "k": "note",
      "t": "Các tích hợp đang ở giai đoạn beta. Connect chưa có trình cài đặt được ký, và các bộ điều hợp trực tiếp đang được kiểm tra với từng phần mềm trên Windows."
    }
  ],
  "faqTitle": "Câu hỏi thường gặp",
  "faq": []
};

export default body;
