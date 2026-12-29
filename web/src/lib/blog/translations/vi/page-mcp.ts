import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo trong trợ lý AI của bạn",
  metaTitle: "Stabileo MCP: phân tích kết cấu trong Claude, Codex và Cursor",
  description: "Yêu cầu Claude, Codex hoặc Cursor tính khung, bản sàn hay nhà xưởng. Bộ giải mã nguồn mở của Stabileo tính trên máy của bạn và vẽ biểu đồ trong hội thoại.",
  eyebrow: "Stabileo MCP · beta",
  lead: "Hãy mô tả kết cấu như khi nói với một đồng nghiệp. Trợ lý dựng mô hình, bộ giải của Stabileo tính ngay trên máy tính của bạn và các biểu đồ hiện ra trong cuộc trò chuyện. Một liên kết mở đúng mô hình đó trong Stabileo để bạn làm tiếp.",
  action: {
    label: "Cài đặt",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Hãy hỏi như thế này",
    },
    {
      k: "p",
      t: "Bốn câu hỏi thường ngày, kèm các con số Stabileo đưa ra cho từng câu. Những gì câu hỏi chưa nêu, như mác thép hay hệ giằng, trợ lý sẽ tự chọn và báo cho bạn. Con số của bạn có thể khác đôi chút.",
    },
    {
      k: "ask",
      t: "Nhà xưởng thép nhịp 20 m, dài 30 m, cao 7 m: cột HEB 240, thanh cánh IPE 200 và xà gồ UPN 140. Mái chịu tĩnh tải 0,3 kN/m² và hoạt tải 0,5 kN/m². Tổ hợp 1.2D + 1.6L và cho tôi xem lực dọc.",
      answer: "Một mô hình 353 thanh, gồm giàn, cột, xà gồ và hệ giằng, được tính và vẽ ngay trong hội thoại.",
      figures: [
        ["20,7 t", "thép"],
        ["−279,7 kN", "lực dọc lớn nhất, ở một thanh cánh trên"],
        ["51,7 mm", "chuyển vị đứng lớn nhất dưới 1.2D + 1.6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Biểu đồ lực dọc của nhà xưởng trong khung xem mà Stabileo mở bên trong hội thoại",
      },
    },
    {
      k: "ask",
      t: "Khung nhịp 6 m, cao 4 m, cột HEB 200 ngàm và dầm IPE 300, tĩnh tải 15 kN/m trên dầm và gió 10 kN ở đỉnh. Với 1.2D + 1.6W, một phần mềm khác cho tôi phản lực đứng 58,5 kN và 52 kN, và 36,3 kN·m ở chân cột phải. Bạn có đồng ý không?",
      answer: "Mỗi con số nhận một kết luận riêng, kèm dung sai đã dùng để đánh giá.",
      figures: [
        ["58,5 kN", "khớp: Stabileo cho 58,55 kN"],
        ["36,3 kN·m", "cùng độ lớn, trái dấu: cần kiểm tra quy ước dấu"],
        ["52 kN", "khác: Stabileo cho 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Biểu đồ mô men uốn của khung dưới 1.2D + 1.6W trong khung xem mà Stabileo mở bên trong hội thoại",
      },
    },
    {
      k: "ask",
      t: "Giàn cánh song song nhịp 24 m, thanh cánh HEB 100, chịu 4 kN/m ngoài trọng lượng bản thân, mỗi cánh một nửa. So sánh các chiều cao từ 1,2 đến 2,8 m. Chiều cao nhỏ nhất nào giữ độ võng dưới L/500?",
      answer: "Trợ lý tính cả năm phương án, so sánh độ võng và khối lượng thép của từng phương án, rồi trả lời 1,6 m: giới hạn là 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Bản sàn 6 × 5 m dày 16 cm, trên dầm 30 × 40 cm, có lỗ cầu thang 1 × 2 m và tải 5 kN/m² ngoài trọng lượng bản thân. Độ võng là bao nhiêu, và mô men cạnh lỗ mở thay đổi ra sao?",
      answer: "Khi kích thước lưới giảm một nửa, độ võng không đổi còn mô men ở góc lỗ mở vẫn tiếp tục tăng, như trong mọi mô hình phần tử hữu hạn. Stabileo cảnh báo điều này: hãy thiết kế theo giá trị trung bình trên một dải và bỏ qua giá trị đỉnh.",
      figures: [
        ["4,8 mm", "độ võng, với lưới 25 cm cũng như lưới 12,5 cm"],
        ["11,4 kN·m/m", "mô men giữa nhịp, xa lỗ mở"],
        ["16,6 → 20,0 kN·m/m", "mô men ở góc, từ lưới này sang lưới kia"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Bản đồ màu mô men uốn trong bản sàn, giá trị đỉnh nằm ở một góc lỗ mở",
      },
    },
    {
      k: "h",
      t: "Cài đặt",
      id: "install",
    },
    {
      k: "p",
      t: "Miễn phí trong giai đoạn beta, kể cả dùng cho thương mại. Không cần tài khoản Stabileo hay khóa AI. Claude Desktop có sẵn mọi thứ cần thiết; các trợ lý khác cần Node.js 20 trở lên.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Tải tiện ích mở rộng về.",
          "Mở tệp. Nếu không có gì xảy ra, kéo tệp vào Settings › Extensions trong Claude Desktop.",
          "Chọn thư mục chứa mô hình của bạn và chấp nhận.",
        ],
        download: "Tải cho Claude Desktop",
        terminal: "Dán lệnh này vào cửa sổ dòng lệnh:",
        cursor: "Thêm vào Cursor",
        file: "Hoặc thêm đoạn này vào ~/.cursor/mcp.json:",
        copy: "Sao chép",
        copied: "Đã sao chép",
        check: "Để kiểm tra xem đã hoạt động chưa:",
        other: "Trợ lý khác",
        otherText: "Mọi chương trình chạy được máy chủ MCP cục bộ đều khởi động được bằng lệnh này:",
      },
    },
    {
      k: "h",
      t: "Mỗi con số đi kèm thông tin gì",
    },
    {
      k: "ul",
      items: [
        "Thuộc trường hợp tải hay tổ hợp nào, và đã gồm trọng lượng bản thân hay chưa.",
        "Bộ giải có chứng minh được giới hạn sai số của con số đó không, hoặc vì sao không thể.",
        "Phép lặp có hội tụ không. Kết quả không cân bằng sẽ được đánh dấu rõ.",
        "Giá trị lớn nhất nằm ở đâu: thanh nào và vị trí trên thanh, hoặc điểm nào của bản sàn.",
      ],
    },
    {
      k: "h",
      t: "Còn làm được gì nữa",
    },
    {
      k: "ul",
      items: [
        "Dạng dao động, mất ổn định, P-Delta và phổ phản ứng, cho trường hợp tải hoặc tổ hợp bạn nêu.",
        "Mô hình SAP2000, ETABS, STAAD.Pro, SAF và IFC, cả nhập lẫn xuất. Cũng có thể so sánh một mô hình SAP2000 hoặc ETABS với kết quả của chính phần mềm đó.",
        "Thuyết minh tính toán dạng PDF, và một tệp lặp lại phép tính chính xác đến từng bit trên máy tính khác có cùng phiên bản.",
        "Một tập lệnh OpenSees, để kiểm tra kết quả bằng bộ giải khác.",
      ],
    },
    {
      k: "h",
      t: "Mô hình của bạn đi đâu",
    },
    {
      k: "p",
      t: "Phép tính chạy trên máy tính của bạn. Máy chủ không mở kết nối nào ra internet, không gửi dữ liệu sử dụng và chỉ ghi vào thư mục bạn chọn.",
    },
    {
      k: "note",
      t: "Trợ lý thì có gửi cuộc trò chuyện đến nhà cung cấp của nó: những gì bạn viết, cùng mô hình và kết quả nhận từ Stabileo. Nếu dự án cần bảo mật, hãy đọc điều khoản của nhà cung cấp đó trước.",
    },
    {
      k: "h",
      t: "Phần việc vẫn thuộc về bạn",
    },
    {
      k: "p",
      t: "Không kiểm tra thanh, liên kết hay móng theo tiêu chuẩn, và không tạo tải gió hay động đất. Phần kiểm tra theo tiêu chuẩn có trong Stabileo PRO, trên cùng mô hình. Phán đoán kỹ thuật và trách nhiệm về thiết kế vẫn là của bạn.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Tài liệu và mã nguồn",
      t: "Từng công cụ, giới hạn của nó và những gì đã được thử nghiệm:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Để trao đổi mô hình với phần mềm khác ngay từ ứng dụng:",
    },
  ],
  faqTitle: "Câu hỏi thường gặp",
  faq: [
    {
      q: "Dùng được với trợ lý nào?",
      a: "Với các trợ lý chạy được máy chủ MCP cục bộ, như Claude Desktop, Claude Code, Codex, Cursor, VS Code và Gemini CLI. ChatGPT, Claude và Gemini trên trình duyệt không thể khởi động chương trình trên máy tính của bạn nên không dùng được.",
    },
    {
      q: "Có mất phí không?",
      a: "Không. Miễn phí trong giai đoạn beta, kể cả dùng cho thương mại, và mã nguồn mở theo giấy phép AGPL-3.0. Trợ lý của bạn có gói dịch vụ và giới hạn riêng.",
    },
    {
      q: "Tôi có cần biết lập trình không?",
      a: "Không. Với Claude Desktop, bạn chỉ mở một tệp. Các trợ lý khác cần một lệnh, bạn sao chép ngay từ trang này.",
    },
    {
      q: "Tôi có thể dùng kết quả trong dự án không?",
      a: "Như với mọi phần mềm tính toán: sau khi bạn đã rà soát mô hình. Mở mô hình trong Stabileo, xem lại gối tựa, tiết diện, tải trọng và tổ hợp, rồi so sánh các kết quả quyết định với tính tay.",
    },
  ],
};

export default body;
