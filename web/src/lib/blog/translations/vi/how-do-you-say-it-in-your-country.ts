import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ở nước bạn gọi là gì? Các biến thể vùng trong Stabileo",
  "excerpt": "Bê tông là hormigón ở Buenos Aires và concreto ở Lima. Giờ đây Stabileo cho phép bạn chọn biến thể của nước mình ngay cạnh ngôn ngữ, và công bố bảng thuật ngữ đứng sau đó, được xây dựng từ tài liệu chính thức của từng nước.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo nói mười sáu ngôn ngữ, nhưng một ngôn ngữ không được nói giống nhau ở mọi nơi. Một bản vẽ từ Buenos Aires ghi hormigón, platea và columna; một bản từ Lima ghi concreto, losa de cimentación và columna; một bản từ Madrid ghi hormigón, losa de cimentación và pilar. Một kỹ sư ở London viết storey và centre, một kỹ sư ở Chicago viết story và center. Từ phiên bản này, bạn có thể chọn biến thể của nước mình, và chương trình gọi tên mọi thứ theo cách chúng được gọi ở đó."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Bảng cài đặt của Stabileo: trong mục Chung, bộ chọn ngôn ngữ hiển thị Español và, ở bên phải, bộ chọn biến thể đang mở với bảy nước, mỗi nước có lá cờ riêng: Argentina (mặc định), Uruguay, Chile, Peru, Colombia, Mexico và Tây Ban Nha.",
      "caption": "Bộ chọn biến thể nằm bên phải ngôn ngữ, trong Cài đặt và trên thanh trên cùng. Nó chỉ xuất hiện với các ngôn ngữ có biến thể.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Cách chọn"
    },
    {
      "k": "ul",
      "items": [
        "Mở Cài đặt, mục Chung. Bên phải ngôn ngữ có một bộ chọn thứ hai với các nước của ngôn ngữ đó, mỗi nước có lá cờ riêng. Bộ chọn tương tự nằm cạnh ngôn ngữ trên thanh trên cùng.",
        "Tiếng Tây Ban Nha có bảy biến thể: Argentina, là mặc định, Uruguay, Chile, Peru, Colombia, Mexico và Tây Ban Nha. Tiếng Anh có năm: Hoa Kỳ, là mặc định, Vương quốc Anh, Canada, Ấn Độ và Úc. Tiếng Bồ Đào Nha có hai: Brazil, là mặc định, và Bồ Đào Nha.",
        "Điều thay đổi là tên gọi của sự vật: hormigón hay concreto, platea hay losa de cimentación, chính tả kiểu Anh hay kiểu Mỹ, ficheiro hay arquivo. Con số, đơn vị, tiêu chuẩn thiết kế và kết quả giữ nguyên.",
        "Lựa chọn được ghi nhớ cho từng ngôn ngữ. Nếu bạn chưa từng chọn, Stabileo bắt đầu với nước mà trình duyệt của bạn yêu cầu và, nếu nước đó không có trong danh sách, với biến thể mặc định."
      ]
    },
    {
      "k": "h",
      "t": "Bảng thuật ngữ giữa các nước"
    },
    {
      "k": "glossary",
      "t": "Chọn một ngôn ngữ để xem, theo từng khái niệm, thuật ngữ mà mỗi nước dùng. Thuật ngữ được tô sáng là thuật ngữ khác với cách nói của đa số các nước; bên dưới là các thuật ngữ khác cũng được dùng.",
      "main": "Khác biệt chính",
      "secondary": "Khác biệt thứ yếu",
      "concept": "Khái niệm",
      "sources": "Nguồn theo nước",
      "words": "từ đã đếm",
      "suggest": "Đề xuất một thuật ngữ của nước bạn",
      "codes": "tiêu chuẩn",
      "site": "tài liệu công trình"
    },
    {
      "k": "note",
      "t": "Dấu gạch ngang nghĩa là các tài liệu thu thập đến nay không dùng ứng viên nào. Điều đó không có nghĩa khái niệm ấy không có tên ở đó: đó chính là những chỗ chúng tôi cần giúp đỡ."
    },
    {
      "k": "h",
      "t": "Chúng tôi xây dựng nó thế nào"
    },
    {
      "k": "p",
      "t": "Với mỗi nước, chúng tôi thu thập tài liệu chính thức theo hai lớp: trước hết là tiêu chuẩn thiết kế, mà thuật ngữ là bắt buộc trên bản vẽ và thuyết minh tính toán; sau đó là chỉ dẫn kỹ thuật công khai, hồ sơ mời thầu và bảng giá, nơi xuất hiện từ vựng công trường hằng ngày mà tiêu chuẩn không dùng. Chúng tôi trích xuất văn bản và đếm mọi thuật ngữ ứng viên theo từng nước, tính bằng số lần xuất hiện trên 100.000 từ. Một thuật ngữ thắng ở một nước khi nó chiếm ưu thế trong các nguồn chính thức của nước đó và không nguồn thứ cấp nào phản bác."
    },
    {
      "k": "table",
      "caption": "Tài liệu đã đếm đến nay",
      "head": [
        "Ngôn ngữ",
        "Số nước",
        "Tài liệu",
        "Số từ"
      ],
      "rows": [
        [
          "Tiếng Tây Ban Nha",
          "7",
          "31",
          "1.869.528"
        ],
        [
          "Tiếng Anh",
          "5",
          "8",
          "388.018"
        ],
        [
          "Tiếng Bồ Đào Nha",
          "2",
          "8",
          "155.474"
        ],
        [
          "Tiếng Pháp",
          "3",
          "4",
          "123.225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Những từ đổi nghĩa"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho là cốt thép xoắn trong CIRSOC của Argentina và là giằng tường xây ở Tây Ban Nha.",
        "Solera là bó vỉa ở Chile, giằng tường ở Peru và sàn trên nền đất ở Tây Ban Nha.",
        "First floor là tầng ngang mặt đường ở Hoa Kỳ và Canada, và là tầng phía trên nó ở Vương quốc Anh.",
        "Trong tiếng Pháp, tài liệu từ Pháp, Senegal và Burkina Faso dùng chung gần như toàn bộ từ vựng kỹ thuật, nên hiện tại ứng dụng giữ một tiếng Pháp duy nhất. Khác biệt nằm ở vài từ công trường, như khối bê tông hay máng xối."
      ]
    },
    {
      "k": "h",
      "t": "Những gì còn thiếu, và cách giúp đỡ"
    },
    {
      "k": "p",
      "t": "Một số nước vẫn còn ít tài liệu. Uruguay không có tiêu chuẩn thiết kế được cung cấp tự do, nên thuật ngữ đến từ tài liệu công trình; Peru dựa vào các bản dự thảo tiêu chuẩn năm 2019; Mexico vẫn thiếu tiêu chuẩn bê tông; và chưa có tài liệu nào từ Quebec hay từ châu Phi nói tiếng Bồ Đào Nha. Nghề và dụng cụ, như thợ nề, đốc công hay thợ cốt thép, hầu như không xuất hiện trong tài liệu chính thức."
    },
    {
      "k": "p",
      "t": "Nếu nước bạn gọi khác, hãy dùng nút bên dưới bảng thuật ngữ. Mỗi đề xuất được đối chiếu với ít nhất hai nguồn độc lập trước khi vào ứng dụng, và bảng thuật ngữ được cập nhật với mỗi phiên bản."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Stabileo xử lý tiêu chuẩn thiết kế của từng nước như thế nào:"
    }
  ]
};

export default body;
