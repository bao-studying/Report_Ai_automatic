// Chuẩn hóa kết quả AI trước khi in, lưu DB và gửi Telegram
const RATINGS = { act: "Act", watch: "Watch", ignore: "Ignore" };

const toArray = (value) => (Array.isArray(value) ? value : []);

function toDifficulty(value) {
  const n = Math.round(parseFloat(value));
  return Number.isFinite(n) ? Math.min(10, Math.max(1, n)) : 5;
}

function normalizeInsights(data) {
  if (!data || typeof data !== "object") return data;

  if (data.system_thinking) {
    data.system_thinking.market_sentiment_macro = String(
      data.system_thinking.market_sentiment_macro || "N/A",
    );
    data.system_thinking.hidden_signals = toArray(
      data.system_thinking.hidden_signals,
    );
  }
  if (data.alpha_trends) data.alpha_trends = toArray(data.alpha_trends);

  if (Array.isArray(data.cashflow_blueprints)) {
    data.cashflow_blueprints = data.cashflow_blueprints
      .slice(0, 3)
      .map((bp) => ({
        ...bp,
        execution_difficulty: toDifficulty(bp?.execution_difficulty),
      }));
  }
  if (Array.isArray(data.news_x_ray)) {
    data.news_x_ray = data.news_x_ray.map((item) => ({
      ...item,
      tags: toArray(item?.tags),
      action_rating:
        RATINGS[String(item?.action_rating).trim().toLowerCase()] || "Watch",
    }));
  }
  return data;
}

module.exports = { normalizeInsights };
