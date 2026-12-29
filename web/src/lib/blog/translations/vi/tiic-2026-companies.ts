import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Giới thiệu Stabileo với các doanh nghiệp của Phòng Xây dựng Argentina",
  "excerpt": "Ngày 2 tháng 12, chúng tôi giới thiệu Stabileo với các doanh nghiệp liên quan đến Phòng Xây dựng Argentina, CPAU và INTI: nó đến từ đâu, tự trang trải như thế nào, và chúng tôi muốn xây dựng gì cùng các công ty xây dựng.",
  "blocks": [
    {
      "k": "p",
      "t": "Ngày 2 tháng 12, chúng tôi tham gia một phiên của chương trình TIIC thuộc Phòng Xây dựng Argentina, cùng các doanh nghiệp liên quan đến Phòng, CPAU (hội đồng kiến trúc sư và nhà quy hoạch Buenos Aires) và INTI. Mỗi dự án trong khóa 2026 có tám phút. Chúng tôi dùng thời gian đó để giải thích Stabileo là gì và chúng tôi muốn làm gì cùng ngành."
    },
    {
      "k": "photo",
      "src": "tiic-2026-companies-room",
      "w": 1280,
      "h": 720,
      "alt": "Bautista Chesta đứng trình bày trước khán giả đang ngồi; trên màn hình là trang chiếu về bảng gia công và thống kê cốt thép.",
      "caption": "Buổi trình bày ngày 2 tháng 12, với trang chiếu về bảng gia công cốt thép trên màn hình."
    },
    {
      "k": "h",
      "t": "Một năm trong tám phút"
    },
    {
      "k": "p",
      "t": "Chúng tôi dùng thời gian để tóm tắt một năm. Stabileo bắt đầu tại trường kỹ thuật của Đại học Buenos Aires như một công cụ giảng dạy: chúng tôi muốn sinh viên có thể vẽ một khung, giải nó và hiểu mỗi kết quả đến từ đâu. Điều đó trở thành chế độ Cơ bản, hiện được dùng trong các môn học suốt cả chương trình."
    },
    {
      "k": "p",
      "t": "Với PRO, nó trở thành phần mềm chuyên nghiệp cạnh tranh với các chương trình thương mại lớn: cả một tòa nhà được mô hình hóa trên bản vẽ kiến trúc, với tải CIRSOC, các tổ hợp tải và thuyết minh tính toán. Và với phần nghiên cứu, nó còn trở thành nơi nghiên cứu phần tử hữu hạn, nơi chúng tôi tái tạo các bài báo đã công bố bằng bộ giải của chính mình."
    },
    {
      "k": "photo",
      "src": "tiic-2026-companies-users",
      "w": 1280,
      "h": 720,
      "alt": "Bautista Chesta nói bên cạnh màn hình, đang hiển thị trang chiếu về những người dùng đầu tiên với bản đồ các liên hệ ở nhiều nước.",
      "caption": "Trang chiếu về những người dùng đầu tiên và các liên hệ ở nước khác."
    },
    {
      "k": "p",
      "t": "Khi chúng tôi nói nó miễn phí, câu hỏi tiếp theo là nó tự trang trải bằng cách nào. Việc phân tích vẫn miễn phí, còn các dịch vụ xung quanh thì trả phí. Dịch vụ đầu tiên là một trợ lý AI, dự kiến vào đầu năm 2027, dựng mô hình từ bản vẽ kiến trúc. Trợ lý hoạt động bên trên chương trình: các con số vẫn đến từ bộ giải, và kỹ sư vẫn là người ký dự án."
    },
    {
      "k": "h",
      "t": "Từ tính toán đến công trường"
    },
    {
      "k": "p",
      "t": "Phần khán giả này quan tâm nhất là phần cuối. Một dự án kết cấu ngày nay thường đi qua nhiều chương trình: một cho phân tích, một cho bê tông cốt thép, một cho liên kết thép, rồi CAD và bảng tính. Ngoài giấy phép, điều đó còn có nghĩa là nhập cùng một thông tin nhiều lần. Chúng tôi muốn tất cả đến từ một mô hình duy nhất."
    },
    {
      "k": "p",
      "t": "Chúng tôi trình bày phần thiết kế bê tông cốt thép đang phát triển, đi qua các cấu kiện của tòa nhà đã phân tích và đề xuất cốt thép cho từng cấu kiện, cùng bảng gia công thép được tạo ra từ đó. Với ví dụ tòa nhà bảy tầng, bảng liệt kê từng thanh thép với hình dạng, chiều dài và khối lượng, và xuất ra Excel, CSV và BVBS, định dạng mà máy cắt và uốn thép đọc được."
    },
    {
      "k": "img",
      "base": "blog/tiic-2026-rebar-schedule",
      "w": 1600,
      "h": 900,
      "alt": "Trang chiếu trình bày có tiêu đề tiếng Tây Ban Nha \"Bảng gia công và thống kê cốt thép\", với các con số 9658 thanh thép và 16,9 t cốt thép, cùng bảng của Stabileo với tổng theo đường kính thanh và theo loại cấu kiện.",
      "caption": "Trang chiếu về bảng thống kê cốt thép, với bảng của ví dụ tòa nhà bảy tầng."
    },
    {
      "k": "table",
      "caption": "Các con số chúng tôi đã trình bày.",
      "head": [
        "Nội dung",
        "Số lượng"
      ],
      "rows": [
        [
          "Thanh thép trong ví dụ tòa nhà",
          "9658"
        ],
        [
          "Khối lượng cốt thép, t",
          "16,9"
        ],
        [
          "Tài khoản đăng ký trên Stabileo tính đến 30 tháng 11",
          "223"
        ],
        [
          "Số lần phân tích trong bảy ngày trước đó",
          "1699"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Một bảng đúng theo tính toán chưa chắc đã dùng được cho những người cắt, uốn và đặt thép. Còn nhiều việc phải làm: tối ưu cách cắt thép cây để giảm hao hụt, chuẩn hóa hình dạng và đường kính, và cập nhật thống kê khi thiết kế thay đổi. Thiết kế bê tông và các bảng vẫn đang phát triển và sẽ ra mắt theo từng giai đoạn."
    },
    {
      "k": "h",
      "t": "Linux của kỹ thuật kết cấu"
    },
    {
      "k": "p",
      "t": "Sau buổi trình bày, một người tham dự gọi chúng tôi là \"Linux của kỹ thuật kết cấu\". Đó là một phép so sánh chúng tôi thích: một chương trình miễn phí và mã nguồn mở mà ai cũng có thể dùng, xem lại và cải tiến."
    },
    {
      "k": "h",
      "t": "Chúng tôi đang tìm gì"
    },
    {
      "k": "p",
      "t": "Chúng tôi đang ở thời điểm vẫn có thể quyết định xây dựng gì và như thế nào, và chúng tôi muốn quyết định điều đó cùng các công ty xây dựng: xem các dự án thật, so sánh với hồ sơ họ đã có, và hiểu con đường hiện nay từ lúc nhận được bản vẽ kết cấu cho đến khi thép được đặt vào vị trí."
    },
    {
      "k": "p",
      "t": "Nếu bạn làm việc tại một công ty xây dựng và muốn dùng thử Stabileo, hoặc kể cho chúng tôi cách bạn đang bóc tách khối lượng hiện nay, hãy viết cho chúng tôi. Việc phân tích là miễn phí và chạy trong trình duyệt."
    },
    {
      "k": "link",
      "slug": "tiic-2026-second-place",
      "t": "Tháng 10, giải nhì chương trình TIIC:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cách chúng tôi kiểm tra kết quả của bộ giải:"
    }
  ]
};

export default body;
