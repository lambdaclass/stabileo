import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Giải pháp thay thế STAAD.Pro miễn phí, mã nguồn mở, được kiểm tra trên chính các ví dụ của nó",
  "description": "Bốn ví dụ của STAAD.Pro được dựng lại trong Stabileo và giải trong cả hai chương trình, từng giá trị một: những gì khớp, và mỗi chênh lệch đến từ đâu.",
  "eyebrow": "Giải pháp thay thế STAAD.Pro",
  "lead": "Stabileo là phần mềm phân tích kết cấu miễn phí, mã nguồn mở (AGPL-3.0), chạy trong trình duyệt, không cần cài đặt, khóa bản quyền hay tài khoản. Chúng tôi lấy bốn ví dụ đi kèm STAAD.Pro, dựng lại chúng trong Stabileo theo đúng từng nút, giải trong cả hai chương trình và so sánh 229.866 giá trị. Phản lực, chuyển vị thẳng của nút, lực dọc, mômen và mômen xoắn khớp ở mọi điểm. Số ít chênh lệch còn lại nằm ở lực cắt và góc xoay, và bên dưới chúng tôi chỉ ra mỗi chênh lệch đến từ đâu: với lực cắt bên trong nhịp, giá trị của Stabileo là giá trị chính xác. Bạn có thể mở chúng từ trang này và tự so sánh.",
  "blocks": [
    {
      "k": "h",
      "t": "Bốn ví dụ của STAAD.Pro, được giải trong cả hai chương trình"
    },
    {
      "k": "p",
      "t": "Mỗi ví dụ được một đoạn mã dựng lại từ tệp đầu vào STAAD (.std): cùng hình học và cách đánh số, gối, liên kết khớp, độ lệch tâm và hướng của thanh, vật liệu, tiết diện theo đặc trưng đã khai báo, trường hợp tải, tải và tổ hợp. Các tải do STAAD tự tạo, như lực động đất hoặc tải phân bố diện tích đã được chia lên dầm, được nhập dưới dạng tải mà STAAD đã đặt. Sau đó cả hai chương trình giải từng mô hình và một đoạn mã thứ hai so sánh mọi giá trị: phản lực, chuyển vị và góc xoay của mọi nút và sáu nội lực thanh tại 13 điểm dọc theo mỗi thanh, cho mọi trường hợp tải và tổ hợp."
    },
    {
      "k": "table",
      "caption": "Stabileo so với STAAD.Pro trên các ví dụ của nó, đo ngày 3 tháng 12 năm 2026. Dung sai: 0,5 % cho lực và 1 % cho chuyển vị, với ngưỡng dưới 0,01 kN, 0,05 kN·m, 0,01 mm và 10⁻⁷ rad.",
      "head": [
        "Ví dụ của STAAD.Pro",
        "Trong Stabileo",
        "Giá trị được so sánh",
        "Trong dung sai",
        "Phần còn lại"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Kiểm chứng 06: khung thép phẳng, 5 tầng",
          "2076",
          "2076",
          "Không có"
        ],
        [
          "Steel Framed Warehouse Example",
          "Kiểm chứng 02: nhà kho nhẹ với giàn mái",
          "28962",
          "28962",
          "Không có"
        ],
        [
          "Area Loads Example",
          "Kiểm chứng 07: khung bê tông bốn tầng với tải sàn",
          "18648",
          "18345",
          "277 lực cắt bên trong nhịp, nơi giá trị của Stabileo khớp với giá trị chính xác còn của STAAD lệch đến 1,8 %; 26 góc xoay nút chênh lệch dưới 0,7 micrôradian"
        ],
        [
          "Cabled stayed Tower Example",
          "Kiểm chứng 05: tháp giàn có dây néo",
          "180180",
          "179604",
          "576 lực cắt trong các dây néo chỉ chịu kéo, nơi STAAD báo một lực cắt mà không có mômen đi kèm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Từng chênh lệch một"
    },
    {
      "k": "ul",
      "items": [
        "Lực cắt bên trong nhịp (Area Loads Example): khi tích phân tải của mỗi dầm bằng tay, lực cắt của Stabileo khớp với giá trị chính xác tại cả 277 điểm còn của STAAD lệch 0,5 % đến 1,8 %. Ví dụ, trên dầm 72, cách nút đầu 5,96 m, lực cắt chính xác là −16,33 kN, Stabileo cho −16,33 kN và STAAD cho −16,68 kN. Mômen của cả hai chương trình khớp ở mọi điểm.",
        "Góc xoay nút (Area Loads Example): chênh lệch dưới 0,7 micrôradian. Các dầm trong ví dụ này được phân tích có kể đến biến dạng cắt, và Stabileo cũng đưa nó vào lực ngàm đầu thanh do tải trong nhịp. Trên một dầm kiểm thử với cùng tải, Stabileo khớp với lời giải chính xác đến sáu chữ số.",
        "Lực cắt trong dây néo (Cabled stayed Tower Example): dây néo chỉ chịu kéo. Khi có gió lên dây, STAAD báo một lực cắt thay đổi dọc thanh nhưng mômen bằng không, trong khi lực cắt như vậy luôn đi kèm một mômen. Stabileo xem chúng là thanh giàn, chỉ có lực dọc, và lực dọc đó khớp với STAAD ở mọi điểm."
      ]
    },
    {
      "k": "h",
      "t": "Mở chúng trong Stabileo PRO"
    },
    {
      "k": "p",
      "t": "Đây là các ví dụ cơ bản đi kèm STAAD.Pro, được mô hình hóa một đối một. Mỗi liên kết mở mô hình trong Stabileo PRO, ở thẻ mới, và giải nó. Mở cùng tệp trong STAAD.Pro và bạn có thể so sánh bất kỳ nút hay thanh nào cạnh nhau: cách đánh số giống nhau, với trục Z hướng lên thay cho Y và đơn vị SI."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Mở kiểm chứng 06 trong Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, một khung hai nhịp năm tầng chịu lực động đất do STAAD tạo ra:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Mở kiểm chứng 02 trong Stabileo PRO",
      "t": "Steel Framed Warehouse Example, ba khung cổng với giàn mái, xà gồ và giằng:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Mở kiểm chứng 07 trong Stabileo PRO",
      "t": "Area Loads Example, một tòa nhà bê tông với sàn không đều, sàn cứng tuyệt đối và tải sàn:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Mở kiểm chứng 05 trong Stabileo PRO",
      "t": "Cabled stayed Tower Example, một tháp cao 57,6 m được giữ bằng mười tám dây néo chỉ chịu kéo:"
    },
    {
      "k": "h",
      "t": "Phạm vi so sánh"
    },
    {
      "k": "ul",
      "items": [
        "Thiết kế theo tiêu chuẩn: các ví dụ cũng chạy phần thiết kế thép và bê tông của STAAD. Phần đó không được tái tạo; việc so sánh bao gồm phân tích.",
        "Tệp STAAD: Stabileo chưa mở được tệp .std. Các ví dụ này được một đoạn mã bên ngoài ứng dụng chuyển đổi."
      ]
    },
    {
      "k": "h",
      "t": "Công cụ mô hình hóa và xuất kết quả"
    },
    {
      "k": "p",
      "t": "Các ví dụ dùng những công cụ mà người dùng STAAD dùng hằng ngày, và những công cụ chúng dùng đều có trong Stabileo PRO. Ngoại lệ là lực động đất của ví dụ đầu tiên, được tạo theo GB 50011 của Trung Quốc, ở đây được nhập dưới dạng tải đã đặt."
    },
    {
      "k": "ul",
      "items": [
        "Hình học: lặp theo một vectơ hoặc quanh một trục, với thanh nối giữa các bản sao; đối xứng gương; xoay; chia thanh tại chỗ giao nhau; gộp các thanh thẳng hàng; đánh số lại theo vị trí; lấp lỗ bằng tấm.",
        "Thanh: liên kết khớp và đầu thanh nửa cứng, độ lệch tâm đầu thanh theo trục tổng thể hoặc trục cục bộ, góc xoay tiết diện, tiết diện theo đặc trưng đã khai báo, và các thanh chỉ chịu kéo, chỉ chịu nén hoặc để không hoạt động.",
        "Mô hình: các nhóm có tên, sàn cứng tuyệt đối, gối đàn hồi, tải phân bố diện tích chia lên dầm theo diện tích chịu tải, và trọng lượng bản thân theo từng trường hợp với hệ số và hướng riêng.",
        "Phân tích: tổ hợp tải, P-Delta theo từng tổ hợp, ổn định, dao động riêng và phổ phản ứng.",
        "Kết quả: một sổ tính Excel của dự án với phản lực, chuyển vị, lực đầu thanh và nội lực dọc theo mỗi thanh, độ võng, đường bao, giá trị lớn nhất và kiểm tra cân bằng tĩnh cho mọi trường hợp và tổ hợp (các bảng mà phép so sánh này đã đọc), và một thuyết minh tính toán."
      ]
    },
    {
      "k": "h",
      "t": "Khi nào chưa phù hợp"
    },
    {
      "k": "ul",
      "items": [
        "Nếu bạn cần phạm vi tiêu chuẩn thiết kế và hàng chục năm kinh nghiệm của một chương trình thương mại lâu đời: thiết kế theo tiêu chuẩn trong Stabileo vẫn đang phát triển.",
        "Nếu công ty bạn yêu cầu phần mềm được một kỹ sư có chứng chỉ thẩm định độc lập: việc thẩm định đó chưa diễn ra."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro là nhãn hiệu của Bentley Systems. Stabileo không liên kết với Bentley và không được Bentley xác nhận. Các ví dụ được nêu tên để bạn có thể tìm thấy chúng; các mô hình trên trang này là của chúng tôi."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cách chúng tôi kiểm tra kết quả, và các kiểm tra dừng ở đâu:"
    }
  ],
  "faqTitle": "Câu hỏi thường gặp",
  "faq": [
    {
      "q": "Stabileo có mở được tệp STAAD.Pro không?",
      "a": "Chưa. Các ví dụ trên trang này được một đoạn mã bên ngoài ứng dụng chuyển đổi từ tệp đầu vào STAAD. Stabileo mở được bản vẽ DXF và IFC, tệp của chính nó và một mẫu Excel."
    },
    {
      "q": "Stabileo và STAAD.Pro có cho cùng kết quả không?",
      "a": "Trên bốn ví dụ chúng tôi đã so sánh, phản lực, chuyển vị thẳng của nút, lực dọc, mômen và mômen xoắn khớp ở mọi điểm, trong phạm vi 0,5 % cho lực và 1 % cho chuyển vị. Các chênh lệch còn lại nằm ở một vài lực cắt và góc xoay, và trang này giải thích mỗi chênh lệch đến từ đâu."
    },
    {
      "q": "Stabileo có thật sự miễn phí không?",
      "a": "Chương trình lõi, dùng để phân tích kết cấu ngay trong trình duyệt, là mã nguồn mở và miễn phí cho mọi người. Các mô-đun thiết kế theo tiêu chuẩn miễn phí cho các trường đại học và cho những ai giúp chúng tôi thử nghiệm. Stabileo AI có trả phí với mọi người, kể cả các trường đại học, qua gói đăng ký Stabileo+. Nếu bạn dùng khóa riêng của một nhà cung cấp AI, nhà cung cấp đó sẽ tính phí bạn và bạn không cần Stabileo+."
    },
    {
      "q": "Nó có chạy trên Mac hoặc Linux không?",
      "a": "Có. Nó chạy trong mọi trình duyệt hiện đại, trên mọi hệ điều hành."
    }
  ]
};

export default body;
