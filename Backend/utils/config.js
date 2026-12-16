// API key và cấu hình email quản lý từ trang admin
const crypto = require("crypto");
const Config = require("../models/Config");

const MANAGED = {
  GEMINI_API_KEY: { secret: true },
  TAVILY_API_KEY: { secret: true },
  EXA_API_KEY: { secret: true },
  SERPER_API_KEY: { secret: true },
  BREVO_API_KEY: { secret: true },
  SENDER_EMAIL: { secret: false },
  ALLOWED_EMAILS: { secret: false },
  NOTION_TOKEN: { secret: true },
  NOTION_DATA_SOURCE_ID: { secret: false },
  GITHUB_TOKEN: { secret: true },
};

// Giá trị gốc từ .env / Render, để khôi phục khi admin xóa ghi đè
const original = Object.fromEntries(
  Object.keys(MANAGED).map((key) => [key, process.env[key]]),
);
let overridden = new Set();

function cipherKey() {
  const secret = process.env.CONFIG_SECRET;
  return secret ? crypto.createHash("sha256").update(secret).digest() : null;
}

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

function decrypt(stored) {
  const [iv, tag, data] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", cipherKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** Nạp cấu hình trong DB đè lên process.env */
async function applyConfig() {
  const saved = new Map((await Config.find().lean()).map((c) => [c._id, c.value]));
  const next = new Set();
  for (const [key, { secret }] of Object.entries(MANAGED)) {
    let value;
    if (saved.has(key)) {
      try {
        value = secret ? decrypt(saved.get(key)) : saved.get(key);
        next.add(key);
      } catch {
        console.warn(`⚠️ Không giải mã được ${key} (CONFIG_SECRET đã đổi?)`);
      }
    }
    value ??= original[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  overridden = next;
}

async function saveConfig(key, value) {
  const stored = MANAGED[key].secret ? encrypt(value) : value;
  await Config.findByIdAndUpdate(key, { value: stored }, { upsert: true });
  await applyConfig();
}

async function removeConfig(key) {
  await Config.deleteOne({ _id: key });
  await applyConfig();
}

/** Danh sách cho trang admin — không bao giờ trả nguyên key bí mật */
function describeConfig() {
  return Object.entries(MANAGED).map(([key, { secret }]) => {
    const value = process.env[key] || "";
    return {
      key,
      secret,
      source: overridden.has(key) ? "admin" : value ? "env" : "none",
      preview: secret && value ? `••••${value.slice(-4)}` : value,
    };
  });
}

module.exports = {
  MANAGED,
  canEncrypt: () => Boolean(process.env.CONFIG_SECRET),
  applyConfig,
  saveConfig,
  removeConfig,
  describeConfig,
};
