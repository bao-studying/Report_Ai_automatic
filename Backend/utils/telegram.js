// backend/utils/telegram.js
const axios = require("axios");

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const DASHBOARD_URL = process.env.DASHBOARD_URL || "http://localhost:5173";

const sendTelegramNotification = async (report) => {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.warn("⚠️ Telegram config chưa được thiết lập trong .env");
    return;
  }

  const insights = report.insights || {};
  const system = insights.system_thinking || {};
  const blueprints = insights.cashflow_blueprints || [];
  const trends = insights.alpha_trends || [];
  const news = insights.news_x_ray || [];

  const sentimentEmoji = getSentimentEmoji(system.market_sentiment_macro);

  // Tạo nội dung báo cáo đầy đủ dạng HTML cho Telegram
  let message = `
<b>🚀 FINSIGHT AI — BÁO CÁO MỚI HOÀN THÀNH</b>

📅 <b>Thời gian:</b> ${new Date(report.timestamp).toLocaleString("vi-VN")}
${sentimentEmoji} <b>Tâm lý vĩ mô:</b> <b>${system.market_sentiment_macro || "N/A"}</b>

<b>🔥 Top Alpha Trends:</b>
${
  trends
    .slice(0, 5)
    .map((t, i) => `• ${t}`)
    .join("\n") || "Không có dữ liệu"
}

<b>💡 Top Cơ hội Dòng tiền:</b>
${blueprints
  .slice(0, 3)
  .map(
    (bp, i) => `
• <b>Cơ hội #${i + 1}:</b> ${bp.lean_mvp_solution}
   Kiếm tiền: ${bp.monetization_engine}
   Độ khó: ${bp.execution_difficulty}/10`,
  )
  .join("\n")}

<b>🔬 News X-Ray Highlights:</b>
${
  news
    .slice(0, 3)
    .map((n, i) => `• ${n.news_summary} (${n.action_rating})`)
    .join("\n") || "Không có tin nổi bật"
}

────────────────────────────
<a href="${DASHBOARD_URL}">👉 Mở Dashboard xem đầy đủ báo cáo</a>
  `.trim();

  try {
    await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      chat_id: CHAT_ID,
      text: message,
      parse_mode: "HTML",
      disable_web_page_preview: false,
    });

    console.log("📤 Đã gửi báo cáo đầy đủ qua Telegram");
  } catch (err) {
    console.error(
      "❌ Gửi Telegram thất bại:",
      err.response?.data || err.message,
    );
  }
};

function getSentimentEmoji(sentiment = "") {
  const s = sentiment.toLowerCase();
  if (s.includes("tích cực") || s.includes("hưng phấn")) return "🟢";
  if (s.includes("bi quan") || s.includes("tiêu cực")) return "🔴";
  if (s.includes("thận trọng")) return "🟡";
  return "⚪";
}

module.exports = { sendTelegramNotification };
