import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Mô hình thế giới JEPA không cho thấy lợi thế nhất quán so với vật lý khi việc kiểm tra rẻ và chính xác",
  "excerpt": "Chúng tôi huấn luyện một mô hình thế giới JEPA để hỗ trợ thiết kế giàn mái thép. Một ước lượng vật lý đơn giản và một bộ giải nhanh cho kết quả gần như tương đương. Chúng tôi đã thử gì, điều gì hiệu quả và học máy còn có thể giúp ở đâu.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) huấn luyện một mạng dự đoán biểu diễn bên trong của điều sẽ xảy ra, thay vì mọi chi tiết. Chúng tôi muốn biết một mô hình được huấn luyện như vậy có giúp chương trình thiết kế mái thép nhẹ hơn không. Trong các thử nghiệm của chúng tôi, nó cải thiện nhẹ một số dự đoán, nhưng chúng tôi không thấy lợi thế nhất quán so với vật lý đơn giản hay cách học trực tiếp. Chúng tôi đã lưu trữ nghiên cứu này, và Stabileo không chứa mã nào của nó."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Biểu đồ đường khối lượng thép lắp đặt, tính bằng kilôgam, sau mỗi thay đổi trong 16 thay đổi trên một cặp giàn mái. Bắt đầu ở 9.031 kg, đạt đỉnh 9.417 kg ở thay đổi thứ 6 và kết thúc ở 8.847 kg.",
      "caption": "Một lộ trình thiết kế đã ghi lại: thép lắp đặt (kg) sau mỗi thay đổi. Kết cấu phải nặng hơn trước khi nhẹ đi. Tải trọng tổng hợp."
    },
    {
      "k": "h",
      "t": "Câu hỏi"
    },
    {
      "k": "p",
      "t": "Một quá trình tìm kiếm thiết kế thử nhiều thay đổi nhỏ trên kết cấu: ống dày hơn, bớt một thanh giằng. Mỗi thay đổi đều phải được kiểm tra. Nếu mô hình đã học dự đoán được kết quả, quá trình tìm kiếm có thể dành các lần kiểm tra cho những phương án tốt nhất. Điều đó chỉ đáng làm nếu dự đoán tốt hơn những gì vật lý đơn giản đã cho, hoặc nếu việc kiểm tra tốn kém."
    },
    {
      "k": "h",
      "t": "Cách chúng tôi thử nghiệm"
    },
    {
      "k": "ul",
      "items": [
        "Kết cấu là các mái thép tổng hợp gồm từng cặp giàn, với tải trọng được sinh ra.",
        "Mô hình JEPA học cách hiệu chỉnh một ước lượng vật lý. Chúng tôi so sánh nó với riêng ước lượng đó, và với cùng phép hiệu chỉnh được huấn luyện trực tiếp trên sai số, không dùng JEPA.",
        "Các mái thử nghiệm không được dùng khi huấn luyện.",
        "Trong phần so sánh JEPA, bộ giải Rust của Stabileo đã tính lại độc lập các lựa chọn cuối cùng. Các nghiên cứu khác dùng những phép kiểm tra khác, được mô tả trong báo cáo của chúng."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Nghiên cứu đã lưu trữ",
      "t": "Mã, dữ liệu và kết quả được lưu trữ ở một thẻ và không được bảo trì:"
    },
    {
      "k": "h",
      "t": "Dự đoán hầu như không tốt hơn"
    },
    {
      "k": "p",
      "t": "Đạt sai là lỗi nguy hiểm: dự đoán nói thiết kế đạt, còn bộ giải nói không đạt. Trên 653.280 tổ hợp thay đổi, JEPA giảm số lần đạt sai từ 7.101 xuống 6.924. Cùng phép hiệu chỉnh đó, huấn luyện trực tiếp, giảm xuống 6.907. Cả hai cũng loại nhầm thêm một ít thiết kế đạt."
    },
    {
      "k": "table",
      "caption": "Dự đoán sai trên 653.280 tổ hợp",
      "head": [
        "Dự đoán",
        "Đạt sai",
        "Loại sai"
      ],
      "rows": [
        [
          "Chỉ vật lý",
          "7.101",
          "1.743"
        ],
        [
          "Vật lý + hiệu chỉnh trực tiếp",
          "6.907",
          "1.779"
        ],
        [
          "Vật lý + hiệu chỉnh JEPA",
          "6.924",
          "1.831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Nghiên cứu lai",
      "t": "So sánh đầy đủ cùng các đối chứng:"
    },
    {
      "k": "h",
      "t": "Tìm kiếm tinh vi hơn cũng không giúp"
    },
    {
      "k": "p",
      "t": "Trên 96 mái mới, sau một giai đoạn chuẩn bị chung, mỗi cách tìm kiếm được kiểm tra thêm 32 phương án cho mỗi mái. Hai cách tìm kiếm dùng cùng các dự đoán JEPA: tìm kiếm theo cây (PUCT, loại mà AlphaZero dùng) và tìm kiếm tốt-nhất-trước, luôn chọn phương án hứa hẹn nhất. Cây thắng 1 lần, hòa 75 lần và thua 20 lần. Tìm kiếm tốt-nhất-trước tiết kiệm trung bình 789,02 kg thép mua với dự đoán JEPA, và 789,44 kg chỉ với vật lý. Trong một thử nghiệm trước đó với 16 lần kiểm tra, JEPA tiết kiệm nhiều hơn vật lý một chút, 561,08 kg so với 559,27 kg, nhưng một mô hình đối chứng được huấn luyện với mục tiêu bị xáo trộn cũng tiết kiệm bằng như vậy."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "Kết quả của cây và tốt-nhất-trước",
      "t": "96 mái, theo từng phương pháp:"
    },
    {
      "k": "p",
      "t": "Trong một nghiên cứu khác, trên 96 cặp giàn mới, quá trình tìm kiếm thêm hoặc bớt mỗi lần một thanh giằng, với tối đa ba thanh giằng bổ sung. Bộ lập kế hoạch đó học một chiến lược và không dùng JEPA. Sau khi thử 48 cách bố trí, một quy tắc đơn giản tiết kiệm trung bình nhiều thép hơn một chút: bắt đầu từ đầu có ống chéo lớn hơn. Sau 24 và 32 cách bố trí, bộ lập kế hoạch đã học dẫn trước. Chúng tôi tìm ra quy tắc này khi quan sát chiến lược đã học."
    },
    {
      "k": "table",
      "caption": "Thép lắp đặt tiết kiệm trung bình mỗi cặp, sau khi thử 48 cách bố trí",
      "head": [
        "Phương pháp",
        "Tiết kiệm (kg)"
      ],
      "rows": [
        [
          "Quy tắc đơn giản",
          "57,95"
        ],
        [
          "Bộ lập kế hoạch đã học",
          "56,66"
        ],
        [
          "Tìm kiếm theo cây đã học",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Nghiên cứu thanh giằng",
      "t": "Các thanh giằng dời chỗ ra sao và mỗi cách tìm tốn bao nhiêu:"
    },
    {
      "k": "h",
      "t": "Điều gì hiệu quả"
    },
    {
      "k": "p",
      "t": "Cho phép thiết kế nặng hơn trước đã. Trong một thử nghiệm trước đó trên 160 cặp giàn, với tối đa hai thanh giằng bổ sung, có 43 cặp cải thiện được. Ở 42 cặp trong số đó, mọi lộ trình đạt yêu cầu dẫn tới thiết kế nhẹ hơn đều phải thêm thép trước. Điều này đúng với các bước đổi một thanh và quy trình chọn tiết diện của chúng tôi."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Nặng hơn trước, nhẹ hơn sau",
      "t": "Các lộ trình và đỉnh của chúng:"
    },
    {
      "k": "p",
      "t": "Tìm kiếm chính xác theo thứ tự hợp lý. Với một nhà xưởng 30 m, chúng tôi xếp 33 cách bố trí giằng theo khối lượng và kiểm tra trường hợp tải trọng gió hút mái trước. Quá trình này tìm được đúng cách bố trí nhẹ nhất đạt phép kiểm tra ổn định tổng thể của chúng tôi như khi thử tất cả, với 6 lần giải thay vì 66. Thời gian trung vị giảm từ 1.356 ms xuống 97 ms. Nó không dùng mạng nơ-ron. Một phép kiểm tra độ bền thanh riêng biệt sau đó đã loại cách bố trí này, nên một quá trình tìm kiếm thực sự cũng phải có phép kiểm tra đó."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "Tìm kiếm giằng cho nhà xưởng",
      "t": "Các cách bố trí và thời gian:"
    },
    {
      "k": "p",
      "t": "Mua thép cho nhiều mái cùng lúc. Dùng chung các ống 12 m cho 1.000 mái giảm đơn hàng 239,9 t so với đặt riêng, và các nhóm 16 mái giữ được 74% khoản tiết kiệm đó. Phần dự trữ rất quan trọng. Trong lần chạy này, chọn lại tiết diện cho tải lớn hơn 5% nâng đơn hàng chung lên 10.088,9 t, so với 10.089,6 t của các đơn riêng ban đầu. Gần như toàn bộ khoản tiết kiệm đã mất."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Nghiên cứu đơn hàng chung",
      "t": "Đơn hàng theo cỡ nhóm và phép thử 5%:"
    },
    {
      "k": "p",
      "t": "Học ở gần ngưỡng mất ổn định. Trong một nghiên cứu sau đó, một mạng khác hiệu chỉnh một mô hình vật lý mạnh hơn. Nó không phải JEPA. Với các mái gần mất ổn định, nó giảm tỷ lệ dự đoán sai đạt hay không đạt từ 1,388% xuống 0,427%. Với 12 lần kiểm tra đầy đủ mỗi mái, điều đó không làm thiết kế nhẹ hơn một cách đo được. Phân tích sau đó của chúng tôi gợi ý rằng chính các lần kiểm tra đã sửa dự đoán."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Chuỗi thay đổi và mất ổn định",
      "t": "Cả hai kết quả cùng khoảng tin cậy:"
    },
    {
      "k": "h",
      "t": "Giới hạn"
    },
    {
      "k": "ul",
      "items": [
        "Phần lớn các thanh được mô hình hóa là thanh hai đầu khớp, chỉ chịu lực dọc. Một mô hình nhà xưởng dùng thanh cánh liên tục, và một nghiên cứu xét gần đúng độ mềm của liên kết.",
        "Phân tích là tuyến tính. Có hệ số ổn định tuyến tính, nhưng không có ứng xử phi tuyến.",
        "Không thiết kế nào được kiểm tra đầy đủ theo tiêu chuẩn, được thiết kế liên kết hay được phân tích các giai đoạn thi công.",
        "Mái và tải trọng đều là tổng hợp. Kết quả chỉ đúng với các bộ sinh này và số lần kiểm tra này."
      ]
    },
    {
      "k": "note",
      "t": "Các thiết kế này là ví dụ nghiên cứu. Đừng dùng chúng để chế tạo hay thi công."
    },
    {
      "k": "h",
      "t": "Mô hình như vậy có thể giúp ở đâu"
    },
    {
      "k": "p",
      "t": "Kiểm tra tĩnh các mái này chỉ mất vài mili giây và chính xác đối với mô hình, nên dự đoán chẳng tiết kiệm được bao nhiêu. Chúng tôi nghĩ học máy có cơ hội hơn ở nơi việc kiểm tra chậm hoặc kết cấu thật còn bất định. Chúng tôi chưa thử các trường hợp này:"
    },
    {
      "k": "ul",
      "items": [
        "Phân tích phi tuyến và động đất theo thời gian, khi mỗi lần chạy đều chậm.",
        "Theo dõi sức khỏe kết cấu, khi cảm biến cho nhiều dữ liệu nhưng ít ví dụ về hư hỏng."
      ]
    },
    {
      "k": "p",
      "t": "Tìm kiếm giằng và cắt chung có thể trở lại thành tính năng của Stabileo, được xây lại trên bộ máy Rust kèm kiểm tra theo tiêu chuẩn. Cho đến lúc đó, chúng ở lại trong kho lưu trữ."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cách chúng tôi kiểm tra kết quả của bộ giải:"
    }
  ]
};

export default body;
