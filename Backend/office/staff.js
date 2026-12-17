// Hồ sơ nhân viên: vai nào ứng với tài khoản Claude nào. Không lưu mật khẩu hay token.
const { ROLES } = require('./rules');

const FIELDS = { name: 40, account: 120, note: 1000, brief: 1000 };

/** Chỉ giữ các ô đã biết, cắt theo độ dài tối đa. */
function cleanProfile(input = {}) {
  return Object.fromEntries(Object.entries(FIELDS).map(([key, max]) => [key, String(input[key] ?? '').trim().slice(0, max)]));
}

function parseStaff(text) {
  let saved = {};
  try {
    saved = JSON.parse(text || '{}') ?? {};
  } catch {
    // dữ liệu hỏng thì coi như chưa có hồ sơ
  }
  return Object.fromEntries(ROLES.map((r) => [r.id, cleanProfile(saved[r.id])]));
}

module.exports = { cleanProfile, parseStaff };
