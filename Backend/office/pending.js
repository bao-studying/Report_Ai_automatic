// Đoán task đã làm xong từ commit trên nhánh của vai, để tự chuyển sang "Chờ tích hợp".
const { ROLES } = require('./rules');

const plain = (text) =>
  String(text).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();

// Khớp khi dòng đầu của commit chứa tên task, hoặc ghi "task N" / "việc N".
function matchesTask(title, message) {
  const line = String(message).split('\n')[0];
  if (/^merge /i.test(line)) return false;
  const text = ` ${plain(line)} `;
  const [, number, rest] = /^\s*(?:(\d+)\s*[.):-])?\s*(.*)$/s.exec(title);
  if (number && new RegExp(` (task|viec) 0*${Number(number)} `).test(text)) return true;
  const name = plain(rest.replace(/\([^)]*\)/g, ''));
  return name.length >= 8 && text.includes(` ${name} `);
}

function readyTasks(tasks, commits) {
  return tasks.filter((task) => {
    if (task.status !== 'To do' && task.status !== 'Doing') return false;
    const branch = ROLES.find((r) => r.category && r.category === task.category)?.branch;
    // Task từng bị trả về (có Phản hồi) thì chỉ tính commit mới hơn lần sửa task gần nhất.
    const since = task.feedback ? Date.parse(task.edited) : 0;
    return commits.some((c) => c.branch === branch && matchesTask(task.title, c.message) && !(Date.parse(c.date) <= since));
  });
}

module.exports = { matchesTask, readyTasks };
