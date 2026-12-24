import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Mã nguồn mở làm việc cùng các phần mềm bạn đang dùng",
  "excerpt": "Stabileo giờ đã mở được mô hình từ SAP2000, ETABS, STAAD.Pro, Revit, Tekla và IDEA StatiCa và gửi trả lại, qua tệp hoặc trực tiếp. Vì sao một phần mềm mã nguồn mở phải trò chuyện được với phần mềm thương mại, và điều đó thay đổi gì cho một văn phòng thiết kế.",
  "blocks": [
    {
      "k": "p",
      "t": "Một văn phòng kết cấu hiếm khi làm việc với chỉ một phần mềm. Công trình được mô hình hóa trong một phần mềm, liên kết được thiết kế trong phần mềm khác, bản vẽ ra từ phần mềm thứ ba, và người thẩm tra thường kiểm lại bằng phần mềm thứ tư. Một công cụ mới không trò chuyện được với các phần mềm còn lại sẽ thêm một bản sao mô hình phải cập nhật bằng tay, và lỗi lọt vào chính từ bản sao đó."
    },
    {
      "k": "p",
      "t": "Vì vậy Stabileo, miễn phí và mã nguồn mở, giờ đã trao đổi mô hình với các phần mềm mà văn phòng dùng hằng ngày: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures và IDEA StatiCa, cùng SAF và IFC cho phần còn lại. Một mô hình đi vào, được giải và kiểm tra trong Stabileo, rồi quay lại kèm tiết diện và nội lực đầu thanh."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, bảng Dự án, với một nhà xưởng thép đã giải trong khung nhìn 3D. Thẻ Kết nối, liệt kê STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures và IDEA StatiCa, với các nút để mở mô hình từ phần mềm khác, xuất mô hình cho phần mềm khác, kết nối trực tiếp và lấy ý kiến thứ hai.",
      "caption": "Thẻ Kết nối trong PRO › Dự án: qua tệp, trực tiếp, hoặc làm ý kiến thứ hai cho kết quả."
    },
    {
      "k": "h",
      "t": "Mở và kết nối"
    },
    {
      "k": "p",
      "t": "Vì Stabileo là mã nguồn mở, ai cũng đọc được bộ giải tính gì và tính thế nào: tất cả nằm trong mã và trong các bài kiểm thử. Kết nối nó với các phần mềm đóng là điều khiến việc đó hữu ích trong công việc hằng ngày. Văn phòng không phải chuyển toàn bộ cách làm sang một phần mềm mới để có một phép tính thứ hai đọc được từng dòng."
    },
    {
      "k": "h",
      "t": "Ý kiến thứ hai trên cùng một mô hình"
    },
    {
      "k": "p",
      "t": "Cách dùng trực tiếp nhất là ý kiến thứ hai. Một mô hình từ SAP2000 hoặc ETABS được giải lại trong Stabileo, và phản lực, chuyển vị, nội lực, chu kỳ và chuyển vị lệch tầng được so sánh từng dòng với kết quả của chính phần mềm đó. Mọi tệp xuất SAP2000 công khai và nhất quán mà chúng tôi thử đều khớp trong 0,3 %. Ở chỗ hai bên khác nhau, dòng đó dẫn tới nút hoặc thanh."
    },
    {
      "k": "table",
      "caption": "Kiểm tra với dữ liệu thật",
      "head": [
        "Nội dung",
        "Giá trị"
      ],
      "rows": [
        [
          "Các ví dụ STAAD.Pro do Bentley công bố, đã kiểm tra",
          "7"
        ],
        [
          "Chênh lệch phản lực lớn nhất trong các ví dụ đó (%)",
          "1"
        ],
        [
          "Chênh lệch lớn nhất trên các tệp xuất SAP2000 công khai và nhất quán (%)",
          "0,3"
        ],
        [
          "Ý kiến thứ hai được xem là khớp đến (%)",
          "2"
        ],
        [
          "Ý kiến thứ hai được xem là gần đến (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Qua tệp hoặc trực tiếp"
    },
    {
      "k": "p",
      "t": "Mọi lần trao đổi đều đi qua một mô hình theo đơn vị SI, và những gì không thể chuyển sang được liệt kê trước khi thay thế bất cứ thứ gì. Với Stabileo Connect, một chương trình Windows nhỏ chạy cạnh các phần mềm của bạn, kết nối là trực tiếp: mỗi lần cập nhật chỉ mang về những thay đổi bạn chấp nhận, trong một bước hoàn tác."
    },
    {
      "k": "p",
      "t": "Các tích hợp đang ở giai đoạn beta và miễn phí trong lúc chúng tôi kiểm tra từng tích hợp với phần mềm thật."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Tất cả phần mềm, cách mỗi kết nối hoạt động và những gì dự kiến:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Cách chúng tôi kiểm tra kết quả của bộ giải:"
    }
  ]
};

export default body;
