// Xác thực cho API (Basic Auth) và Socket.IO. Tài khoản nằm trong database.
const basicAuth = require("basic-auth");

const User = require("../models/User");
const { hashPassword, verifyPassword } = require("./password");
const { isToken, verifyToken } = require("./remember");

// Chặn dò mật khẩu: sai 10 lần trong 15 phút thì khóa tạm (theo IP + tài khoản)
const MAX_FAILS = 10;
const WINDOW_MS = 15 * 60000;
const fails = new Map();

function isBlocked(key) {
  const entry = fails.get(key);
  if (entry && Date.now() - entry.since > WINDOW_MS) fails.delete(key);
  return (fails.get(key)?.count || 0) >= MAX_FAILS;
}

function recordFail(key) {
  if (fails.size > 5000) fails.clear();
  const entry = fails.get(key) || { count: 0, since: Date.now() };
  entry.count += 1;
  fails.set(key, entry);
}

/** Trả về { account } hoặc { status, error } */
async function authenticate(email, pass, ip) {
  const denied = { status: 401, error: "Bạn cần đăng nhập để truy cập." };
  if (typeof email !== "string" || typeof pass !== "string") return denied;
  const name = email.trim().toLowerCase();
  const key = `${ip}|${name}`;
  if (isBlocked(key)) {
    return { status: 429, error: "Sai mật khẩu quá nhiều lần. Thử lại sau 15 phút." };
  }
  const account = await User.findOne({ email: name }).lean();
  const remembered = isToken(pass);
  const valid =
    account &&
    (remembered
      ? verifyToken(account, pass)
      : await verifyPassword(pass, account.passwordHash));
  if (!valid) {
    recordFail(key);
    return denied;
  }
  fails.delete(key);
  if (account.disabled) return { status: 403, error: "Tài khoản đã bị khóa." };
  return { account, remembered };
}

// Không gửi WWW-Authenticate để trình duyệt không bật popup đè lên màn đăng nhập
async function authMiddleware(req, res, next) {
  const credentials = basicAuth(req);
  const result = await authenticate(credentials?.name, credentials?.pass, req.ip);
  if (!result.account) {
    return res.status(result.status).json({ error: result.error });
  }
  req.account = result.account;
  req.remembered = result.remembered;
  next();
}

function requireAdmin(req, res, next) {
  if (req.account.role !== "admin") {
    return res.status(403).json({ error: "Chỉ admin được dùng chức năng này." });
  }
  next();
}

async function socketAuth(socket, next) {
  const { user, pass } = socket.handshake.auth || {};
  try {
    const result = await authenticate(user, pass, socket.handshake.address);
    if (!result.account) return next(new Error("unauthorized"));
    socket.data.userId = String(result.account._id);
    next();
  } catch (err) {
    next(new Error("auth-error"));
  }
}

/**
 * Tạo tài khoản admin trong DB từ ADMIN_USER (email) + ADMIN_PASS.
 * Mật khẩu chỉ lấy từ biến môi trường ở lần tạo đầu; sau đó đổi trên web.
 */
async function ensureAdmin() {
  const email = (process.env.ADMIN_USER || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASS;
  if (!email.includes("@") || !password) {
    console.warn("⚠️ Chưa có admin: đặt ADMIN_USER (là email) và ADMIN_PASS rồi khởi động lại.");
    return;
  }
  // Chỉ có một admin — admin cũ (nếu đổi email) trở thành tài khoản thường
  await User.updateMany(
    { role: "admin", email: { $ne: email } },
    { role: "user", canRunBot: false },
  );
  const existing = await User.findOne({ email }).lean();
  if (existing?.role === "admin") return;
  await User.updateOne(
    { email },
    {
      passwordHash: await hashPassword(password),
      role: "admin",
      canRunBot: true,
      disabled: false,
    },
    { upsert: true },
  );
  console.log(`👑 Đã tạo tài khoản admin: ${email}`);
}

module.exports = { authMiddleware, requireAdmin, socketAuth, ensureAdmin };
