// Xác thực cho API (Basic Auth) và Socket.IO
const crypto = require("crypto");
const basicAuth = require("basic-auth");

const User = require("../models/User");
const { verifyPassword } = require("./password");
const { isMailConfigured } = require("./mailer");

const hasEnvAdmin = () =>
  Boolean(process.env.ADMIN_USER && process.env.ADMIN_PASS);

function assertAuthConfig() {
  if (!hasEnvAdmin() && !isMailConfigured()) {
    console.error(
      "🔥 Cần ADMIN_USER + ADMIN_PASS hoặc GMAIL_USER + GMAIL_APP_PASSWORD trong .env (hoặc Environment trên Render).",
    );
    process.exit(1);
  }
}

const digest = (value) =>
  crypto.createHash("sha256").update(String(value ?? "")).digest();

const safeEqual = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

/** Tài khoản dự phòng trong .env, hoặc tài khoản đã đăng ký bằng email */
async function isValidLogin(user, pass) {
  if (typeof user !== "string" || typeof pass !== "string") return false;
  if (
    hasEnvAdmin() &&
    safeEqual(user, process.env.ADMIN_USER) &&
    safeEqual(pass, process.env.ADMIN_PASS)
  ) {
    return true;
  }
  const account = await User.findOne({ email: user.trim().toLowerCase() }).lean();
  return account ? verifyPassword(pass, account.passwordHash) : false;
}

// Không gửi WWW-Authenticate để trình duyệt không bật popup đè lên màn đăng nhập
async function authMiddleware(req, res, next) {
  const credentials = basicAuth(req);
  if (!credentials || !(await isValidLogin(credentials.name, credentials.pass))) {
    return res.status(401).json({ error: "Bạn cần đăng nhập để truy cập." });
  }
  next();
}

async function socketAuth(socket, next) {
  const { user, pass } = socket.handshake.auth || {};
  try {
    if (await isValidLogin(user, pass)) return next();
    next(new Error("unauthorized"));
  } catch (err) {
    next(new Error("auth-error"));
  }
}

module.exports = { assertAuthConfig, authMiddleware, socketAuth };
