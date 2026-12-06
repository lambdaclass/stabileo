import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Nơi các quy tắc kết cấu thất bại: 19 bài báo mở, chứng minh Lean và 149 bản ghi động đất",
  "excerpt": "Với ít hơn 1,3 % thép, phân bố lại theo một đường bao Legendre, tỷ lệ sụp đổ ở nửa trên của một khung 8 tầng giảm từ 73,2 % xuống 3,4 %. Ma sát lớn hơn lại hạ một cận chuẩn của trụ đá. 19 bài báo mở về nơi các quy tắc kết cấu thất bại. Không bài nào là công cụ thiết kế.",
  "blocks": [
    {
      "k": "p",
      "t": "Lấy một khung thép chịu mômen 8 tầng lý tưởng hóa, được định kích thước theo phân bố lực ngang tương đương của ASCE 7-22, và rung nó đến sụp đổ bằng 149 bản ghi chuyển động nền. Với cản theo dạng dao động, tầng trên cùng quyết định sự sụp đổ ở 108 trong 149 bản ghi. Giờ hãy phân bố lại lực cắt thiết kế theo một đường bao Legendre, với kết quả là ít hơn 1,3 % thép. Tỷ lệ sụp đổ tập trung ở nửa trên giảm từ 73,2 % xuống 3,4 %, và cường độ sụp đổ tăng 24,4 %: cần rung mạnh hơn mới làm khung đổ."
    },
    {
      "k": "p",
      "t": "Lấy một trụ gồm hai khối đá ghép khô và tăng ma sát giữa chúng. Ma sát lớn hơn chỉ có thể làm trụ khỏe hơn. Thế nhưng cận dưới lồi chuẩn của tải trọng sụp đổ lại giảm, ít nhất 0,3685, đúng tại chỗ hệ số ma sát đạt 1/√2."
    },
    {
      "k": "p",
      "t": "Đặt hai tòa nhà giống hệt nhau cạnh nhau, cả hai có chu kỳ 1,0 s. Theo lý thuyết tuyến tính, chúng chuyển động đồng bộ và không bao giờ chạm nhau. Giữ một tòa đàn hồi, thiết kế tòa kia với hệ số giảm cường độ 6 để nó chảy dẻo, và tổ hợp căn bậc hai tổng bình phương (SRSS) dùng để giãn cách các tòa nhà bị vượt ở 55,7 % đến 63,1 % trong 149 bản ghi chuyển động nền, tùy theo mô hình trễ."
    },
    {
      "k": "p",
      "t": "Những kết quả này đến từ bản phát hành v8.3.0 của nghiên cứu cơ học kết cấu của chúng tôi, công bố ngày 5 tháng 12: 19 bài báo mở của Federico Carrone, Bautista Chesta và Diego Kingston (FIUBA và Stabileo), theo giấy phép CC BY 4.0, kèm 18 thư viện Lean 4 biên dịch không có một sorry nào (62.618 dòng, 1.603 khai báo đã chứng minh) và, chỉ riêng bộ thử chính của Bài 04, 99.028 lần thử động đất phi tuyến trên 149 gia tốc đồ ghi được. Mười bài là toán ứng dụng và kiểm chứng hình thức (Hướng 1); chín bài là kỹ thuật kết cấu, động đất và địa kỹ thuật (Hướng 2). Sự phân chia này là có chủ ý. Chỉ một mô phỏng thì có thể bị gạt đi như những trường hợp tình cờ được chạy, và chỉ một định lý thì có thể bị gạt đi như một mô hình lý tưởng hóa. Khi đi cùng nhau, định lý nói một quy tắc buộc phải thất bại ở đâu và bao nhiêu, còn các bản ghi chuyển động nền cho biết điều đó xảy ra thường xuyên đến mức nào."
    },
    {
      "k": "p",
      "t": "Có 20 bản ghi trên Zenodo, mỗi bài một bản ghi cộng với kho lưu trữ đầy đủ, tất cả đều truy cập mở. Zenodo giữ toàn bộ ảnh chụp công khai, và kho mã Stabileo trên GitHub lưu một bản sao của bản phát hành, không có các tệp nội bộ riêng tư."
    },
    {
      "k": "note",
      "t": "Nghiên cứu, không phải công cụ thiết kế. Đây là các bản tiền ấn phẩm: chưa bài nào qua bình duyệt của tạp chí, và các tạp chí nêu dưới đây là mục tiêu, không phải đã được chấp nhận. Không điều gì trong đó thay đổi cách Stabileo tính kết quả thiết kế."
    },
    {
      "k": "h",
      "t": "Ít thép hơn, không còn sụp đổ ở tầng trên cùng, và một lỗi trong OpenSees"
    },
    {
      "k": "p",
      "t": "Các khung thép chịu mômen phẳng không tường chèn, lý tưởng hóa và được định kích thước theo phân bố lực ngang tương đương của ASCE 7-22, có xu hướng sụp đổ ở các tầng trên. Trong nguyên mẫu 8 tầng với cản theo dạng dao động, 73,2 % số lần sụp đổ tập trung ở nửa trên, và riêng tầng trên cùng quyết định ở 108 trong 149 bản ghi. Bài 04 giải thích lý do bằng một mảnh toán học cổ điển."
    },
    {
      "k": "p",
      "t": "Mô hình hóa khung như một môi trường liên tục chịu cắt có độ cứng giảm theo dạng parabol theo chiều cao, và các dạng dao động hóa ra là các đa thức Legendre bậc lẻ. Về phía mái, dạng thứ hai và thứ ba mang đòn bẩy lực cắt tầng gấp 4 và 8 lần dạng thứ nhất. Điều đó cho một hệ số khuếch đại dạng đóng cho các tầng trên, và một đường bao để định kích thước chúng. Trong khung 8 tầng với cản theo dạng dao động, phân bố lại lực cắt theo đường bao đó giảm sự tập trung sụp đổ ở nửa trên từ 73,2 % xuống 3,4 %, với ít hơn 1,3 % thép và cường độ sụp đổ cao hơn 24,4 %."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Hình ba phần từ Bài 04: các dạng dao động Legendre leo lên tới 4 và 8 lần đòn bẩy của dạng thứ nhất ở mái, một biểu đồ cột trong đó số lần sụp đổ ở Tầng 8 giảm từ 108 trong 149 xuống không, và mức tăng khả năng chịu lực cho khung từ 4 đến 20 tầng.",
      "caption": "Bài 04. (a) Đòn bẩy ở mái của Legendre bậc lẻ: dạng 2 và 3 đạt 4× và 8× đòn bẩy lực cắt tầng của dạng thứ nhất ở mái. (b) Tầng quyết định sụp đổ trong khung 8 tầng với cản theo dạng dao động, 149 bản ghi: phân bố ASCE 7-22 đặt 108 ở Tầng 8; cả hai đường bao Legendre, đường bao với ít hơn 1,3 % thép và đường bao thêm thép, không đặt lần nào ở đó. (c) Mức tăng khả năng chịu lực từ 4 đến 20 tầng, với khoảng tin cậy 95 %."
    },
    {
      "k": "quote",
      "t": "Thép không cần tăng thêm. Thép cần được dời chỗ."
    },
    {
      "k": "p",
      "t": "Đường bao tầng trên loại bỏ các sụp đổ quyết định ở tầng trên cùng (0 trong 149) từ 8 đến 20 tầng. Nó vượt rõ phân bố Chao–Goel–Lee ở 8 và 12 tầng; ở 20 tầng phép so sánh chưa ngã ngũ. Và đây là các mô hình nghiên cứu, không phải thiết kế: các nguyên mẫu bỏ qua lực cắt đáy tối thiểu của ASCE 7-22, và mọi nguyên mẫu 20 tầng đều vượt giới hạn hệ số ổn định."
    },
    {
      "k": "p",
      "t": "Các phân tích động gia tăng đó chạy trên bộ giải động lực phi tuyến riêng của Stabileo, với phân tích nhân tử dạng băng và cập nhật Woodbury, nên nó được kiểm tra với một bộ giải độc lập, OpenSeesPy 3.8.0. Kết quả khớp ở 47 trong 48 trường hợp đối chứng. Một sai khác trong bộ kiểm chứng thường có nghĩa là có lỗi trong mã đang được kiểm chứng. Lần này thì không: nguyên nhân nằm ở chính OpenSees. IMKBilin::revertToLastCommit() không khôi phục độ cứng tiếp tuyến của nó, và tỷ số chuyển vị lệch tầng lớn nhất ở tầng bốn của một khung đối chứng nhảy từ 7,72 % lên 10,03 %. Chúng tôi đã viết nó thành một báo cáo lỗi cho OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Báo cáo lỗi IMKBilin trong OpenSees 3.8.0",
      "t": "Lỗi này, cách tái hiện và các khung A/B làm lộ ra nó:"
    },
    {
      "k": "p",
      "t": "Bài 03 đặt câu hỏi về một giới hạn mà các mô hình khung coi là hiển nhiên: nền cứng. Dưới rung động có năng lượng bị chặn, cho nền trở nên cứng là một giới hạn kỳ dị. Năng lượng cần để đạt một chuyển vị nhảy lên ít nhất bằng một tỷ số khối lượng, và cơ cấu sụp đổ dự đoán có thể đảo ngược."
    },
    {
      "k": "h",
      "t": "Lần chảy dẻo đầu tiên khởi động đồng hồ sụp đổ"
    },
    {
      "k": "p",
      "t": "Trọng lực làm khung yếu đi khi nó càng nghiêng: hiệu ứng P-Δ. Bài 01 rút gọn bài toán về một bộ dao động đàn dẻo bị trọng lực làm mất ổn định và rung nó bằng nhiễu trắng yếu. Mỗi lần vượt qua giới hạn chảy để lại một độ lệch dẻo mà trọng lực giữ lại, nên vị trí cân bằng dịch đi và lần dao động sau bắt đầu từ xa hơn: một cơ chế bánh cóc. Bài báo chứng minh rằng, chừng nào tăng bền còn dưới tỷ số độ cứng trọng lực (α < θ), thời gian trung bình đến lần chảy dẻo đầu tiên, đến lúc vào vùng mất kiểm soát và đến chuyển vị sụp đổ có chung một số mũ Freidlin–Wentzell, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "Trên thang mũ chi phối các sự kiện hiếm, đạt tới lần chảy dẻo đầu tiên tốn kém ngang với đạt tới sụp đổ."
    },
    {
      "k": "p",
      "t": "Mọi con đường tất định đến sụp đổ đều tốn kém hơn một cách chặt chẽ, ít nhất gấp năm lần tại θ = 0,2 khi không có tăng bền. Và khi tăng bền động học đạt tới tỷ số độ cứng trọng lực, hàm tốc độ nhảy bậc: một chuyển pha, với quy luật tỷ lệ riêng."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Hình hai phần từ Bài 01: một biểu đồ lực–chuyển vị P-Δ song tuyến tính mềm đi sau khi chảy dẻo, và một lịch sử thời gian trong đó chuyển vị và bộ nhớ dẻo tăng từng bậc từ lần chảy dẻo đầu tiên đến sụp đổ.",
      "caption": "Bài 01. (a) Trễ P-Δ song tuyến tính: sau giới hạn chảy, lực phục hồi mềm đi về phía mất kiểm soát do trọng lực, và mỗi lần dao động dẻo làm dịch nhánh đàn hồi và vị trí cân bằng của nó. (b) Một quỹ đạo mẫu dưới nhiễu yếu: lần chảy dẻo đầu tiên, vào vùng mất kiểm soát và sụp đổ, với bộ nhớ dẻo tăng từng nấc như bánh cóc."
    },
    {
      "k": "p",
      "t": "Cùng bài báo đó chỉ ra rằng trong khung kép hai tầng, một con số phân bố lại duy nhất quyết định cơ cấu nào trong hai cơ cấu sụp đổ xảy ra. Bài 09 biến số mũ thành xác suất: một cận không tiệm cận cho xác suất sụp đổ trên một rào năng lượng tất định, xây dựng từ các độ đo Gauss của Mathlib."
    },
    {
      "k": "p",
      "t": "Bài 14 nói về một sự kiện hiếm khác: một dầm tựa trên các đệm cách nhau bởi các khe ngẫu nhiên. Dầm mất ổn định ở một tải trọng do khe dài nhất của nó quyết định, sau khi mỗi khe được hiệu chỉnh theo độ mềm của các khe lân cận. Chứng minh đi qua các ma trận truyền đối ngẫu 4×4 và một phép truy hồi Riccati ma trận, và chiều dài mất ổn định đã quy tâm tuân theo luật giá trị cực trị Gumbel bị dịch đi bởi độ mềm đó."
    },
    {
      "k": "h",
      "t": "Khi “thiên về an toàn” lại đi sai hướng: ma sát, đất, lắc và gối cách chấn"
    },
    {
      "k": "p",
      "t": "Trở lại với trụ đá. Bài 10 và 11 nghiên cứu phân tích giới hạn ma sát không liên kết, loại chi phối khối xây ghép khô, đất và đá. Trên trụ hai khối, cận dưới lồi chuẩn giảm ít nhất 0,3685 đúng tại chỗ ma sát đạt 1/√2, dù ma sát lớn hơn chỉ có thể làm trụ khỏe hơn. Nguyên nhân là một tiếp xúc không chịu tải cho phép trượt tách mà không tốn gì. Một điều kiện dấu cục bộ loại bỏ nó, và các chứng chỉ hữu tỷ chính xác cho cận dưới từ đầu đến cuối."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Hình hai phần từ Bài 10: một trụ gồm hai khối đá chịu tải ngang, và một đồ thị tải trọng sụp đổ theo ma sát trong đó cận dưới chuẩn giảm đột ngột tại hệ số ma sát 1/√2.",
      "caption": "Bài 10. (a) Trụ có tường chống hai khối. (b) Hệ số tải trọng sụp đổ theo ma sát: cận đã sửa bám theo giá trị chính xác, cận lồi cơ bản giảm gián đoạn tại μ = 1/√2, và cận liên kết vượt quá vào vùng không an toàn. Các điểm xanh là chứng chỉ hữu tỷ chính xác được kiểm tra trong Lean."
    },
    {
      "k": "p",
      "t": "Với đất và đá, phép giảm của Davis năm 1968 hóa ra không an toàn trên cả một dải góc giãn nở. Trên một tổ hợp khối có thể tái lập, nó đánh giá cao tải trọng sụp đổ thật 9,1 % và 16,24 % ở hai góc trong số đó, trong khi dẻo liên kết đánh giá cao 24,3 %."
    },
    {
      "k": "quote",
      "t": "“Thiên về an toàn” là một khẳng định có phạm vi. Các bài báo này tìm ra phạm vi đó kết thúc ở đâu."
    },
    {
      "k": "p",
      "t": "Bài 06 và 07 tìm năng lượng chuyển động nền nhỏ nhất, đo bằng cường độ Arias, làm lật một khối lắc mảnh hoặc đẩy một gối cách chấn con lắc ma sát đến một chuyển vị cho trước, trên mọi kích động có thể. Với khối, cận dưới đúng bằng 2 theo đơn vị chuẩn hóa với hệ số phục hồi 0 < r ≤ 1/2, đạt được gần đúng bằng lật trong thời gian hữu hạn, và một va chạm duy nhất cho kết quả tốt hơn với mọi r trên 1/2: một chuyển pha."
    },
    {
      "k": "p",
      "t": "Với gối cách chấn, số lần đổi chiều tối ưu tăng qua một chuỗi vô hạn chuyển pha bậc một khi ma sát giảm. Đẩy đơn điệu là tối ưu trên μ = 0,37315…, và khi ma sát chuẩn hóa tiến về không, giá trị nhỏ nhất tiến tới 16μ/π, gấp đôi dự đoán tuyến tính tương đương (Den Hartog). Bài 05 phát biểu quy luật tổng quát: trong giới hạn tiêu tán yếu, tuyến tính hóa tương đương đánh giá sai năng lượng cần cho phá hoại đúng một hệ số 2/(α + 1) với các bộ cản có số mũ vận tốc α. Nó thiên về an toàn với ma sát Coulomb và bộ cản chất lỏng dưới tuyến tính, chính xác chỉ với cản nhớt tuyến tính, và không an toàn với lực cản trên tuyến tính."
    },
    {
      "k": "h",
      "t": "Hai tòa nhà cạnh nhau, và cái giá của việc không có cảnh báo"
    },
    {
      "k": "p",
      "t": "Đây là nơi hai hướng khớp vào nhau. Bài 17 hỏi hai bộ dao động tuyến tính có thể chuyển động cách xa nhau bao nhiêu dưới một phổ phản ứng, câu hỏi đằng sau các điều khoản giãn cách tòa nhà của ASCE 7-22 §12.12.2 và EN 1998-1 §4.4.2.7. Đây là một bài toán độ đo cực tiểu trên các độ đo Radon, được giải chính xác. Trong giới hạn đường bao biến đổi chậm, nó có dạng đóng trong hai chế độ, với một điểm tường minh nơi quy tắc SRSS bị vượt, và cực trị bán kính bằng nhau bằng √2 lần quy tắc hiệu phổ giới hạn."
    },
    {
      "k": "p",
      "t": "Bài 19 đưa bất đối xứng chảy dẻo vào cùng cặp đó. Hai tòa nhà tuyến tính giống hệt nhau không bao giờ va đập, và Bài 17 cho một vùng an toàn cho SRSS khi chúng khác nhau; bất đối xứng chảy dẻo phá hủy sự triệt tiêu đó. Bài báo chứng minh năm định lý chính xác và kiểm tra chúng với bốn mô hình trễ: một cận toán tử play phổ quát đúng với 0 vi phạm trong 2.384 cặp bản ghi–cấu hình, và 0 trong 1.043 ở một nghiên cứu thứ hai. Với một tòa đàn hồi và tòa kia được thiết kế với hệ số giảm cường độ 6, cả hai có chu kỳ 1,0 s, SRSS của các đỉnh đạt được bị vượt ở 55,7 % đến 63,1 % số bản ghi, tùy mô hình. DDC tuyến tính tương đương luôn nằm dưới SRSS, và 1.341 lịch sử OpenSeesPy xác nhận xu hướng đó."
    },
    {
      "k": "quote",
      "t": "Lý thuyết tuyến tính nói cặp song sinh chuyển động đồng bộ. Cho một trong hai chảy dẻo, và quy tắc giãn cách bị vượt ở phần lớn các bản ghi."
    },
    {
      "k": "p",
      "t": "Bài 16 định giá chính sự cảnh báo: một gối cách chấn có hành trình giới hạn phải trả giá bao nhiêu khi thấy chuyển động nền muộn. Có một hành trình ngưỡng sắc nét mà dưới đó nỗ lực điều khiển trong trường hợp xấu nhất bùng nổ như 1/δ. Trên dải xung liên tục của bài báo, hằng số đúng bằng v²/4, gấp đôi giá trị cho hai xung cực trị. Không có xem trước và với hành trình 0,25 m, một chứng chỉ hữu tỷ chính xác cho thấy chi phí cao hơn ít nhất 19,80 % so với cặp cực trị quán tính thuần túy. Trên 83 bản ghi chuyển động nền được tách riêng khỏi thiết kế, xem trước 2 giây giảm tỷ số nỗ lực từ khoảng 8,6 xuống khoảng 1,5; con số sau cùng đó là kết quả số và có điều kiện, không phải định lý."
    },
    {
      "k": "h",
      "t": "Máy tính kiểm tra chứng minh: lưới, giàn, cáp và cảm biến"
    },
    {
      "k": "p",
      "t": "Bài 08 không yêu cầu ai tin bộ giải phần tử hữu hạn. Một bộ giải không được tin cậy cho bài toán đàn hồi tứ diện bậc hai 3D dựng các ứng suất cân bằng trên các phép chia Alfeld, với mọi phần dư cân bằng đúng bằng không trên tập số hữu tỷ, và một bộ kiểm tra đã chứng minh trong Lean 4 chấp nhận hoặc bác bỏ chúng. Bộ kiểm tra phát lại tới 50.400 tứ diện con (245.889 bậc tự do) trong 33,9 s, và ở góc Fichera, việc làm mịn thích nghi đã hạ cận sai số tương đối được chứng nhận từ 51,39 % xuống 21,38 %."
    },
    {
      "k": "p",
      "t": "Bài 12 giải quyết giàn có trọng lượng nhỏ nhất khi kể đến mất ổn định Euler. Lối tắt hiển nhiên, co giãn lại lời giải Michell dẻo, cho các thiết kế nặng hơn tới 39,7 % so với các thiết kế khả thi đã được chứng nhận. Tính tối ưu toàn cục được chứng nhận bằng các cây Positivstellensatz phân nhánh, và trong giàn đàn hồi, điểm tối ưu nằm trên một nhánh suy biến tách rời khỏi phần trong của không gian thiết kế."
    },
    {
      "k": "p",
      "t": "Bài 13 kiểm tra tính siêu ổn định Connelly của tensegrity bằng số học hữu tỷ chính xác, với các cận bật ngược cho một cặp cáp bị chùng. Bài 15 hỏi các phép đo dao động có thể chứng nhận điều gì. Với một tòa nhà chịu cắt đàn hồi–dẻo lý tưởng, một tập đầy đủ các tần số riêng không xác định được tải trọng sụp đổ dẻo, và bài báo chặn chính xác sự mơ hồ đó. Dữ liệu dạng dao động đầy đủ đo ở tầng một và tầng trên cùng xác định mọi tỷ số độ cứng và khối lượng sai khác một tỷ lệ, không cần giả định trước về khối lượng. Các dãy cảm biến liền nhau ở chân hoặc ở mái có các ngưỡng chính xác, tính theo số tầng được gắn thiết bị, tại đó việc tái tạo độ cứng chuyển từ khả thi sang bất khả, khi biết khối lượng: khối lượng các tầng có thiết bị và tổng khối lượng phía trên dãy với dãy ở chân, khối lượng các tầng mái có thiết bị với dãy ở mái. Với hai dạng dao động đo được và khối lượng đã biết, tải trọng sụp đổ có thể được chứng nhận theo một điều kiện đã nêu ngay cả khi không khôi phục được độ cứng các tầng trên. Một số trường hợp được giải quyết bằng chứng minh khoảng Krawczyk tính tới 55 chữ số."
    },
    {
      "k": "p",
      "t": "Bài 02 hỏi khi nào giới hạn cứng–dẻo động giao hoán với cực tiểu hóa năng lượng trong một thanh chịu cắt có cản. Bài báo tìm thấy một điểm tam tới hạn gần α = 0,3873 và một khe bức xạ phá vỡ tính giao hoán, được chứng minh cho một mô hình tiếp xúc dừng rút gọn; kết quả phương trình đạo hàm riêng liên tục tương ứng vẫn còn bỏ ngỏ. Bài 18, về các cận dưới năng lượng cho chảy dẻo hai trục và xoắn sàn cứng, là một bản tiền ấn phẩm đang làm ở giai đoạn đầu: nó chưa qua đợt thẩm định mù nội bộ của chúng tôi, và các kết quả nên được đọc như một bản nháp."
    },
    {
      "k": "h",
      "t": "Hai hướng, nhìn qua"
    },
    {
      "k": "p",
      "t": "Hướng 1 phát biểu định lý và chứng minh chúng, bằng công cụ của giải tích ứng dụng: độ lệch lớn, điều khiển minimax, đối ngẫu độ đo Radon, ma trận truyền đối ngẫu và lý thuyết phổ ngược. Các mệnh đề hữu hạn chiều được chọn, cố định trong thư viện Lean của từng bài (đại số, ma trận, bất đẳng thức năng lượng và các chứng cứ hữu tỷ), được chứng minh lại trong Lean 4, nên máy tính kiểm tra từng bước của chúng. Các con số không có dạng đóng được bao bằng số học khoảng với làm tròn có hướng, hoặc được tính chính xác bằng số học hữu tỷ. Phần lớn nhắm tới các tạp chí SIAM (SIAP, SICON), JMPS, CMAME và Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Hướng 2 xuất phát từ một kết cấu và một quy tắc mà kỹ sư sử dụng. Các mô hình là phi tuyến: khớp dẻo, tiếp xúc, ma sát khô, lắc, dòng chảy không liên kết. Các chuyển động nền là bản ghi thực, không phải tổng hợp: Bài 04 và 19 dùng 149 bản ghi từ 21 trận động đất trong giai đoạn 1999 đến 2023, và cả hai được kiểm tra với OpenSeesPy 3.8.0, trong khi Bài 10 và 11 dựa trên các chứng chỉ hữu tỷ chính xác và chứng cứ sụp đổ. Các quy tắc được thử được nêu tên theo từng điều khoản (ASCE 7-22, Eurocode 8, SRSS, DDC của Kasai, tuyến tính hóa tương đương, phép giảm của Davis), và khi một quy tắc thất bại, bài báo nói ở đâu và bao nhiêu. Phần lớn nhắm tới Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics và Engineering Structures."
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
      "k": "table",
      "caption": "Hướng 1: toán ứng dụng, điều khiển tối ưu và kiểm chứng hình thức. Mỗi DOI mở được tại doi.org.",
      "head": [
        "Bài",
        "Câu hỏi",
        "Tạp chí mục tiêu",
        "DOI"
      ],
      "rows": [
        [
          "01",
          "Khi nào một bộ dao động đàn dẻo chịu trọng lực sụp đổ dưới rung động ngẫu nhiên yếu?",
          "JMPS / SIAP",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Việc cực tiểu hóa năng lượng kích thích có giao hoán với giới hạn dẻo cứng trong thanh cắt có cản không?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876314"
        ],
        [
          "08",
          "Có thể chứng nhận chính xác cận sai số của phần tử hữu hạn 3D bằng một bộ kiểm tra đã được máy kiểm chứng không?",
          "CMAME",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Có thể chứng minh gì về xác suất sụp đổ vượt trên một rào năng lượng tất định?",
          "Structural Safety",
          "10.5281/zenodo.24876348"
        ],
        [
          "12",
          "Giàn có trọng lượng tối thiểu khi xét oằn Euler có tối ưu toàn cục không, và có thể chứng nhận điều đó không?",
          "SMO",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Một tensegrity có siêu ổn định không, và một cặp cáp bị chùng có thể bật ngược xa đến đâu?",
          "IJSS / JSV",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Một cấu kiện trên các gối đặt cách nhau ngẫu nhiên bị oằn như thế nào?",
          "SIAP",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Một phổ dao động đầy đủ có thể chứng nhận gì về khả năng chịu tải tĩnh?",
          "SIAP",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Một gối cách chấn có hành trình giới hạn phải trả giá bao nhiêu khi không biết trước động đất?",
          "SICON",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Hai tòa nhà tuyến tính có thể dịch chuyển xa nhau đến mức nào dưới cùng một phổ phản ứng?",
          "SIAP",
          "10.5281/zenodo.24876375"
        ]
      ]
    },
    {
      "k": "table",
      "caption": "Hướng 2: kỹ thuật kết cấu, động đất và địa kỹ thuật, cùng kho lưu trữ đầy đủ của bản phát hành v8.3.0. Mỗi DOI mở được tại doi.org.",
      "head": [
        "Bài",
        "Câu hỏi",
        "Tạp chí mục tiêu",
        "DOI"
      ],
      "rows": [
        [
          "03",
          "Giới hạn độ cứng từ đàn hồi sang cứng tuyệt đối có chính quy không khi năng lượng rung bị chặn?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Một đường bao lực cắt có thể ngăn sự tập trung sụp đổ ở các tầng trên trong khung thép chịu mô men không?",
          "EESD / Engineering Structures",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Khi nào tuyến tính hóa tương đương đánh giá sai năng lượng động đất cần để gây phá hoại?",
          "EESD / Earthquake Spectra",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Cường độ Arias nhỏ nhất làm lật một khối lắc là bao nhiêu?",
          "EESD / PRSA",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Cường độ Arias nhỏ nhất đẩy một gối con lắc ma sát đến một chuyển vị cho trước là bao nhiêu?",
          "EESD / SIAP",
          "10.5281/zenodo.24876341"
        ],
        [
          "10",
          "Vì sao cận dưới an toàn của khối xây mạch khô giảm khi ma sát tăng, và khắc phục thế nào?",
          "IJSS / CMAME",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Khi nào phép giảm liên kết của Davis cho đất và đá không an toàn?",
          "Computers and Geotechnics",
          "10.5281/zenodo.24876355"
        ],
        [
          "18",
          "Cận dưới năng lượng cho chảy dẻo hai trục và xoắn sàn cứng (bản tiền ấn phẩm đang hoàn thiện)",
          "Engineering Structures",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Sự bất đối xứng chảy dẻo có phá vỡ các quy tắc khoảng cách cho các tòa nhà liền kề không?",
          "EESD",
          "10.5281/zenodo.24876385"
        ],
        [
          "Kho lưu trữ đầy đủ",
          "Toàn bộ ảnh chụp công khai: bản thảo và mã nguồn, thư viện Lean và các tập lệnh kiểm chứng",
          "—",
          "10.5281/zenodo.24876554"
        ]
      ]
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
        "Bộ giải động lực phi tuyến của Bài 04 là một bộ giải nghiên cứu được phát triển trong pull request #2740; ứng dụng thiết kế không chạy các phân tích đó.",
        "Bài 18 là bản tiền ấn phẩm đang hoàn thiện, và các tạp chí mục tiêu chỉ là mục tiêu."
      ]
    },
    {
      "k": "h",
      "t": "Đọc, kiểm chứng và chạy ở đâu"
    },
    {
      "k": "p",
      "t": "Mỗi bài báo có bản ghi Zenodo riêng với bản thảo, phụ lục nếu có, một kho lưu trữ sản phẩm và các tổng kiểm SHA-256. Kho lưu trữ đầy đủ là toàn bộ ảnh chụp công khai: bản thảo và mã nguồn, thư viện Lean và các tập lệnh kiểm chứng. Kho mã Stabileo trên GitHub lưu một bản sao của bản phát hành trong research/papers, không có các tệp nội bộ riêng tư. Trên stabileo.com/research, 19 bài báo có mục riêng, “Nghiên cứu gốc của Stabileo”, với DOI Zenodo và bộ lọc theo hướng. Ở đó chúng được liệt kê là “Đề xuất”: được trích dẫn, và chưa bài nào là một trang có thể chạy."
    },
    {
      "k": "p",
      "t": "Chúng tôi chưa đăng bản thảo lên arXiv hay một máy chủ tiền ấn phẩm khác, nên để xác lập thời điểm chúng tồn tại, chúng tôi đã công bố bản phát hành trên Zenodo và ghi các giá trị băm mật mã lên Bitcoin. Danh sách DOI, ZENODO_DOIS.json, và một bản kê băm toàn bộ 1.244 tệp đã công bố bằng SHA-256 được đóng dấu thời gian bằng OpenTimestamps, gửi tới bốn lịch công khai độc lập. Cả hai bằng chứng nay đã được xác nhận trên Bitcoin, trong các khối 978935, 978939 và 978951: bất kỳ ai cũng có thể kiểm tra rằng chính xác các tệp đó đã tồn tại chậm nhất vào thời điểm các khối ấy."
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
      "caption": "stabileo.com/research, nơi 19 bài báo có mục riêng."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Cách Stabileo Research kiểm tra các bài báo mà nó chạy, và các bài kiểm thử của chính mình:"
    }
  ]
};

export default body;
