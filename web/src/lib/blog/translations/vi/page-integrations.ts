import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Tích hợp của Stabileo với các phần mềm kết cấu khác",
  "metaTitle": "Tích hợp: Stabileo với SAP2000, ETABS, STAAD.Pro, Revit, Tekla và IDEA StatiCa",
  "description": "Cách Stabileo trao đổi mô hình với phần mềm khác: tệp hai chiều, kết nối trực tiếp qua Stabileo Connect và ý kiến thứ hai về kết quả.",
  "eyebrow": "Tích hợp",
  "lead": "Stabileo làm việc cùng các phần mềm nhóm bạn đang dùng. Một mô hình được đưa vào từ phần mềm khác hoặc gửi trả lại, qua tệp hoặc trực tiếp, và kết quả của nó có thể so sánh với kết quả của Stabileo. Chúng nằm trong PRO, tại Dự án › Liên kết.",
  "blocks": [
    {
      "k": "h",
      "t": "Có sẵn hôm nay"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Những gì mỗi phần mềm trao đổi, qua tệp và trực tiếp",
      "head": [
        "Phần mềm",
        "Qua tệp",
        "Trực tiếp",
        "Những gì được truyền"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std hai chiều",
          "OpenSTAAD, qua Stabileo Connect",
          "Mô hình; tiết diện và nội lực đầu thanh được gửi lại"
        ],
        [
          "SAP2000",
          ".s2k và .$2k hai chiều",
          "API của CSI, qua Stabileo Connect",
          "Mô hình; tiết diện, nội lực đầu thanh và kết quả cho ý kiến thứ hai"
        ],
        [
          "ETABS",
          ".e2k và .$et hai chiều",
          "API của CSI, qua Stabileo Connect",
          "Mô hình cùng các tầng, sàn cứng và nguồn khối lượng; kết quả cho ý kiến thứ hai"
        ],
        [
          "Revit 2024–2027",
          "Tệp xuất của nó, dạng .json",
          "Tiện ích bổ sung Revit",
          "Mô hình phân tích; tiết diện và nội lực đầu thanh được gửi lại"
        ],
        [
          "Tekla Structures 2024–2026",
          "Tệp xuất của nó, dạng .json",
          "Cầu nối Tekla",
          "Mô hình phân tích; tiết diện và nội lực đầu thanh được gửi lại"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Qua Stabileo Connect",
          "Liên kết được gửi đi kèm nội lực; kết quả kiểm tra CBFEM được gửi về, liên kết không đạt đứng đầu"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) hai chiều",
          "—",
          "Mô hình"
        ],
        [
          "IFC 4",
          "Chế độ xem phân tích kết cấu, hai chiều",
          "—",
          "Mô hình"
        ],
        [
          "Excel",
          "Bảng tính hai chiều",
          "—",
          "Mô hình và kết quả"
        ],
        [
          "DXF",
          "Mặt bằng và khung, nhập vào",
          "—",
          "Hình học để dựng mô hình lên trên"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Nằm ở đâu"
    },
    {
      "k": "p",
      "t": "Trong PRO, mở Dự án. Thẻ Liên kết, bên dưới Nhập/Xuất, liệt kê các phần mềm, và khi dự án đã liên kết thì ghi tên phần mềm và tài liệu. Bên trong có ba nhóm: qua tệp, trực tiếp và so sánh kết quả. Không có gì chạy cho đến khi bạn nhấn một nút."
    },
    {
      "k": "h",
      "t": "Qua tệp"
    },
    {
      "k": "p",
      "t": "Mọi định dạng đều đi qua cùng một mô hình trao đổi, theo đơn vị SI với trục Z hướng lên. Những gì không thể chuyển sang sẽ được liệt kê trước khi thay thế bất cứ thứ gì, và Ctrl+Z trả lại mô hình bạn đã có. Sàn và tường được đưa vào dưới dạng vỏ đã chia lưới, và tải phân bố trên sàn trở thành tải sàn được giữ nguyên khi cập nhật mô hình."
    },
    {
      "k": "h",
      "t": "Trực tiếp, qua Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect là một chương trình Windows nhỏ chạy cạnh các phần mềm của bạn, với giấy phép của chúng, và chỉ lắng nghe trên chính máy tính của bạn. Trình duyệt được ghép đôi bằng một mã sáu chữ số chỉ dùng được một lần. Dự án đã liên kết lưu các mã định danh của phần mềm kia, mỗi lần cập nhật chỉ áp dụng các thay đổi bạn chọn trong một bước hoàn tác, và tiết diện cùng nội lực đầu thanh được gửi lại sau khi bạn chấp nhận danh sách thay đổi. Mỗi bộ điều hợp tự kiểm tra và cho biết cần sửa gì, và Connect chỉ được liên hệ khi bạn mở hộp thoại của nó."
    },
    {
      "k": "h",
      "t": "Ý kiến thứ hai"
    },
    {
      "k": "p",
      "t": "Giải một mô hình đến từ SAP2000 hoặc ETABS rồi so sánh phản lực, phản lực chân công trình, chuyển vị, nội lực tại cùng các điểm, chu kỳ và chuyển vị lệch tầng với kết quả của chính phần mềm đó, đọc từ bảng tính, bảng xuất, bảng in hoặc trực tiếp qua Connect. Mỗi nhóm được đánh giá là khớp (trong 2 %), gần (trong 5 %) hoặc khác, mỗi dòng dẫn tới nút hoặc thanh tương ứng, và bảng so sánh có thể tải về dạng CSV."
    },
    {
      "k": "h",
      "t": "Đã kiểm tra với dữ liệu thật"
    },
    {
      "k": "ul",
      "items": [
        "Bảy ví dụ STAAD.Pro do Bentley công bố: tổng bằng phép kiểm tra cân bằng của chính STAAD, và phản lực sai khác trong 1 %.",
        "Các tệp xuất SAP2000 công khai: mọi tệp xuất nhất quán đều khớp với Stabileo trong 0,3 %.",
        "Quy ước dấu giữa các phần mềm CSI và Stabileo, đã kiểm tra bằng kết quả thật cho cả sáu thành phần nội lực."
      ]
    },
    {
      "k": "h",
      "t": "Dự kiến"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Những gì sắp tới, và mỗi mục cần gì",
      "head": [
        "Tích hợp",
        "Trạng thái",
        "Cần gì"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "Đang chuẩn bị",
          "Trình cài đặt có chữ ký, trang tải về và xác thực hai chiều giữa Connect và trình duyệt"
        ],
        [
          "Rhino (.3dm)",
          "Đang xem xét",
          "Mở mô hình Rhino làm hình học để phân tích"
        ],
        [
          "RFEM",
          "Dự kiến, trực tiếp",
          "Giấy phép API của Dlubal; hiện mô hình RFEM đi qua SAF"
        ],
        [
          "RAM Structural System",
          "Dự kiến",
          "Trao đổi qua ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "Đang thử nghiệm",
          "Mỗi bộ điều hợp trực tiếp được kiểm tra với phần mềm thật trên Windows"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Các tích hợp đang ở giai đoạn beta và hiện miễn phí."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Để yêu cầu tính toán ngay từ Claude, Codex hoặc Cursor:"
    }
  ],
  "faqTitle": "Câu hỏi thường gặp",
  "faq": []
};

export default body;
