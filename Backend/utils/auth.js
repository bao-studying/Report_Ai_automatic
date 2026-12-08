// Xác thực cho API (Basic Auth) và Socket.IO
const crypto = require("crypto");
const basicAuth = require("basic-auth");

function assertAuthConfig() {
  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASS) {
    console.error("🔥 Thiếu ADMIN_USER / ADMIN_PASS trong .env (hoặc Environment trên Render).");
    process.exit(1);
  }
}

const digest = (value) =>
  crypto.createHash("sha256").update(String(value ?? "")).digest();

function isValidLogin(user, pass) {
  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASS) return false;
  const userOk = crypto.timingSafeEqual(digest(user), digest(process.env.ADMIN_USER));
  const passOk = crypto.timingSafeEqual(digest(pass), digest(process.env.ADMIN_PASS));
  return userOk && passOk;
}

// Không gửi WWW-Authenticate để trình duyệt không bật popup đè lên màn đăng nhập
function authMiddleware(req, res, next) {
  const credentials = basicAuth(req);
  if (!credentials || !isValidLogin(credentials.name, credentials.pass)) {
    return res.status(401).json({ error: "Bạn cần đăng nhập để truy cập." });
  }
  next();
}

function socketAuth(socket, next) {
  const { user, pass } = socket.handshake.auth || {};
  if (!isValidLogin(user, pass)) return next(new Error("unauthorized"));
  next();
}

module.exports = { assertAuthConfig, authMiddleware, socketAuth };
