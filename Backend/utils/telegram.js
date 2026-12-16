// backend/utils/telegram.js
const axios = require("axios");
const { formatReportTelegramHtml } = require("../reporter");

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const DASHBOARD_URL = process.env.DASHBOARD_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  "http://localhost:5173";

const TELEGRAM_MAX = 4096;
const CHUNK_SAFE = 3800;

function chunkMessage(text) {
  if (text.length <= TELEGRAM_MAX) return [text];
  const lines = text.split("\n");
  const chunks = [];
  let cur = [];
  let len = 0;
  for (const line of lines) {
    const lineLen = line.length + 1;
    if (len + lineLen > CHUNK_SAFE && cur.length > 0) {
      chunks.push(cur.join("\n"));
      cur = [];
      len = 0;
    }
    cur.push(line);
    len += lineLen;
  }
  if (cur.length) chunks.push(cur.join("\n"));
  return chunks.flatMap((c) =>
    c.length > TELEGRAM_MAX ? [c.slice(0, TELEGRAM_MAX)] : [c],
  );
}

async function sendTelegramNotification(report) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.warn("⚠️ Telegram config chưa được thiết lập trong .env");
    return;
  }

  const insights = report.insights;
  if (!insights) {
    console.warn("⚠️ Báo cáo không có insights — bỏ qua Telegram");
    return;
  }

  const header = [
    `📅 <b>Thời gian:</b> ${escapeHtml(
      new Date(report.timestamp).toLocaleString("vi-VN"),
    )}`,
    "",
  ].join("\n");

  const body = formatReportTelegramHtml(insights);
  const footer = DASHBOARD_URL
    ? [
        "",
        "────────────────────────────",
        `<a href="${escapeAttr(DASHBOARD_URL.replace(/\/(report\/?)?$/, "") + "/report/")}">👉 Mở Dashboard xem đầy đủ</a>`,
      ].join("\n")
    : "";

  const full = `${header}${body}${footer}`;
  const parts = chunkMessage(full);

  try {
    for (let i = 0; i < parts.length; i++) {
      const prefix =
        parts.length > 1 ? `<i>(Phần ${i + 1}/${parts.length})</i>\n\n` : "";
      await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        chat_id: CHAT_ID,
        text: prefix + parts[i],
        parse_mode: "HTML",
        disable_web_page_preview: false,
      });
    }
    console.log("📤 Đã gửi báo cáo qua Telegram");
  } catch (err) {
    console.error(
      "❌ Gửi Telegram thất bại:",
      err.response?.data || err.message,
    );
  }
}

/** Báo lỗi ngắn gọn khi pipeline hỏng */
async function sendTelegramAlert(text) {
  if (!BOT_TOKEN || !CHAT_ID) return;
  try {
    await axios.post(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      { chat_id: CHAT_ID, text: text.slice(0, 500) },
      { timeout: 10000 },
    );
  } catch (err) {
    console.error("❌ Gửi cảnh báo Telegram thất bại:", err.message);
  }
}

function escapeHtml(text) {
  if (text == null) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(url) {
  return String(url).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

const isTelegramConfigured = () => Boolean(BOT_TOKEN && CHAT_ID);

/** Gửi văn bản thường (ghi chú của văn phòng), chia nhỏ nếu dài; lỗi thì ném ra. */
async function sendTelegramText(text) {
  if (!isTelegramConfigured()) throw new Error("Chưa cấu hình Telegram");
  for (const part of chunkMessage(text.slice(0, 12000))) {
    try {
      await axios.post(
        `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
        { chat_id: CHAT_ID, text: part },
        { timeout: 10000 },
      );
    } catch (err) {
      // Không trả nguyên lỗi axios vì URL có chứa token
      throw new Error(err.response?.data?.description || "Không gửi được Telegram");
    }
  }
}

module.exports = {
  sendTelegramNotification,
  sendTelegramAlert,
  sendTelegramText,
  isTelegramConfigured,
};
