import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Không thể kiểm tra nút. Hãy xác minh tiết diện và lực dọc của các cột được liệt kê.",
  "seisDes.issue.reinforcementUnassessed": "Không thể kiểm tra thanh chính khi không có tiết diện và cốt thép của nó. Hãy xem lại cấu tạo kháng chấn.",
  "seisDes.issue.confinementUnassessed": "Chưa xác minh được việc bó. Hãy kiểm tra lực dọc đã ghi nhận và bố trí cốt đai trước khi cấu tạo cột này.",
  "detailing.cutoff.unverified": "Dầm {element}, x = {x} m. Khả năng chịu cắt cục bộ và cốt thép không đảm bảo rằng thanh thép có thể kết thúc tại đây.",
  "detailing.schedule.beforeSplice": "{length} m trước mối nối",
  "detailing.schedule.spliceNote": "Ký hiệu {mark} ({length} m) dài hơn thanh thép nguyên {stock} m và cần một mối nối.",
  "project.adoptedReinforcementIgnored": "Bản dựng này bỏ qua cốt thép đã chọn lưu trong dự án và dùng cốt thép thiết kế.",
  "wall.curtainCover": "Tường không thể chứa các thanh thép giao nhau với lớp bảo vệ đã chỉ định. Hãy xem lại chiều dày, lớp bảo vệ, cỡ thanh và số lớp.",
  "wall.boundaryBarCount": "Hãy nhập số nguyên thanh thép biên, từ không trở lên, tại mỗi đầu tường.",
  "wall.boundaryOverlap": "Các thanh thép biên ở hai đầu tường chồng lên nhau. Hãy dùng ít thanh biên hơn hoặc nhỏ hơn, hoặc kiểm tra chiều dài tường.",
  "wall.tensionAtOpenings": "Kéo trong tường tại lỗ mở cần tiết diện thực và cốt thép liên tục đi qua tiết diện đó.",
  "wall.tensionRequiresBarLayout": "Kéo và uốn đồng thời cần bố trí cốt thép đứng.",
  "wall.tensionShearEdition": "Thiết kế tường không thể kiểm tra kéo và cắt đồng thời cho phiên bản {edition}.",
};

export default messages;
