// /api/auth/send-otp và /api/auth/verify-otp (không cần đăng nhập)
const crypto = require("crypto");
const express = require("express");

const User = require("../models/User");
const Otp = require("../models/Otp");
const { hashPassword } = require("../utils/password");
const { isMailConfigured, sendOtpMail } = require("../utils/mailer");

const OTP_TTL_MS = 5 * 60000;
const RESEND_COOLDOWN_MS = 60000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 3600000;

const router = express.Router();

const hashCode = (key, code) =>
  crypto.createHash("sha256").update(`${key}:${code}`).digest("hex");

function parseRequest(body) {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const purpose = body?.purpose;
  const valid =
    email.length <= 254 &&
    /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email) &&
    (purpose === "register" || purpose === "reset");
  return valid ? { email, purpose, key: `${purpose}:${email}` } : null;
}

/** Chỉ email trong ALLOWED_EMAILS được tạo tài khoản ("*" = ai cũng được) */
function canRegister(email) {
  const allowed = (process.env.ALLOWED_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes("*") || allowed.includes(email);
}

router.post("/send-otp", async (req, res) => {
  const input = parseRequest(req.body);
  if (!input) return res.status(400).json({ error: "Email không hợp lệ." });
  const { email, purpose, key } = input;

  try {
    if (!isMailConfigured()) {
      return res.status(503).json({ error: "Server chưa cấu hình gửi mail." });
    }
    const exists = await User.exists({ email });
    if (purpose === "register") {
      if (!canRegister(email)) {
        return res.status(403).json({ error: "Email này không được phép đăng ký." });
      }
      if (exists) {
        return res.status(409).json({ error: "Email đã có tài khoản. Hãy dùng Quên mật khẩu." });
      }
    } else if (!exists) {
      return res.status(404).json({ error: "Email chưa đăng ký tài khoản." });
    }

    const now = Date.now();
    const previous = await Otp.findById(key).lean();
    const sameWindow = previous && now - previous.windowStart.getTime() < HOUR_MS;
    if (previous && now - previous.sentAt.getTime() < RESEND_COOLDOWN_MS) {
      return res.status(429).json({ error: "Vui lòng đợi 1 phút rồi gửi lại." });
    }
    if (sameWindow && previous.sendCount >= MAX_SENDS_PER_HOUR) {
      return res.status(429).json({ error: "Đã gửi quá nhiều mã. Thử lại sau 1 giờ." });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const windowStart = sameWindow ? previous.windowStart : new Date(now);
    await Otp.findByIdAndUpdate(
      key,
      {
        codeHash: hashCode(key, code),
        expiresAt: new Date(now + OTP_TTL_MS),
        attempts: 0,
        sentAt: new Date(now),
        sendCount: sameWindow ? previous.sendCount + 1 : 1,
        windowStart,
        purgeAt: new Date(windowStart.getTime() + HOUR_MS + OTP_TTL_MS),
      },
      { upsert: true },
    );

    try {
      await sendOtpMail(email, code, purpose);
    } catch (err) {
      console.error("❌ Gửi mail OTP thất bại:", err.message);
      return res.status(502).json({ error: "Không gửi được email. Thử lại sau." });
    }
    res.json({ ok: true, expiresInSeconds: OTP_TTL_MS / 1000 });
  } catch (err) {
    console.error("❌ send-otp:", err.message);
    res.status(500).json({ error: "Lỗi server" });
  }
});

router.post("/verify-otp", async (req, res) => {
  const input = parseRequest(req.body);
  const { otp, password } = req.body || {};
  if (!input || typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: "Mã phải gồm 6 chữ số." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Mật khẩu phải từ 8 đến 128 ký tự." });
  }
  const { email, purpose, key } = input;

  try {
    // Tăng số lần thử ngay trong một thao tác, tránh dò song song
    const record = await Otp.findOneAndUpdate(
      { _id: key, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } },
      { returnDocument: "after" },
    ).lean();
    if (!record) {
      return res.status(400).json({ error: "Mã đã hết hạn hoặc nhập sai quá 5 lần. Hãy gửi mã mới." });
    }
    if (record.codeHash !== hashCode(key, otp)) {
      return res.status(400).json({ error: `Mã không đúng. Còn ${MAX_ATTEMPTS - record.attempts} lần thử.` });
    }
    if (purpose === "register" && !canRegister(email)) {
      return res.status(403).json({ error: "Email này không được phép đăng ký." });
    }

    // Xóa mã đã dùng; chỉ request xóa được mới được đi tiếp
    const { deletedCount } = await Otp.deleteOne({ _id: key, codeHash: record.codeHash });
    if (!deletedCount) {
      return res.status(400).json({ error: "Mã này đã được dùng." });
    }

    const passwordHash = await hashPassword(password);
    if (purpose === "register") {
      await User.create({ email, passwordHash });
    } else {
      await User.updateOne({ email }, { passwordHash });
    }
    res.json({ ok: true });
  } catch (err) {
    // Chỉ báo "đã có tài khoản" khi đúng là trùng email
    if (err.code === 11000 && err.keyPattern?.email) {
      return res.status(409).json({ error: "Email đã có tài khoản." });
    }
    console.error("❌ verify-otp:", err.message);
    res.status(500).json({ error: "Lỗi server" });
  }
});

module.exports = router;
