// "Ghi nhớ đăng nhập": mã có hạn dùng thay mật khẩu, để trình duyệt không phải lưu mật khẩu.
// Khóa ký gồm mật khẩu đã băm, nên đổi mật khẩu là mọi mã cũ hết hiệu lực.
const crypto = require("crypto");

const PREFIX = "rm1.";
const TTL_MS = 30 * 24 * 3600000;

const sign = (account, expires) =>
  crypto
    .createHmac("sha256", `${account.passwordHash}|${process.env.CONFIG_SECRET || ""}`)
    .update(`${account.email}|${expires}`)
    .digest("base64url");

function issueToken(account, now = Date.now()) {
  const expires = now + TTL_MS;
  return `${PREFIX}${expires}.${sign(account, expires)}`;
}

const isToken = (value) => /^rm1\.\d+\.[\w-]{43}$/.test(value);

function verifyToken(account, token, now = Date.now()) {
  const [, expires, mac] = token.split(".");
  if (Number(expires) <= now) return false;
  return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(sign(account, expires)));
}

module.exports = { issueToken, isToken, verifyToken, TTL_MS };
