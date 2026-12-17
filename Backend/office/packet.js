// Phiếu giao việc để dán vào chat Claude. Viết bằng mẫu cố định, không tốn lượt AI.
const { ROLES, unmetDeps } = require('./rules');

const COORDINATOR_MODES = {
  chia: 'CHIA TASK: tạo task theo hạng mục từ Brief, Phạm vi MVP và Tổng quan game. Mỗi task làm được trong 1 chat, có tiêu chí hoàn thành kiểm tra được. Cho tôi duyệt trước khi tạo.',
  'tich-hop': 'TÍCH HỢP: gộp các nhánh của task "Chờ tích hợp" vào main theo thứ tự phụ thuộc, kiểm tra bằng Godot (mở dự án, xuất thử web). Chạy được thì đẩy main và chuyển Done. Xung đột hoặc lỗi thì không tự đoán: ghi Danh sách lỗi, đưa task về "Cần sửa" kèm Phản hồi.',
  'bao-cao': 'BÁO CÁO: tóm tắt task theo trạng thái và hạng mục, tiến độ so với Phạm vi MVP, lỗi mở, quyết định mới, rủi ro, 3 task nên làm tiếp.',
};

const HEADER = (repo) =>
  `Dự án "Thám vụ tử án". Đọc trang Notion "Hướng dẫn cho Claude" và làm theo. Repo GitHub: ${repo}.`;

function rolePacket(roleId, task, tasks, { repo, note, brief } = {}) {
  const role = ROLES.find((r) => r.id === roleId);
  const lines = [
    HEADER(repo),
    `Vai của bạn: ${role.name}. Chỉ sửa: ${role.dirs}. Làm trên nhánh ${role.branch}, không đẩy lên main.`,
    '',
    `TASK: ${task.title} (${task.status})`,
  ];
  if (task.url) lines.push(`Link: ${task.url}`);
  if (task.area) lines.push(`Hạng mục: ${task.area}. Trên bảng task, vai nhận việc ghi ở cột "Vai".`);
  if (task.readMore) lines.push(`Đọc thêm: ${task.readMore}`);
  const waiting = unmetDeps(task, tasks);
  if (waiting.length) {
    lines.push(`CHÚ Ý: phụ thuộc chưa Done: ${waiting.map((t) => t.title).join(', ')}. Chuyển task sang Blocked.`);
  }
  if (brief) lines.push(`Dặn dò cho vai này: ${brief}`);
  if (task.feedback) lines.push(`Phản hồi cần sửa: ${task.feedback}`);
  if (task.content) lines.push('', 'Mô tả:', task.content);
  if (note) lines.push('', 'Ghi chú của thực tập sinh (cần kiểm lại):', note);
  const name = task.title.replace(/^\s*\d+\s*[.):-]\s*/, '').replace(/\s*\([^)]*\)/g, '');
  lines.push('', `Commit khi làm xong: "feat: ${name}" (văn phòng dựa vào tên này để biết task đã chờ tích hợp; làm dở thì đừng ghi tên task vào commit).`);
  lines.push('', 'Xong thì: đẩy nhánh, điền Kết quả (đã làm gì, file nào, cách test), ghi Nhánh, chuyển "Chờ tích hợp".');
  return lines.join('\n');
}

function coordinatorPacket(mode, { repo, brief }) {
  const extra = brief ? `\nDặn dò cho vai này: ${brief}` : '';
  return `${HEADER(repo)}\nVai của bạn: ĐIỀU PHỐI. Chế độ ${COORDINATOR_MODES[mode]}${extra}`;
}

module.exports = { COORDINATOR_MODES, rolePacket, coordinatorPacket };
