import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Phần mềm miễn phí, mã nguồn mở thay thế CYPECAD, từ mặt bằng đến bản vẽ cốt thép",
  "description": "Trọn một tòa nhà bê tông trong Stabileo: mặt bằng kiến trúc, tải trọng theo tiêu chuẩn, kết quả, cốt thép tự động và bản vẽ DXF, PDF.",
  "eyebrow": "Phần mềm thay thế CYPECAD",
  "lead": "Stabileo là phần mềm phân tích kết cấu miễn phí, mã nguồn mở (AGPL-3.0), chạy ngay trong trình duyệt. Để cho thấy cách làm việc, chúng tôi thực hiện một tòa nhà bê tông cốt thép từ đầu đến cuối: từ mặt bằng kiến trúc DXF đến 27 tờ bản vẽ kết cấu và cốt thép, với tải trọng theo tiêu chuẩn, kết quả được kiểm tra bằng tay và cốt thép bố trí tự động. Ảnh chụp màn hình và số liệu đều lấy từ tòa nhà đó, kể cả phần không đạt. Thiết kế bê tông vẫn đang trong giai đoạn thử nghiệm, và ở cuối bài chúng tôi nêu những trường hợp CYPECAD vẫn là lựa chọn tốt hơn.",
  "blocks": [
    {
      "k": "h",
      "t": "Tòa nhà"
    },
    {
      "k": "p",
      "t": "Bốn tầng, mỗi tầng 15 × 9 m ở Buenos Aires, tầng trệt là cửa hàng và ba tầng trên là căn hộ: tổng cộng 540 m². Chúng tôi tự vẽ mặt bằng kiến trúc, có tường, cửa đi, cửa sổ và cầu thang. Chúng tôi dùng tiêu chuẩn CIRSOC của Argentina, bê tông H-30 và thép ADN 420, không xét động đất."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Hình 3D cốt thép của tòa nhà bốn tầng: lưới thép sàn, dầm và cột cùng cốt đai, mười hai móng đơn, và cầu thang màu hồng cánh sen",
      "caption": "9.522 thanh thép của tòa nhà trong hình 3D. Màu hồng cánh sen là thép cầu thang: phần này chưa đạt và ứng dụng tách riêng khỏi phần còn lại."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Kết cấu của ví dụ.",
      "head": [
        "Cấu kiện",
        "Số lượng và kích thước"
      ],
      "rows": [
        [
          "Lưới trục",
          "6 + 3 + 6 m nhân 5 + 4 m, chiều cao tầng 3,00 m"
        ],
        [
          "Cột",
          "12 cột 30 × 30 cm, từ móng đến mái"
        ],
        [
          "Dầm",
          "28 dầm 20 × 50 cm, bảy dầm mỗi tầng"
        ],
        [
          "Sàn",
          "21 ô sàn đặc, dày 15 cm"
        ],
        [
          "Cầu thang",
          "Ba cầu thang chữ U, mỗi tầng một cái, bậc 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Từ mặt bằng kiến trúc đến kết cấu"
    },
    {
      "k": "p",
      "t": "Trong Bộ dựng mô hình › Tòa nhà, bạn làm theo từng bước: tầng, cột và vách, dầm, sàn, cầu thang và tải trọng. Bước đầu tiên yêu cầu cao độ và mặt bằng, dạng DXF hoặc DWG. Tệp của chúng tôi có hai mặt bằng đặt cạnh nhau. Ứng dụng tách chúng ra, còn chúng tôi gán một mặt bằng cho tầng trệt và mặt bằng kia cho ba tầng trên, cùng một gốc tọa độ. Chúng nằm ở nền theo đúng tỷ lệ, và bạn vẽ đè lên trên."
    },
    {
      "k": "p",
      "t": "Khi đã thấy tường, chúng tôi đặt cột tại các giao điểm tường và dầm theo các trục. Cột chỉ vẽ một lần và kéo lên đến cao độ đã chọn, còn những gì vẽ ở Floor 1 được lặp lại ở các tầng đánh dấu là giống nhau. Cầu thang được tính riêng: mặt cắt hiện ra ngay khi bạn khai báo, tỷ lệ bậc được kiểm tra và phản lực được truyền sang dầm."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO với mặt bằng kiến trúc ở nền và mười hai cột 30 nhân 30 vẽ tại giao điểm các tường, bên cạnh bảng Tòa nhà",
      "caption": "Mười hai cột trên mặt bằng tầng trệt. Bên phải là các bước và danh sách những gì đã vẽ."
    },
    {
      "k": "p",
      "t": "Cùng quy trình đó dùng được cho sàn sườn, sàn ô cờ, sàn rỗng, sàn liên hợp và sàn căng sau, cho vách, và cho cột thép hoặc cột gỗ. Mọi thứ vẽ trên mặt bằng đều xuất hiện cùng lúc trong mô hình 3D."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Mô hình 3D của tòa nhà với cột, dầm, sàn và cầu thang, các trục được đánh số và các cao độ từ tầng trệt đến mái",
      "caption": "Mô hình hoàn chỉnh, với các trục và cao độ của tòa nhà."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI cũng có thể đề xuất kết cấu từ bản vẽ:"
    },
    {
      "k": "h",
      "t": "2. Tải trọng theo tiêu chuẩn"
    },
    {
      "k": "p",
      "t": "Trong Tải trọng, bạn chọn tiêu chuẩn và bổ sung những gì riêng của công trình. Chúng tôi nhập lớp láng 8 cm, gạch lát và trần (1,77 kN/m²), hoạt tải nhà ở 2,00 kN/m² cộng 0,75 cho vách ngăn nhẹ, và gió với V = 45 m/s, dạng địa hình B. Tường được đưa vào dưới dạng tải phân bố trên dầm: 6,5 kN/m ở các tầng và 1,5 kN/m cho tường chắn mái."
    },
    {
      "k": "p",
      "t": "Trước khi thay đổi mô hình, ứng dụng cho xem trạng thái trước và sau. Ở đây ứng dụng tạo 164 tổ hợp, 98 cho độ bền và 66 cho trạng thái sử dụng, với 32 trường hợp gió bao gồm các hướng, áp lực trong và xoắn. Ứng dụng cũng liệt kê các giả thiết, những gì không được xét đến và cách tính từng giá trị kèm điều khoản. Tải trọng nhập bằng tay được giữ nguyên."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Hộp thoại tạo tải trọng tự động theo tiêu chuẩn với bảng trước và sau, các trường hợp cần xem lại, các giả thiết và những gì không được xét đến",
      "caption": "Kế hoạch tải trọng trước khi áp dụng. Ứng dụng cảnh báo rằng tải sẽ cộng vào các trường hợp đã có tải. Ở mô hình này đó là điều chúng tôi muốn, vì tường và cầu thang đã có sẵn."
    },
    {
      "k": "p",
      "t": "Bộ tạo tải làm việc với tiêu chuẩn CIRSOC, Eurocode có và không có phụ lục của Anh, ASCE 7 và tiêu chuẩn của Brazil, Mexico, Colombia, Peru, Chile, Ecuador, Bolivia, Ấn Độ, Thổ Nhĩ Kỳ, Pakistan, Bangladesh, Việt Nam và Indonesia."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Tình trạng của từng tiêu chuẩn, theo từng nước:"
    },
    {
      "k": "h",
      "t": "3. Kết quả, đối chiếu với tính tay"
    },
    {
      "k": "p",
      "t": "Phân tích là ba chiều: sàn được chia lưới thành phần tử tấm và mỗi tầng làm việc như một tấm cứng. Điều đầu tiên chúng tôi kiểm tra là cân bằng. Chúng tôi cộng tay trọng lượng tòa nhà và so với phản lực của mười hai móng."
    },
    {
      "k": "table",
      "caption": "Tải trọng thẳng đứng, cộng tay, tính bằng kN. Phản lực từ chương trình cho cùng kết quả: 5.474,41 kN tĩnh tải và 1.534,40 kN hoạt tải.",
      "head": [
        "Tải trọng",
        "Phép tính",
        "Tổng"
      ],
      "rows": [
        [
          "Sàn",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Lớp láng, gạch lát và trần",
          "540 m² × 1,77 kN/m², trên bốn cao độ",
          "955,80"
        ],
        [
          "Dầm",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Cột",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Tường và tường chắn mái",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Cầu thang",
          "Phản lực của các vế thang lên dầm",
          "135,61"
        ],
        [
          "Tổng tĩnh tải",
          "",
          "5.474,41"
        ],
        [
          "Hoạt tải",
          "540 m² × 2,75 kN/m² + 49,40 kN từ cầu thang",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Hai cách đơn giản hóa nghiêng về phía an toàn: ô thang chịu tải của một ô sàn ngoài tải cầu thang, và mái chịu hoạt tải của một tầng ở."
    },
    {
      "k": "p",
      "t": "Sau đó chúng tôi xem chuyển vị: 4,7 mm chuyển vị ngang do gió trên chiều cao 12 m, và độ võng sàn lớn nhất 8,1 mm dưới 1,2 D + 1,6 L. Đây là giá trị đàn hồi, với tiết diện chưa nứt. Mỗi trường hợp, mỗi tổ hợp và đường bao đều xem được trong 3D và trong bảng, và xuất được sang Excel."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Mô hình 3D đã chia lưới với biểu đồ mô men uốn của dầm và cột cho tổ hợp 1,2 D cộng 1,6 L",
      "caption": "Mô men uốn dưới 1,2 D + 1,6 L, trên mô hình đã chia lưới."
    },
    {
      "k": "p",
      "t": "Lưới sàn là 1 m. Chúng tôi lặp lại phân tích và thiết kế với 0,5 m: cột và móng có cùng cốt thép, còn ở dầm và sàn chênh lệch là một thanh hoặc một nấc khoảng cách. Với cả hai lưới, các cấu kiện đạt là như nhau."
    },
    {
      "k": "h",
      "t": "4. Cốt thép của cả tòa nhà"
    },
    {
      "k": "p",
      "t": "Bảng bê tông lấy 98 tổ hợp độ bền và đề xuất cốt thép cho dầm, cột, sàn, móng và cầu thang theo tiêu chuẩn đã chọn, ở đây là CIRSOC 201-2025. Mỗi dòng cho thấy thanh thép, cốt đai, tỷ số giữa nội lực và khả năng chịu lực, và phép kiểm tra quyết định. Đề xuất chỉ vào dự án khi bạn áp dụng."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Những gì ứng dụng đề xuất cho tòa nhà này.",
      "head": [
        "Cấu kiện",
        "Đạt",
        "Cốt thép"
      ],
      "rows": [
        [
          "Dầm",
          "28 trên 28",
          "Thép chạy suốt Ø10 và Ø12, thép tăng cường tại gối và nhịp, cốt đai Ø8 cách 12,5 đến 22,5 cm"
        ],
        [
          "Cột",
          "48 trên 48",
          "8 Ø12, hàm lượng 1,00 %, cốt đai Ø6 cách 17,5 cm"
        ],
        [
          "Sàn",
          "21 trên 21",
          "Ø8 cách 15 đến 17,5 cm"
        ],
        [
          "Móng",
          "12 trên 12",
          "Ø16 cách 20 cm, móng từ 175 × 175 × 35 đến 280 × 280 × 45 cm"
        ],
        [
          "Vế thang",
          "0 trên 6",
          "Ø8 cách 10 cm, nhưng bản còn thiếu 5,7 cm chiều dày"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Bên cạnh bảng có thể mở tối đa ba góc nhìn của cùng tòa nhà: mặt bằng, cốt thép và độ võng sàn, móng, một khung dọc theo trục, hoặc thép trong 3D. Bấm vào một cấu kiện trong góc nhìn thì dòng của nó mở ra."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Bảng dầm với 28 dầm của tòa nhà, thanh thép, cốt đai, tỷ số và trạng thái đạt, bên cạnh khung trục 2 với biểu đồ mô men ở bốn cao độ",
      "caption": "Bảng dầm và bên cạnh là khung trục 2 với mô men. Phía dưới, bộ đếm nhắc rằng còn sáu vế thang cần giải quyết."
    },
    {
      "k": "p",
      "t": "Mỗi cấu kiện đều mở ra và sửa được: thép chạy suốt, thép tăng cường theo từng gối và từng nhịp, cốt đai theo từng vùng. Mỗi lần thay đổi, bảng vẽ lại sơ đồ tách thép và kiểm tra lại, kèm điều khoản và phép tính từng bước. Một đường đọc giá trị chạy dọc dầm và cho số liệu tại mọi điểm: ở V5, cách cột C10 2,00 m, mô men là 42,5 kN·m và khả năng chịu lực là 57,4 kN·m. Nếu không cốt thép nào đủ, ứng dụng gợi ý một tiết diện hoặc cấp bê tông đạt yêu cầu."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Chi tiết dầm V5: hình chiếu đứng với các thanh từ A đến E và cốt đai, biểu đồ mô men và lực cắt với giá trị so với khả năng chịu lực, và số đọc tại x = 2,00 m",
      "caption": "Dầm V5. Phía trên là các thanh thép với ký hiệu và chiều dài. Phía dưới là mô men và lực cắt có màu, khả năng chịu lực bằng nét đứt và số đọc tại 2,00 m."
    },
    {
      "k": "p",
      "t": "Với cột, mỗi tổ hợp là một điểm trên biểu đồ tương tác, trong hai mặt phẳng và trong 3D. Ở tầng trệt, C6 đạt 42 % khả năng chịu lực ở tổ hợp bất lợi nhất, và ứng dụng cho biết với nội lực đó thì tiết diện 25 × 25 cm cũng đủ."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Bảng cột C6 với các biểu đồ tương tác N–Mx, N–My và Mx–My, mặt tương tác 3D, tiết diện ở trạng thái giới hạn và lồng thép bên cạnh",
      "caption": "Cột C6 ở tầng trệt: các tổ hợp nằm trong biểu đồ tương tác, tiết diện ở trạng thái giới hạn và cốt thép bên cạnh."
    },
    {
      "k": "p",
      "t": "Với sàn, một góc nhìn cho thấy toàn bộ thép trên mặt bằng và một góc nhìn khác cho thấy mức sử dụng. Ở cao độ đầu tiên, điểm chịu lực nhiều nhất là gối trên dầm V2, với 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Mặt bằng sàn cao độ đầu tiên với thép dưới và thép trên được vẽ ra, mỗi thanh có ký hiệu, đường kính, khoảng cách và chiều dài",
      "caption": "Sàn cao độ đầu tiên: thép dưới và thép trên, có ký hiệu, khoảng cách và chiều dài."
    },
    {
      "k": "p",
      "t": "Thống nhất gộp các cốt thép gần giống nhau và thiết kế lại toàn bộ kết cấu để kiểm tra. Với chi phí tăng thêm cho phép 10 %, ở đây số cách bố trí thép khác nhau sẽ giảm từ 19 xuống 11 và ký hiệu thanh từ 133 xuống 111, với lượng thép tăng 2,3 %. Trong ví dụ này chúng tôi giữ đề xuất ban đầu."
    },
    {
      "k": "p",
      "t": "Cầu thang để lại cho kỹ sư thiết kế. Bảng vẽ trọn từng cầu thang và kiểm tra với nhịp 3,70 m, tính đến mép chiếu nghỉ. Về uốn, Ø8 cách 10 cm là đủ, nhưng vế thang dày 15 cm trong khi chiều dày tối thiểu khi không tính độ võng là 20,7 cm. Có thể tăng chiều dày bản, thêm dầm chiếu nghỉ, hoặc chứng minh 15 cm bằng phép tính độ võng. Cho đến lúc đó, ứng dụng đếm chúng ở cuối mỗi bảng, tô màu hồng cánh sen trong 3D và để chúng ngoài bản vẽ."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Mặt cắt cầu thang tầng trệt: vế thứ nhất chín bậc với chiếu nghỉ, gối đỡ, kích thước và các thanh Ø8 được đánh số, vế thứ hai màu xám",
      "caption": "Cầu thang tầng trệt: vế thứ nhất với chiếu nghỉ, gối đỡ và cốt thép, vế thứ hai màu xám."
    },
    {
      "k": "p",
      "t": "Về nền móng, ứng dụng so sánh năm phương án với cùng sức chịu tải cho phép của đất. Chúng tôi nhập 150 kPa, một giá trị giả định: giá trị thật lấy từ khảo sát địa chất. Mười hai móng đơn đạt với 21,6 m³ bê tông, móng băng đạt với 47,5 m³. Móng bè và móng cọc, với dữ liệu mặc định, còn cấu kiện chưa đạt."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Bảng móng với sức chịu tải cho phép của đất, so sánh năm phương án móng và bên cạnh là mặt bằng với lưới thép của mười hai móng",
      "caption": "Năm phương án móng đặt cạnh nhau, và cốt thép của mười hai móng trên mặt bằng. Phương án được áp dụng sẽ vào hình 3D, bảng thống kê gia công và bản vẽ."
    },
    {
      "k": "p",
      "t": "Ngoài CIRSOC 201 còn có tiêu chuẩn bê tông của Hoa Kỳ, Liên minh châu Âu, Vương quốc Anh, Tây Ban Nha, Ý, Brazil, Mexico, Colombia, Chile, Peru, Ấn Độ, Thổ Nhĩ Kỳ, Bangladesh và Indonesia. CIRSOC 201 và IS 456 của Ấn Độ đã được đối chiếu với các ví dụ giải sẵn đã xuất bản. Các tiêu chuẩn còn lại có bài kiểm thử riêng và vẫn chờ bước đó."
    },
    {
      "k": "h",
      "t": "5. Bản vẽ kết cấu và cốt thép"
    },
    {
      "k": "p",
      "t": "Bản vẽ sắp xếp các tờ khổ A3, A1 hoặc A0, với các cao độ và loại cấu kiện bạn chọn, rồi tải về trong một tệp zip: mỗi tờ một DXF và một PDF gồm tất cả. Những gì lặp lại chỉ vẽ một lần kèm số lượng: 48 đoạn cột nằm gọn trong bốn hình vẽ và mười hai móng trong sáu hình. Tòa nhà này cho ra 27 tờ A1: 19 tờ dầm và mặt bằng kết cấu, ba tờ cột, ba tờ sàn và hai tờ móng."
    },
    {
      "k": "p",
      "t": "Tờ đầu tiên ghi vật liệu, lớp bê tông bảo vệ, chiều dài neo và nối chồng. Trên mặt bằng kết cấu, cốt thép được ghi dọc theo từng dầm, còn mặt bằng móng cho kích thước và cao độ của từng móng."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Bản vẽ xuất ra: mặt bằng kết cấu Floor 1 với các trục, kích thước và cốt thép ghi dọc theo từng dầm",
      "caption": "Mặt bằng kết cấu Floor 1. Trích từ tờ E-01, tỷ lệ 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Bản vẽ xuất ra: mặt bằng móng với các trục và mười hai móng, mỗi móng có kích thước, cao độ và khoảng cách đến trục",
      "caption": "Mặt bằng móng, ghi kích thước từ các trục. Trích từ tờ E-26, tỷ lệ 1:50."
    },
    {
      "k": "p",
      "t": "Các tờ dầm có hình chiếu đứng, sơ đồ tách thép, mặt cắt và bảng thống kê thép."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Bản vẽ xuất ra: hình chiếu đứng dầm V5 với cốt đai và sơ đồ tách các thanh từ A đến E có ghi kích thước",
      "caption": "Hình chiếu đứng và sơ đồ tách thép dầm V5. Trích từ tờ E-05, tỷ lệ 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Bản vẽ xuất ra: bảng thống kê thép dầm V5 với ký hiệu, đường kính, hình dạng, số lượng, chiều dài và khối lượng",
      "caption": "Bảng thống kê thép của cùng dầm đó: 97,9 kg thép."
    },
    {
      "k": "p",
      "t": "Những gì không đạt sẽ không được đưa vào. Khi xuất bản vẽ, ứng dụng liệt kê sáu vế thang và không vẽ chúng. Khi mô-đun còn thử nghiệm, mỗi tờ đều mang cảnh báo đó bên cạnh khung tên."
    },
    {
      "k": "p",
      "t": "Bảng thống kê gia công gom cả tòa nhà: 11.007 kg thép trong 9.337 thanh, không kể cầu thang, khoảng 20 kg trên mỗi mét vuông. Với hao hụt 10 %, lượng đặt hàng là 12.108 kg. Bảng xuất ra CSV và BVBS, định dạng mà máy uốn thép đọc được."
    },
    {
      "k": "h",
      "t": "Thử với một tòa nhà tương tự"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Mở tòa nhà trong Stabileo PRO",
      "t": "Thư viện của Stabileo PRO có một tòa nhà bê tông bốn tầng khác với tải trọng đã được tạo sẵn. Mở nó, bấm Tính rồi tiếp tục ở Bảng bê tông:"
    },
    {
      "k": "h",
      "t": "Khi nào CYPECAD vẫn là lựa chọn tốt hơn"
    },
    {
      "k": "ul",
      "items": [
        "Nếu bạn sẽ dùng kết quả mà không kiểm tra gì thêm. Một đợt rà soát nội bộ đã tìm thấy lỗi trong phần tạo tải trọng tự động và phần thiết kế bê tông, và việc sửa vẫn đang tiếp diễn. Ứng dụng có cảnh báo và yêu cầu kiểm tra độc lập.",
        "Nếu bạn cần phần mềm đã được dùng hàng chục năm, hoặc đã được một kỹ sư độc lập có chứng chỉ hành nghề xem xét. Việc xem xét đó chưa được thực hiện.",
        "Nếu bạn cần biết kết quả của hai chương trình gần nhau đến mức nào. Chúng tôi chưa tính tòa nhà này trong CYPECAD.",
        "Nếu văn phòng của bạn trao đổi tệp CYPECAD. Stabileo không mở và không ghi các tệp đó.",
        "Nếu tòa nhà rất lớn. Phép tính chạy trong bộ nhớ của trình duyệt, và một lưới dày với nhiều trường hợp gió có thể làm cạn bộ nhớ."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Tải trọng tự động và thiết kế bê tông đang được rà soát",
      "t": "Các lỗi còn mở được công bố từng lỗi một:"
    },
    {
      "k": "note",
      "t": "CYPECAD là nhãn hiệu của CYPE Ingenieros. Stabileo không liên kết với CYPE và không được CYPE bảo trợ. Tòa nhà trên trang này và mặt bằng kiến trúc của nó do chúng tôi tự làm."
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
      "q": "Stabileo có mở được tệp CYPECAD không?",
      "a": "Không. Stabileo mở bản vẽ DXF và DWG, mô hình IFC, tệp của chính nó và một mẫu Excel. Để chuyển một tòa nhà, bạn có thể bắt đầu từ cùng mặt bằng kiến trúc."
    },
    {
      "q": "Stabileo và CYPECAD có cho cùng kết quả không?",
      "a": "Chúng tôi chưa đo điều đó. Với tòa nhà trên trang này, chúng tôi kiểm tra cân bằng bằng tính tay và lặp lại phân tích với lưới dày hơn. Các mô hình thanh được so sánh với những chương trình khác ở trang STAAD.Pro và trang về độ tin cậy."
    },
    {
      "q": "Ứng dụng tự làm gì và tôi quyết định gì?",
      "a": "Ứng dụng tạo tải trọng, tính toán, đề xuất cốt thép và sắp xếp các tờ bản vẽ. Bạn quyết định vị trí cột và dầm, tiết diện, số liệu công trình và sức chịu tải của đất, và bạn áp dụng hoặc chỉnh sửa từng cốt thép."
    },
    {
      "q": "Tôi có thể nộp bản vẽ đúng như khi xuất ra không?",
      "a": "Hãy xem lại trước, như với mọi phần mềm. Hiện bản vẽ mang cảnh báo rằng mô-đun còn thử nghiệm, và trách nhiệm vẫn thuộc về người hành nghề ký tên."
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
