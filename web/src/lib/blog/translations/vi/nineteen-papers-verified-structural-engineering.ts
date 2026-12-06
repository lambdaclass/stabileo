import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 bài báo mở: các định lý đã chứng minh và bản ghi động đất thực",
  "excerpt": "Chúng tôi công bố 19 bài báo nghiên cứu cơ học kết cấu theo giấy phép CC BY 4.0, kèm 18 thư viện chứng minh Lean 4. Mười bài thuộc toán ứng dụng và kiểm chứng hình thức; chín bài thuộc kỹ thuật kết cấu, động đất và địa kỹ thuật. Mỗi hướng tìm ra gì, và không bài nào là công cụ thiết kế.",
  "blocks": [
    {
      "k": "p",
      "t": "Ngày 5 tháng 12, chúng tôi công bố bản phát hành v8.3.0 của nghiên cứu cơ học kết cấu: 19 bản thảo của Federico Carrone, Bautista Chesta và Diego Kingston (FIUBA và Stabileo), kèm chứng minh, chương trình kiểm chứng và dữ liệu. Có 20 bản ghi trên Zenodo, mỗi bài một bản ghi cộng với kho lưu trữ đầy đủ, tất cả đều truy cập mở theo CC BY 4.0. Zenodo lưu ảnh chụp công khai đầy đủ, còn kho mã Stabileo trên GitHub chứa bản sao của bản phát hành, không có các tệp nội bộ riêng tư."
    },
    {
      "k": "note",
      "t": "Nghiên cứu, không phải công cụ thiết kế. Đây là các bản tiền ấn phẩm: chưa bài nào qua bình duyệt của tạp chí, và các tạp chí nêu dưới đây là mục tiêu, không phải đã được chấp nhận. Không điều gì trong đó thay đổi cách Stabileo tính kết quả thiết kế."
    },
    {
      "k": "table",
      "caption": "Bản phát hành v8.3.0 qua các con số. Mọi thư viện Lean đều biên dịch với không một sorry nào và chỉ dùng các tiên đề chuẩn propext, Classical.choice và Quot.sound.",
      "head": [
        "Hạng mục",
        "Số lượng"
      ],
      "rows": [
        [
          "Bài báo",
          "19"
        ],
        [
          "Bản ghi Zenodo (19 bài báo và kho lưu trữ đầy đủ)",
          "20"
        ],
        [
          "Thư viện Lean 4",
          "18"
        ],
        [
          "Tệp Lean",
          "88"
        ],
        [
          "Khai báo đã chứng minh",
          "1.603"
        ],
        [
          "trong đó theorem",
          "844"
        ],
        [
          "trong đó lemma",
          "759"
        ],
        [
          "Số dòng mã Lean",
          "62.618"
        ],
        [
          "sorry",
          "0"
        ],
        [
          "Gia tốc đồ ghi được trong Bài 04 và 19",
          "149"
        ],
        [
          "Số trận động đất của các bản ghi đó",
          "21"
        ],
        [
          "Lượt thử Stabileo của bộ chính trong Bài 04",
          "99.028"
        ],
        [
          "Tổng chiến dịch của Bài 04, gồm 54 lượt thử bước tinh",
          "99.082"
        ],
        [
          "Lịch sử thời gian OpenSeesPy 3.8.0 trong Bài 19",
          "1.341"
        ],
        [
          "Số tệp được băm trong bản kê có dấu thời gian",
          "1.244"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Hai loại bài báo"
    },
    {
      "k": "p",
      "t": "19 bài báo được chia theo điều chúng khẳng định và cách kiểm tra khẳng định đó, không theo chủ đề. Mười bài là toán ứng dụng: chúng hỏi điều gì đúng chính xác về một mô hình cơ học và trả lời bằng một định lý, một hằng số tối ưu và, với một số mệnh đề hữu hạn chiều được chọn, một chứng minh do máy tính kiểm tra. Phần lớn được viết cho các tạp chí SIAM (SIAP, SICON), JMPS, CMAME và Structural and Multidisciplinary Optimization. Chín bài là kỹ thuật: chúng hỏi điều gì xảy ra với khung, gối cách chấn, khối xây và đất dưới các trận động đất ghi được hoặc tải trọng thực, và các quy tắc thực hành sai ở đâu. Câu trả lời là mô phỏng phi tuyến trên chuyển động nền ghi được, chứng chỉ chính xác, một bộ giải thứ hai độc lập khi phù hợp, và chính các điều khoản của tiêu chuẩn. Phần lớn được viết cho Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics và Engineering Structures."
    },
    {
      "k": "p",
      "t": "Động đất xuất hiện ở cả hai hướng, và đó chính là ý nghĩa của cách chia. Bài 17 chứng minh hai tòa nhà tuyến tính có thể dịch chuyển xa nhau đến mức nào dưới cùng một phổ phản ứng; Bài 19 đưa cùng câu hỏi đó sang các tòa nhà chảy dẻo và 149 chuyển động nền ghi được, và tìm ra nơi câu trả lời tuyến tính không còn đúng."
    },
    {
      "k": "h",
      "t": "Hướng 1: điều gì đúng chính xác"
    },
    {
      "k": "p",
      "t": "Một bài thuộc Hướng 1 phát biểu một định lý và chứng minh nó. Công cụ là của giải tích ứng dụng: độ lệch lớn, điều khiển minimax, đối ngẫu độ đo Radon, ma trận truyền symplectic và lý thuyết phổ ngược. Các mệnh đề hữu hạn chiều được chọn, cố định trong thư viện Lean của từng bài (đại số, ma trận, bất đẳng thức năng lượng và nhân chứng hữu tỷ), được chứng minh lại bằng Lean 4, nên máy tính kiểm tra từng bước của chúng. Những số không thể viết ở dạng đóng được kẹp bằng số học khoảng với làm tròn có hướng, hoặc được tính chính xác bằng số học hữu tỷ. Mỗi bài nêu rõ mệnh đề nào được máy kiểm tra và mệnh đề nào được chứng minh bằng tay."
    },
    {
      "k": "table",
      "caption": "Hướng 1: toán ứng dụng, điều khiển tối ưu và kiểm chứng hình thức.",
      "head": [
        "Bài",
        "Câu hỏi",
        "Tạp chí mục tiêu"
      ],
      "rows": [
        [
          "01",
          "Khi nào một bộ dao động đàn dẻo chịu trọng lực sụp đổ dưới rung động ngẫu nhiên yếu?",
          "JMPS / SIAP"
        ],
        [
          "02",
          "Việc cực tiểu hóa năng lượng kích thích có giao hoán với giới hạn dẻo cứng trong thanh cắt có cản không?",
          "IJSS / JMPS"
        ],
        [
          "08",
          "Có thể chứng nhận chính xác cận sai số của phần tử hữu hạn 3D bằng một bộ kiểm tra đã được máy kiểm chứng không?",
          "CMAME"
        ],
        [
          "09",
          "Có thể chứng minh gì về xác suất sụp đổ vượt trên một rào năng lượng tất định?",
          "Structural Safety"
        ],
        [
          "12",
          "Giàn có trọng lượng tối thiểu khi xét oằn Euler có tối ưu toàn cục không, và có thể chứng nhận điều đó không?",
          "SMO"
        ],
        [
          "13",
          "Một tensegrity có siêu ổn định không, và một cặp cáp bị chùng có thể bật ngược xa đến đâu?",
          "IJSS / JSV"
        ],
        [
          "14",
          "Một cấu kiện trên các gối đặt cách nhau ngẫu nhiên bị oằn như thế nào?",
          "SIAP"
        ],
        [
          "15",
          "Một phổ dao động đầy đủ có thể chứng nhận gì về khả năng chịu tải tĩnh?",
          "SIAP"
        ],
        [
          "16",
          "Một gối cách chấn có hành trình giới hạn phải trả giá bao nhiêu khi không biết trước động đất?",
          "SICON"
        ],
        [
          "17",
          "Hai tòa nhà tuyến tính có thể dịch chuyển xa nhau đến mức nào dưới cùng một phổ phản ứng?",
          "SIAP"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Bài 01: trong một bộ dao động đàn dẻo bị trọng lực làm mất ổn định (P-Δ) và bị rung bởi nhiễu trắng yếu, lần chảy dẻo đầu tiên khởi động đồng hồ sụp đổ. Thời gian trung bình đến lần chảy dẻo đầu tiên, đến khi đi vào vùng mất kiểm soát và đến khi đạt chuyển vị sụp đổ có chung một số mũ Freidlin–Wentzell, S = c(1 − θ)·Fy·qy, miễn là độ tăng bền còn dưới tỷ số độ cứng trọng lực (α < θ). Mọi đường tất định dẫn đến sụp đổ đều tốn kém hơn một cách chặt chẽ, ít nhất gấp năm lần tại θ = 0,2 khi không có tăng bền. Khi tăng bền động học đạt tới tỷ số độ cứng trọng lực, hàm tốc độ nhảy bậc: một chuyển pha với quy luật tỷ lệ riêng. Với khung kép hai tầng, một số phân bố lại duy nhất quyết định cơ cấu sụp đổ nào trong hai cơ cấu xảy ra.",
        "Bài 14: một dầm tựa trên các đệm cách nhau bởi các khe ngẫu nhiên bị oằn tại tải trọng do khe dài nhất của nó quyết định, sau khi mỗi khe được hiệu chỉnh theo độ mềm của các khe lân cận. Chứng minh đi qua ma trận truyền symplectic 4×4 và một phép truy hồi Riccati ma trận, và chiều dài oằn đã định tâm tuân theo luật giá trị cực trị Gumbel dịch đi một lượng bằng độ mềm đó.",
        "Bài 15: với một tòa nhà cắt đàn hồi–dẻo lý tưởng, một bộ đầy đủ các tần số riêng không xác định được tải trọng sụp đổ dẻo, và bài báo chặn độ mơ hồ đó một cách chính xác. Dữ liệu dạng dao động đầy đủ đo ở tầng một và tầng trên cùng thì xác định mọi tỷ số độ cứng và khối lượng đến một hệ số tỷ lệ, không cần giả định trước về khối lượng. Các dãy cảm biến liên tiếp ở chân hoặc ở mái có ngưỡng chính xác, tính theo số tầng được gắn cảm biến, tại đó việc khôi phục độ cứng chuyển từ khả thi sang bất khả, với khối lượng đã biết: các khối lượng được gắn cảm biến và tổng khối lượng phía trên dãy đối với dãy ở chân, các khối lượng phía mái được gắn cảm biến đối với dãy ở mái. Với hai dạng dao động đo được và khối lượng đã biết, tải trọng sụp đổ có thể được chứng nhận theo một điều kiện đã nêu ngay cả khi không khôi phục được độ cứng các tầng trên. Một số trường hợp được giải quyết bằng chứng minh khoảng Krawczyk đến 55 chữ số.",
        "Bài 16: cái giá minimax chính xác của việc không biết trước trong một gối cách chấn có hành trình giới hạn. Khi chuyển động nền được thấy muộn, có một hành trình ngưỡng sắc nét mà dưới đó nỗ lực điều khiển trong trường hợp xấu nhất tăng vọt như 1/δ. Trên miền liên tục các xung của bài báo, hằng số đúng bằng v²/4, gấp đôi giá trị cho hai xung cực trị. Không có thông tin trước và với hành trình 0,25 m, một chứng chỉ hữu tỷ chính xác cho thấy chi phí cao hơn ít nhất 19,80% so với cặp cực trị quán tính thuần. Trên 83 chuyển động nền ghi được để riêng khỏi quá trình thiết kế, biết trước 2 giây làm tỷ số nỗ lực giảm từ khoảng 8,6 xuống khoảng 1,5; con số sau cùng là số học và có điều kiện.",
        "Bài 17: chuyển vị tương đối lớn nhất của hai bộ dao động tuyến tính dưới một phổ phản ứng là một bài toán độ đo cực tiểu trên các độ đo Radon, được giải chính xác. Ở giới hạn đường bao chậm, nó có dạng đóng trong hai chế độ, với một điểm tường minh nơi quy tắc căn bậc hai tổng bình phương (SRSS) bị vượt, và cực trị bán kính bằng nhau bằng √2 lần quy tắc hiệu phổ giới hạn. Các điều khoản về khoảng cách giữa các tòa nhà trong ASCE 7-22 §12.12.2 và EN 1998-1 §4.4.2.7 chính là câu hỏi này.",
        "Bài 08: cận sai số được bảo đảm cho bài toán đàn hồi tứ diện bậc hai 3D, được tính chính xác. Một bộ giải không được tin cậy dựng các ứng suất cân bằng trên phép chia Alfeld, với mọi phần dư cân bằng đúng bằng không trên tập số hữu tỷ; một bộ kiểm tra được chứng minh bằng Lean 4 chấp nhận hoặc bác bỏ chúng. Bộ kiểm tra chạy lại đến 50.400 tứ diện con (245.889 bậc tự do) trong 33,9 s, và tại góc Fichera, chia lưới thích nghi đã hạ cận sai số tương đối được chứng nhận từ 51,39% xuống 21,38%.",
        "Bài 12: giàn có trọng lượng tối thiểu khi đưa oằn Euler vào. Các thiết kế được tỷ lệ lại từ lời giải Michell dẻo nặng hơn tới 39,7% so với các thiết kế khả thi đã được chứng nhận. Tính tối ưu toàn cục được chứng nhận bằng các cây Positivstellensatz phân nhánh, và trong giàn đàn hồi, điểm tối ưu nằm trên một nhánh suy biến tách khỏi phần trong của không gian thiết kế.",
        "Bài 02, 09 và 13: khi nào giới hạn dẻo cứng động giao hoán với cực tiểu hóa năng lượng trong thanh cắt có cản, với một điểm tam tới hạn gần α = 0,3873 và một khe bức xạ phá vỡ tính giao hoán, được chứng minh cho một mô hình tiếp xúc dừng rút gọn trong khi kết quả phương trình đạo hàm riêng liên tục tương ứng vẫn còn mở (02); một cận không tiệm cận cho xác suất sụp đổ vượt trên một rào năng lượng tất định, dựng từ độ đo Gauss của Mathlib (09); và tính siêu ổn định Connelly của tensegrity được kiểm tra bằng số học hữu tỷ chính xác, cùng các cận bật ngược cho một cặp cáp bị chùng (13)."
      ]
    },
    {
      "k": "h",
      "t": "Hướng 2: điều gì xảy ra dưới động đất thực"
    },
    {
      "k": "p",
      "t": "Một bài thuộc Hướng 2 bắt đầu từ một kết cấu và một quy tắc mà kỹ sư sử dụng. Các mô hình là phi tuyến: khớp dẻo, tiếp xúc, ma sát khô, lắc, dòng chảy không liên kết. Chuyển động nền là bản ghi thực, không phải tổng hợp: Bài 04 và 19 dùng 149 bản ghi từ 21 trận động đất trong giai đoạn 1999–2023. Bài 04 và 19 được đối chiếu với một bộ giải độc lập, OpenSeesPy 3.8.0, và các phân tích động gia tăng của Bài 04 chạy trên bộ giải phi tuyến riêng của Stabileo, với phân tích ma trận băng và cập nhật Woodbury. Bài 10 và 11 thì dựa trên chứng chỉ hữu tỷ chính xác và nhân chứng sụp đổ. Các quy tắc được kiểm tra được nêu tên theo từng điều khoản: ASCE 7-22, Eurocode 8, SRSS, DDC của Kasai, tuyến tính hóa tương đương, phép rút gọn của Davis. Khi một quy tắc sai, bài báo nói rõ sai ở đâu và bao nhiêu."
    },
    {
      "k": "table",
      "caption": "Hướng 2: kỹ thuật kết cấu, động đất và địa kỹ thuật.",
      "head": [
        "Bài",
        "Câu hỏi",
        "Tạp chí mục tiêu"
      ],
      "rows": [
        [
          "03",
          "Giới hạn độ cứng từ đàn hồi sang cứng tuyệt đối có chính quy không khi năng lượng rung bị chặn?",
          "IJSS / JMPS"
        ],
        [
          "04",
          "Một đường bao lực cắt có thể ngăn sự tập trung sụp đổ ở các tầng trên trong khung thép chịu mô men không?",
          "EESD / Engineering Structures"
        ],
        [
          "05",
          "Khi nào tuyến tính hóa tương đương đánh giá sai năng lượng động đất cần để gây phá hoại?",
          "EESD / Earthquake Spectra"
        ],
        [
          "06",
          "Cường độ Arias nhỏ nhất làm lật một khối lắc là bao nhiêu?",
          "EESD / PRSA"
        ],
        [
          "07",
          "Cường độ Arias nhỏ nhất đẩy một gối con lắc ma sát đến một chuyển vị cho trước là bao nhiêu?",
          "EESD / SIAP"
        ],
        [
          "10",
          "Vì sao cận dưới an toàn của khối xây mạch khô giảm khi ma sát tăng, và khắc phục thế nào?",
          "IJSS / CMAME"
        ],
        [
          "11",
          "Khi nào phép rút gọn liên kết của Davis cho đất và đá là không an toàn?",
          "Computers and Geotechnics"
        ],
        [
          "18",
          "Cận dưới năng lượng cho chảy dẻo hai trục và xoắn sàn cứng (bản tiền ấn phẩm đang hoàn thiện)",
          "Engineering Structures"
        ],
        [
          "19",
          "Sự bất đối xứng chảy dẻo có phá vỡ các quy tắc khoảng cách cho các tòa nhà liền kề không?",
          "EESD"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Bài 04: các khung thép chịu mô men phẳng, không tường chèn, được lý tưởng hóa và định kích thước theo phân bố lực ngang tương đương của ASCE 7-22, có xu hướng sụp đổ ở các tầng trên. Một môi trường liên tục chịu cắt với độ cứng parabol có các đa thức Legendre bậc lẻ làm dạng dao động, cho ra hệ số khuếch đại dạng đóng cho các tầng trên. Trên các khung mẫu từ 4 đến 20 tầng, 149 bản ghi và 99.028 lượt thử Stabileo của bộ chính, được đối chiếu với OpenSeesPy: ở khung 8 tầng có cản theo dạng dao động, việc phân bố lại lực cắt giảm sự tập trung sụp đổ ở nửa trên từ 73,2% xuống 3,4%, với lượng thép ít hơn 1,3% và cường độ sụp đổ cao hơn 24,4%. Đường bao cho các tầng trên loại bỏ các sụp đổ tầng trên cùng có tính quyết định (0 trên 149) từ 8 đến 20 tầng. Nó vượt trội rõ rệt so với phân bố Chao–Goel–Lee ở 8 và 12 tầng; ở 20 tầng phép so sánh chưa ngã ngũ. Các khung mẫu bỏ qua lực cắt đáy tối thiểu của ASCE 7-22, và mọi khung mẫu 20 tầng đều vượt giới hạn hệ số ổn định, nên đây là mô hình nghiên cứu, không phải thiết kế tuân thủ tiêu chuẩn.",
        "Bài 19: hai tòa nhà tuyến tính giống hệt nhau không bao giờ va đập, và Bài 17 đưa ra một vùng an toàn cho SRSS khi chúng khác nhau. Sự bất đối xứng chảy dẻo phá hủy sự triệt tiêu đó. Bài báo chứng minh năm định lý chính xác và kiểm tra chúng với bốn mô hình trễ: một cận phổ quát của toán tử play đúng với 0 vi phạm trên 2.384 cặp bản ghi–cấu hình (và 0 trên 1.043 trong nghiên cứu thứ hai). Với một tòa nhà đàn hồi và tòa kia thiết kế theo hệ số giảm cường độ 6, cả hai có chu kỳ 1,0 s, SRSS của các đỉnh đạt được bị vượt trên 55,7% đến 63,1% số bản ghi, tùy mô hình; DDC tuyến tính tương đương luôn nằm dưới SRSS; và 1.341 lịch sử thời gian OpenSeesPy xác nhận xu hướng này.",
        "Bài 06 và 07: năng lượng chuyển động nền nhỏ nhất, đo bằng cường độ Arias, làm lật một khối lắc mảnh, hoặc đẩy một gối con lắc ma sát đến một chuyển vị cho trước, trên mọi kích thích có thể. Với khối, cận dưới đúng bằng 2 theo đơn vị chuẩn hóa khi hệ số hồi phục 0 < r ≤ 1/2, đạt tới gần đúng bằng lật trong thời gian hữu hạn, và một va chạm duy nhất cho giá trị thấp hơn với mọi r trên 1/2: một chuyển pha. Với gối cách chấn, số lần đảo chiều tối ưu tăng qua một chuỗi vô hạn các chuyển pha bậc một khi ma sát giảm; đẩy đơn điệu là tối ưu khi μ trên 0,37315…, và khi ma sát chuẩn hóa tiến về không, giá trị nhỏ nhất tiến tới 16μ/π, gấp đôi dự đoán tuyến tính tương đương (Den Hartog).",
        "Bài 10 và 11 nghiên cứu phân tích giới hạn ma sát không liên kết. Trên một trụ khối xây hai khối, cận dưới lồi tiêu chuẩn giảm ít nhất 0,3685 đúng khi ma sát đạt 1/√2, dù ma sát lớn hơn chỉ có thể làm trụ bền hơn. Nguyên nhân là một tiếp xúc không chịu tải cho phép trượt tách rời mà không tốn chi phí; một điều kiện dấu cục bộ loại bỏ nó, và các chứng chỉ hữu tỷ chính xác cho cận dưới từ đầu đến cuối. Với đất và đá, phép rút gọn năm 1968 của Davis hóa ra không an toàn trên cả một dải góc giãn nở: trên một cụm khối có thể tái lập, nó đánh giá cao tải trọng sụp đổ thực 9,1% và 16,24% ở hai góc trong số đó, còn dẻo liên kết đánh giá cao 24,3%.",
        "Bài 03 và 05: dưới rung động có năng lượng bị chặn, để chân đế trở nên cứng tuyệt đối là một giới hạn kỳ dị: năng lượng cần để đạt một chuyển vị nhảy lên ít nhất bằng một tỷ số khối lượng, và cơ cấu sụp đổ dự đoán có thể đảo ngược (03). Ở giới hạn tiêu tán yếu, tuyến tính hóa tương đương đánh giá sai năng lượng cần để phá hoại theo một hệ số chính xác 2/(α + 1) với các bộ cản có số mũ vận tốc α: thiên về an toàn cho ma sát Coulomb và bộ cản chất lỏng dưới tuyến tính, chính xác chỉ với cản nhớt tuyến tính, thiên về không an toàn cho lực cản trên tuyến tính (05).",
        "Bài 18 là một bản tiền ấn phẩm đang hoàn thiện ở giai đoạn đầu. Bài này chưa qua đợt kiểm toán mù nội bộ của chúng tôi, và kết quả nên được đọc như một bản nháp."
      ]
    },
    {
      "k": "h",
      "t": "Vì sao hai hướng đi cùng nhau"
    },
    {
      "k": "p",
      "t": "Riêng mô phỏng chỉ cho thấy một quy tắc đã sai trên các trường hợp đã chạy. Một định lý cho thấy quy tắc đó chắc chắn sai ở đâu và bao nhiêu, rồi mô phỏng trên bản ghi thực cho thấy điều đó xảy ra thường xuyên đến mức nào trong thực tế. Hai hướng được ghép đôi có chủ đích: Bài 17 chứng minh bức tranh khoảng cách tuyến tính và Bài 19 cho thấy chảy dẻo phá vỡ nó; Bài 05 chứng minh quy luật sụp đổ của tuyến tính hóa tương đương khi tiêu tán yếu và Bài 07 tìm thấy giá trị nhỏ nhất của con lắc ma sát tiến tới gấp đôi giá trị tuyến tính tương đương khi ma sát tiến về không; Bài 10 và 11 chứng minh vì sao phép rút gọn của Davis và các phép nới lỏng lồi thất bại, đồng thời đưa ra các cận đã chứng nhận không thất bại."
    },
    {
      "k": "p",
      "t": "Công việc kỹ thuật cũng bồi đắp cho phần mềm. Bài 04 chạy trên bộ giải động phi tuyến của Stabileo, khớp với OpenSeesPy 3.8.0 trên 47 trong 48 trường hợp đối chứng. Trường hợp không khớp duy nhất bắt nguồn từ một lỗi trong chính OpenSees: IMKBilin::revertToLastCommit() không khôi phục độ cứng tiếp tuyến của nó, và tỷ số chuyển vị lệch tầng lớn nhất ở tầng bốn của một khung được kiểm soát chuyển từ 7,72% thành 10,03%. Chúng tôi đã viết nó thành một báo cáo lỗi cho OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Báo cáo lỗi IMKBilin trong OpenSees 3.8.0",
      "t": "Lỗi này, cách tái hiện và các khung A/B làm lộ ra nó:"
    },
    {
      "k": "h",
      "t": "Điều gì đã được chứng minh và điều gì chưa"
    },
    {
      "k": "ul",
      "items": [
        "Các thư viện Lean kiểm tra những mệnh đề hữu hạn chiều được chọn và cố định: đại số, ma trận, bất đẳng thức năng lượng, nhân chứng khoảng và hữu tỷ, lý thuyết độ đo hữu hạn chiều. Các phần giải tích và ngẫu nhiên, như ước lượng Freidlin–Wentzell trong Bài 01, quá trình Poisson có đánh dấu trong Bài 14 và tính compact yếu-* trong Bài 16, được chứng minh bằng tay trong bản thảo và được ghi chú như vậy.",
        "Các mô hình được lý tưởng hóa có chủ đích: bộ dao động, chuỗi cắt, khung mẫu, khối cứng. Một cận được chứng minh cho chúng không phải là giá trị thiết kế cho một tòa nhà thực, và không gì ở đây thay thế việc kiểm tra theo tiêu chuẩn.",
        "Bộ giải động phi tuyến của Bài 04 nằm trong pull request #2740 và chưa vào main. Ứng dụng không chạy các phân tích đó.",
        "Bài 18 là bản tiền ấn phẩm đang hoàn thiện, và các tạp chí mục tiêu chỉ là mục tiêu."
      ]
    },
    {
      "k": "h",
      "t": "Tìm ở đâu"
    },
    {
      "k": "p",
      "t": "Mỗi bài có bản ghi Zenodo riêng với bản thảo, phụ lục nếu có, kho lưu trữ sản phẩm và tổng kiểm SHA-256. Kho lưu trữ đầy đủ là ảnh chụp công khai trọn vẹn: các bản thảo cùng mã nguồn, các thư viện Lean và các tập lệnh kiểm chứng. Kho mã Stabileo trên GitHub chứa bản sao của bản phát hành trong research/papers, không có các tệp nội bộ riêng tư, và 19 bài được liệt kê trong danh mục tại stabileo.com/research với nhãn “Proposed” (đề xuất): chúng được trích dẫn ở đó, và chưa bài nào là trang chạy được. Danh sách DOI và một bản kê băm mọi tệp đã công bố được gắn dấu thời gian bằng OpenTimestamps, gửi tới bốn lịch công khai độc lập neo chúng vào Bitcoin."
    },
    {
      "k": "table",
      "caption": "20 bản ghi Zenodo của bản phát hành v8.3.0. Mỗi DOI phân giải tại doi.org.",
      "head": [
        "Bài",
        "Hướng",
        "DOI"
      ],
      "rows": [
        [
          "Kho lưu trữ đầy đủ",
          "Cả hai",
          "10.5281/zenodo.24876554"
        ],
        [
          "01",
          "Toán học",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Toán học",
          "10.5281/zenodo.24876314"
        ],
        [
          "03",
          "Kỹ thuật",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Kỹ thuật",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Kỹ thuật",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Kỹ thuật",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Kỹ thuật",
          "10.5281/zenodo.24876341"
        ],
        [
          "08",
          "Toán học",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Toán học",
          "10.5281/zenodo.24876348"
        ],
        [
          "10",
          "Kỹ thuật",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Kỹ thuật",
          "10.5281/zenodo.24876355"
        ],
        [
          "12",
          "Toán học",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Toán học",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Toán học",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Toán học",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Toán học",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Toán học",
          "10.5281/zenodo.24876375"
        ],
        [
          "18",
          "Kỹ thuật",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Kỹ thuật",
          "10.5281/zenodo.24876385"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Bản phát hành trong kho mã Stabileo, với các thư viện Lean và chương trình kiểm chứng:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "Cách kiểm chứng dấu thời gian",
      "t": "Tự đối chiếu các bằng chứng OpenTimestamps với Bitcoin:"
    },
    {
      "k": "img",
      "base": "blog/research",
      "w": 1600,
      "h": 1000,
      "alt": "Trang Stabileo Research, “Research in structural engineering”, với ghi chú “Research, not a design tool” và mục chạy được đầu tiên, khung Lee (1968), cùng đường truyền tải của nó.",
      "caption": "stabileo.com/research, nơi 19 bài báo gia nhập danh mục."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Cách Stabileo Research kiểm tra các bài báo mà nó chạy, và các bài kiểm thử của chính mình:"
    }
  ]
};

export default body;
