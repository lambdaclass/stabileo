import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "Các lò xo nút phải khớp với độ cứng nền, thiết lập nhổ lên và liên kết ngang của từng tấm. Hãy xem lại các tấm và áp dụng lại thiết lập móng của chúng.",
  "foundation.mixedSoilSelection": "Một vỏ riêng lẻ và một tấm lò xo nguyên vẹn dùng chung một nút móng. Hãy tách các gán của chúng hoặc chọn các tấm nguyên vẹn tương thích.",
  "diag.model.flangeTwice": "Dầm tiết diện chữ T dưới sàn cũng được mô hình hóa: cánh bị tính hai lần trong độ cứng của dầm. Hãy mô hình bụng là hình chữ nhật và sàn là vỏ; cánh được xét trong thiết kế từ Dữ liệu thiết kế.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "Tiết diện chữ T và sàn được mô hình hóa: cánh bị tính hai lần",
  "pro.plates.diag.looseCorner": "Tấm có nút không nối với gì khác (không có thanh, gối tựa hay tấm khác): không có tải nào được truyền tại đó",
  "plates.meshedAtAnalysisKept": "{n} tấm được chia lưới trước khi phân tích ({cells} phần tử); {kept} tấm còn lại giữ lưới của chúng.",
  "svc.engine.conflictingConstraints": "Bậc tự do {dof} (nút {node}) bị ràng buộc bởi {n} ràng buộc; chỉ ràng buộc cuối cùng có hiệu lực",
  "diag.detail.nodes": "nút",
  "diag.detail.cases": "trường hợp",
  "diag.detail.computed": "tính toán",
  "diag.detail.limit": "giới hạn",
  "diag.detail.ratio": "tỷ số",
  "diag.detail.value": "giá trị",
  "diag.detail.dofIndices": "bậc tự do",
  "diag.detail.n": "số lượng",
  "diag.detail.add": "cần thêm",
  "diag.detail.change": "cần thay đổi",
  "diag.detail.remove": "cần xóa",
  "plates.analysisStale": "Các tấm này được giải trên lưới đã lỗi thời: {names}. Lưới vẫn hợp lệ, nhưng không theo các thay đổi mới nhất của mô hình; hãy chia lưới lại hoặc bật «Chia lưới trước khi phân tích» để lưới được cập nhật.",
  "xls.err.duplicatePhysicalColumn": "Cột thực tế {k} xuất hiện nhiều hơn một lần.",
  "xls.err.duplicateLoadSheet": "Chỉ cho phép một trang tính tên {sheet}.",
  "plates.diag.looseCorner": "Tấm có nút không nối với gì khác (không có thanh, gối tựa hay tấm khác): không có tải nào được truyền tại đó",
};

export default messages;
