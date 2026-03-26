/**
 * reporter.js — In báo cáo đẹp ra console
 */

const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
  bgBlue: "\x1b[44m",
  white: "\x1b[37m",
};

const c = (color, text) => `${COLORS[color]}${text}${COLORS.reset}`;
const bold = (text) => c("bold", text);
const divider = (char = "─", len = 55) => char.repeat(len);

function printReport(insights) {
  const { system_thinking, alpha_trends, cashflow_blueprints, news_x_ray } =
    insights;

  console.log("\n" + c("cyan", "╔" + divider("═") + "╗"));
  console.log(
    c("cyan", "║") +
      c("bold", "       📊 FINSIGHT AI — BÁO CÁO DÒNG TIỀN        ") +
      c("cyan", "║"),
  );
  console.log(c("cyan", "╚" + divider("═") + "╝") + "\n");

  // ── 1. TÂM LÝ THỊ TRƯỜNG ──
  console.log(c("yellow", bold("▸ TÂM LÝ VĨ MÔ")));
  console.log(divider());
  const sentimentEmoji = getSentimentEmoji(
    system_thinking.market_sentiment_macro,
  );
  console.log(
    `  ${sentimentEmoji}  ${bold(system_thinking.market_sentiment_macro)}\n`,
  );

  console.log(c("yellow", bold("▸ TÍN HIỆU NGẦM")));
  system_thinking.hidden_signals.forEach((signal, i) => {
    console.log(`  ${c("magenta", `[${i + 1}]`)} ${signal}`);
  });

  // ── 2. XU HƯỚNG ALPHA ──
  console.log("\n" + divider());
  console.log(c("cyan", bold("🔥 TOP ALPHA TRENDS")));
  console.log(divider());
  alpha_trends.forEach((trend, i) => {
    console.log(`  ${c("green", `${i + 1}.`)} ${trend}`);
  });

  // ── 3. CƠ HỘI DÒNG TIỀN ──
  console.log("\n" + divider());
  console.log(
    c("green", bold("💡 TOP 3 CƠ HỘI DÒNG TIỀN (CASHFLOW BLUEPRINTS)")),
  );
  console.log(divider());

  cashflow_blueprints.forEach((bp, i) => {
    const difficulty = bp.execution_difficulty;
    const diffColor =
      difficulty <= 3 ? "green" : difficulty <= 6 ? "yellow" : "red";
    const diffBar = "█".repeat(difficulty) + "░".repeat(10 - difficulty);

    console.log(`\n  ${c("bgBlue", c("white", bold(` CƠ HỘI #${i + 1} `)))}`);
    console.log(`  ${c("yellow", "▸ Khoảng trống:")}  ${bp.market_gap}`);
    console.log(`  ${c("cyan", "▸ Giải pháp MVP:")} ${bp.lean_mvp_solution}`);
    console.log(
      `  ${c("green", "▸ Kiếm tiền:")}     ${bp.monetization_engine}`,
    );
    console.log(`  ${c("magenta", "▸ Khách hàng:")}    ${bp.target_avatar}`);
    console.log(`  ${c("blue", "▸ Hào kinh tế:")}   ${bp.moat}`);
    console.log(
      `  ${c("yellow", "▸ Độ khó:")}        ${c(diffColor, `${diffBar} ${difficulty}/10`)}`,
    );
  });

  // ── 4. X-RAY TIN TỨC ──
  console.log("\n" + divider());
  console.log(
    c("magenta", bold("🔬 NEWS X-RAY — PHÂN TÍCH TIN TỨC QUAN TRỌNG")),
  );
  console.log(divider());

  news_x_ray.forEach((item, i) => {
    const ratingColor =
      { Act: "green", Watch: "yellow", Ignore: "dim" }[item.action_rating] ||
      "white";
    const ratingIcon =
      { Act: "🟢", Watch: "🟡", Ignore: "⚪" }[item.action_rating] || "⚪";

    console.log(`\n  ${c("cyan", `[${i + 1}]`)} ${bold(item.news_summary)}`);
    console.log(
      `       Tags: ${item.tags.map((t) => c("blue", `#${t}`)).join(" ")}`,
    );
    console.log(
      `       Hành động: ${ratingIcon} ${c(ratingColor, bold(item.action_rating))}`,
    );
  });

  console.log("\n" + c("cyan", divider("═")) + "\n");
}

function getSentimentEmoji(sentiment = "") {
  const s = sentiment.toLowerCase();
  if (s.includes("tích cực") || s.includes("hưng phấn")) return "🟢";
  if (s.includes("bi quan") || s.includes("tiêu cực")) return "🔴";
  if (s.includes("thận trọng")) return "🟡";
  if (s.includes("chuyển giao")) return "🔵";
  return "⚪";
}

module.exports = { printReport };
