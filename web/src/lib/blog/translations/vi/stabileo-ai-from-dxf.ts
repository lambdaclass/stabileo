import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: từ bản vẽ kiến trúc đến mô hình kết cấu",
  "excerpt": "Xem trước trợ lý AI sẽ ra mắt đầu năm 2027: đưa cho nó bản vẽ kiến trúc dạng DXF, nó đề xuất kết cấu bê tông, rồi bạn xem lại, chỉnh sửa và phân tích ngay trong cùng chương trình.",
  "blocks": [
    {
      "k": "p",
      "t": "Việc mô hình hóa một tòa nhà bê tông gần như luôn bắt đầu theo cùng một cách: nạp bản vẽ kiến trúc, quyết định vị trí cột, nối chúng bằng dầm, khép kín các sàn, đặt cầu thang và thang máy, rồi mới phân tích. Đây là bước tốn thời gian nhất và ít quyết định kỹ thuật nhất, và đó chính là bước chúng tôi giao cho Stabileo AI."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Bản ghi màn hình Stabileo PRO: bật Stabileo AI, nạp bản vẽ DXF của một khối nhà ở, AI đề xuất kết cấu bê tông trên bản vẽ, đề xuất được áp dụng, kiểm tra trong mặt cắt theo từng cao độ và phân tích, với mômen sàn hiển thị bằng màu.",
      "caption": "Toàn bộ quy trình trên một khối nhà ở có tầng trệt và ba tầng trên. Câu trả lời của AI được chuẩn bị trước; mọi thứ còn lại là chính ứng dụng."
    },
    {
      "k": "h",
      "t": "Cách hoạt động"
    },
    {
      "k": "ol",
      "items": [
        "Mở Stabileo PRO và bật Stabileo AI.",
        "Nạp bản vẽ kiến trúc dạng DXF. Bản vẽ trở thành mẫu nằm dưới mô hình, được đọc theo mét.",
        "AI đọc bản vẽ và đề xuất kết cấu: lưới cột, dầm từ cột đến cột, mỗi ô một sàn, cầu thang và thang máy.",
        "Xem lại đề xuất trên bản vẽ. Dùng nguyên như vậy, hoặc chỉnh sửa bằng các công cụ thông thường.",
        "Phân tích. Kết quả đến từ cùng bộ giải mà phần còn lại của Stabileo sử dụng."
      ]
    },
    {
      "k": "p",
      "t": "Cùng với mô hình, AI giải thích những gì nó hiểu. Ví dụ, trong video bản vẽ không có thang máy: AI đặt một thang máy cạnh hành lang chung, nói rõ điều đó trong câu trả lời và đề nghị di chuyển nếu kiến trúc sư muốn đặt ở chỗ khác."
    },
    {
      "k": "table",
      "caption": "Những gì AI đề xuất cho khối nhà ở trong video.",
      "head": [
        "Cấu kiện",
        "Số lượng"
      ],
      "rows": [
        [
          "Cột",
          "40"
        ],
        [
          "Dầm",
          "96"
        ],
        [
          "Sàn",
          "142"
        ],
        [
          "Tường xây",
          "16"
        ],
        [
          "Cầu thang",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "AI đề xuất; bộ giải quyết định"
    },
    {
      "k": "p",
      "t": "AI chỉ dựng mô hình: nó không tính nội lực và không kiểm tra tiết diện. Những gì nó đề xuất ở lại trong mô hình dưới dạng cột, dầm và sàn thông thường, có thể xem lại từng cái một, và việc phân tích do cùng bộ giải như mọi khi thực hiện, bộ giải mà chúng tôi so sánh với các lời giải đã công bố và hàng nghìn bài kiểm thử tự động. Kỹ sư vẫn là người quyết định và ký."
    },
    {
      "k": "h",
      "t": "Hiện ở đâu"
    },
    {
      "k": "p",
      "t": "Stabileo AI đang được phát triển và ra mắt đầu năm 2027 như một dịch vụ trả phí; việc phân tích vẫn miễn phí. Chúng tôi đang thử nghiệm trên bản vẽ thật của nhiều tòa nhà khác nhau: nhà ở, văn phòng, nhà riêng và một nhà thờ."
    },
    {
      "k": "p",
      "t": "Trong video, câu trả lời của AI được chuẩn bị trước cho chính bản vẽ đó, vì tính năng chưa được phát hành. Mọi thứ còn lại là chính ứng dụng: nạp DXF, mẫu, bản nháp trên bản vẽ, chia lưới sàn và phân tích."
    },
    {
      "k": "p",
      "t": "Ngoài DXF, chúng tôi đang thử dựng kết cấu từ ảnh mặt bằng và từ một cuộc trò chuyện. Nếu bạn muốn dùng thử trước khi ra mắt, hãy viết cho chúng tôi."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Ý tưởng phía sau, được trình bày tại Hội nghị Kỹ thuật Kết cấu Argentina:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Vì sao một tác tử AI không nên tính toán, kèm một ví dụ cụ thể:"
    }
  ]
};

export default body;
