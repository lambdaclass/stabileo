import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Tiêu chuẩn xây dựng từ khắp thế giới, được kiểm chứng cùng những người sử dụng chúng",
  "excerpt": "Để Stabileo hoạt động ở các nước khác, nó cần tiêu chuẩn xây dựng của từng nước. Đây là cách chúng tôi bổ sung chúng, cách kiểm tra từng giá trị, và lý do chúng tôi muốn việc kiểm chứng cuối cùng do các bộ môn đại học và kỹ sư ở từng nước thực hiện.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo tạo tải và kiểm tra thiết kế theo tiêu chuẩn của dự án. Hiện nay đó là CIRSOC: tải thường xuyên và tải tạm thời, gió, tuyết, tác động động đất và nhiệt, cùng thiết kế cấu kiện theo CIRSOC 201 và 301. Để một kỹ sư ở Mexico, Thổ Nhĩ Kỳ hay Indonesia dùng nó theo cùng cách, Stabileo cần tiêu chuẩn của họ, và đó là điều chúng tôi đang làm."
    },
    {
      "k": "h",
      "t": "Hầu hết các tiêu chuẩn đều có một tiêu chuẩn gốc"
    },
    {
      "k": "p",
      "t": "Trước khi viết mã, chúng tôi khảo sát tiêu chuẩn xây dựng đang có hiệu lực ở từng nước và nguồn gốc của nó. Hầu hết bắt nguồn từ vài tiêu chuẩn gốc: ASCE 7 cho tải, ACI 318 cho bê tông, AISC 360 cho thép, và Eurocode. CIRSOC 201-2025 theo ACI 318-19, CIRSOC 101 và 102 theo ASCE 7-22, và CIRSOC 301 theo AISC 360."
    },
    {
      "k": "p",
      "t": "Điều đó quyết định thứ tự công việc. Khi bộ giải đã chạy được tiêu chuẩn gốc, mỗi tiêu chuẩn dẫn xuất chủ yếu là một bộ dữ liệu: các hệ số, bảng và quy trình khác biệt. Ở chỗ một tiêu chuẩn không quy định, chương trình lấp khoảng trống từ tiêu chuẩn gốc và cho biết mỗi giá trị đến từ đâu."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Sơ đồ với năm tiêu chuẩn gốc ở bên trái (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 đến 1998 và EN 1992-1-1) và, bên phải mỗi tiêu chuẩn, các tiêu chuẩn quốc gia dẫn xuất từ nó cùng mã quốc gia, trong đó có các tiêu chuẩn CIRSOC của Argentina.",
      "caption": "Một số tiêu chuẩn quốc gia và tiêu chuẩn gốc mà chúng dẫn xuất toàn bộ hoặc một phần. Các tiêu chuẩn của Argentina có màu xanh."
    },
    {
      "k": "h",
      "t": "Mỗi giá trị kèm điều khoản và ba nguồn"
    },
    {
      "k": "p",
      "t": "Mỗi hệ số Stabileo dùng đều kèm điều khoản mà nó lấy từ đó và được xác nhận trong ba nguồn, một trong số đó là văn bản chính thức hoặc văn bản pháp lý đưa nó vào hiệu lực. Mỗi công thức có một bài kiểm thử viết từ văn bản, với số điều khoản trong tên. Khi hai nguồn không thống nhất, giá trị được đánh dấu là tạm thời cho đến khi chênh lệch được giải quyết."
    },
    {
      "k": "p",
      "t": "Việc rà soát đó phát hiện những điều chúng tôi không ngờ. Các bản năm 2005 của CIRSOC 101, 102, 201 và 301 có thể tải miễn phí từ trang web của INTI. Và một số tiêu chuẩn ở các nước khác đã đổi phiên bản trong hai năm qua, như tiêu chuẩn gió của Chile (NCh 432:2025) hay tiêu chuẩn của Cộng hòa Dominica, vốn chuyển sang ASCE 7-22 vào năm 2026."
    },
    {
      "k": "h",
      "t": "Chúng tôi đang ở đâu"
    },
    {
      "k": "table",
      "caption": "Các tiêu chuẩn trong mỗi họ và tình trạng của chúng.",
      "head": [
        "Họ",
        "Tiêu chuẩn",
        "Tình trạng"
      ],
      "rows": [
        [
          "Argentina",
          "CIRSOC 101, 102, 104, 201 và 301, INPRES-CIRSOC 103",
          "Đã có trong Stabileo"
        ],
        [
          "Hoa Kỳ",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "Đang phát triển"
        ],
        [
          "Châu Âu và Vương quốc Anh",
          "EN 1990, 1991, 1992, 1993 và 1998, kèm các Phụ lục quốc gia của Vương quốc Anh",
          "Đang phát triển"
        ],
        [
          "Thổ Nhĩ Kỳ",
          "TS 500, TS 498, TBDY 2018",
          "Đang phát triển"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Chúng tôi cũng đã ghi lại những gì đang có hiệu lực ở phần còn lại của Mỹ Latinh, châu Á, Trung Đông, châu Phi, Canada và châu Đại Dương: tiêu chuẩn nào được áp dụng, nó đến từ tiêu chuẩn gốc nào và cần gì để triển khai. Các tiêu chuẩn đang phát triển sẽ vào Stabileo khi vượt qua cùng các bài kiểm thử như CIRSOC."
    },
    {
      "k": "h",
      "t": "Việc kiểm chứng phải đến từ người khác"
    },
    {
      "k": "p",
      "t": "Một tiêu chuẩn có được triển khai đúng hay không phải được xác nhận bởi người không viết nó. Vì vậy chúng tôi xây dựng một bộ bài toán tham chiếu cho mỗi tiêu chuẩn: một sàn văn phòng, gió lên một tòa nhà thấp tầng, tuyết trên mái, một khung bê tông ba tầng chịu động đất, một dầm và một cột bê tông, các cấu kiện thép và hai liên kết."
    },
    {
      "k": "p",
      "t": "Một bài toán được coi là đã kiểm chứng khi hai cộng tác viên từ hai tổ chức khác nhau tái tạo được nó. Một hệ số hoặc giá trị trong bảng phải khớp chính xác; với mọi thứ khác, dung sai theo bảng. Khi chênh lệch lớn hơn, chúng tôi tìm nguyên nhân ở dữ liệu đầu vào, công thức, ví dụ tính toán hoặc văn bản tiêu chuẩn, thay vì nới rộng dung sai."
    },
    {
      "k": "table",
      "caption": "Dung sai để một bài toán được coi là đã kiểm chứng.",
      "head": [
        "Đại lượng",
        "Dung sai, %"
      ],
      "rows": [
        [
          "Một tải, một lực hoặc một cường độ",
          "0,5"
        ],
        [
          "Một kết quả của toàn kết cấu",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Trên hết, chúng tôi tìm các bộ môn đại học giảng dạy tiêu chuẩn của nước mình, vì họ có ví dụ tính toán và sinh viên có thể lặp lại các phép tính. Cũng như các công ty kỹ thuật dùng tiêu chuẩn mỗi ngày, và các cơ quan soạn thảo nó. Mỗi sự cộng tác được ghi lại trong bài kiểm thử của bài toán, với tổ chức là nguồn."
    },
    {
      "k": "p",
      "t": "Nếu bạn giảng dạy hoặc thiết kế theo một trong các tiêu chuẩn này và muốn tham gia, hãy viết cho chúng tôi."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cách chúng tôi kiểm tra kết quả của bộ giải:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Một ví dụ kiểm tra theo CIRSOC 201:"
    }
  ]
};

export default body;
