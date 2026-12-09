// Pipeline và lịch chạy, tách riêng cho từng account
const User = require("../models/User");
const { modelsFor } = require("./tenant");
const { msUntilNext } = require("./schedule");
const { analyzeMarketWithAI } = require("../ai-engine");
const { printReport } = require("../reporter");
const { fetchNewsWithFallback } = require("../search-service");
const { sendTelegramNotification, sendTelegramAlert } = require("./telegram");

const INTERVAL_MS = process.env.INTERVAL_HOURS
  ? parseInt(process.env.INTERVAL_HOURS) * 3600000
  : 72 * 3600000; // Mặc định 72 giờ (3 ngày), chỉ áp dụng cho admin

const YEAR = new Date().getFullYear();

const SEARCH_QUERIES = [
  `thị trường tài chính Việt Nam ${YEAR} cơ hội đầu tư`,
  `khởi nghiệp startup Việt Nam dòng tiền ${YEAR}`,
  `kinh tế vĩ mô Việt Nam chính sách tiền tệ ${YEAR}`,
  `xu hướng tiêu dùng Việt Nam ${YEAR} ngành tăng trưởng`,
  `bất động sản chứng khoán vàng Việt Nam ${YEAR}`,
];

const bots = new Map(); // userId → { state, timer }
let io = null;
const setIo = (server) => (io = server);

function botFor(userId) {
  const id = String(userId);
  if (!bots.has(id)) {
    bots.set(id, {
      timer: null,
      state: {
        isRunning: false,
        lastRun: null,
        lastSuccess: null,
        lastError: null,
        nextRun: null,
        runTime: null, // "HH:MM" giờ Việt Nam
      },
    });
  }
  return bots.get(id);
}

function extractDomain(url = "") {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url || "Unknown";
  }
}

async function collectMarketData() {
  console.log("🔍 Đang quét thị trường tài chính & xã hội...\n");
  const allArticles = [];
  const seenLinks = new Set();

  for (const query of SEARCH_QUERIES) {
    console.log(`   🔎 Query: "${query}"`);
    try {
      const items = await fetchNewsWithFallback(query);
      for (const item of items) {
        if (!seenLinks.has(item.source)) {
          seenLinks.add(item.source);
          allArticles.push(item);
        }
      }
    } catch (err) {
      console.error(`   ❌ Query thất bại: ${err.message}`);
    }
  }

  if (allArticles.length === 0) {
    throw new Error("Không thu thập được dữ liệu từ bất kỳ Search API nào.");
  }

  console.log(`✅ Tổng cộng: ${allArticles.length} bài báo (unique)\n`);

  return allArticles.slice(0, 50).map((item, i) => ({
    id: i + 1,
    title: item.title?.trim() || "Không có tiêu đề",
    link: item.source,
    snippet: item.snippet?.trim() || "Không có mô tả",
    source: extractDomain(item.source),
    date: item.date || null,
    thumbnail: item.thumbnail || null,
  }));
}

/** Chạy một lượt cho account; kết quả chỉ vào database và socket của họ */
async function runPipeline(account) {
  const id = String(account._id);
  const { state } = botFor(id);
  if (state.isRunning) return;

  state.isRunning = true;
  state.lastRun = new Date().toISOString();
  state.lastError = null;
  const emit = (event, data) => io?.to(id).emit(event, data);
  const isAdmin = account.role === "admin"; // Telegram chỉ dành cho admin

  emit("bot-log", "🤖 Pipeline bắt đầu: thu thập tin & phân tích...");
  console.log(`\n🤖  FINSIGHT AI — chạy cho ${account.email}`);

  try {
    const refinedNews = await collectMarketData();
    const insights = await analyzeMarketWithAI(refinedNews);
    if (!insights) throw new Error("AI không trả về kết quả hợp lệ.");

    printReport(insights);

    const { Report } = modelsFor(account);
    const report = await Report.create({
      timestamp: new Date(),
      insights,
      rawArticles: refinedNews,
    });

    if (isAdmin) await sendTelegramNotification(report);

    emit("pipeline-finished", {
      id: report._id,
      timestamp: report.timestamp,
      sentiment:
        report.insights?.system_thinking?.market_sentiment_macro || "N/A",
      topTrends: report.insights?.alpha_trends?.slice(0, 2) || [],
    });

    state.lastSuccess = new Date().toISOString();
    console.log(`💾 Đã lưu báo cáo → ID: ${report._id}`);
  } catch (err) {
    state.lastError = err.message;
    console.error("🔥 LỖI PIPELINE:", err.message);
    emit("pipeline-failed", { message: err.message });
    if (isAdmin) {
      await sendTelegramAlert(`⚠️ FinSight: lượt chạy bị lỗi\n${err.message}`);
    }
  } finally {
    state.isRunning = false;
  }
}

function stopBot(userId) {
  const bot = botFor(userId);
  clearTimeout(bot.timer);
  bot.state.nextRun = null;
}

/** Đặt hẹn giờ theo cài đặt đã lưu trong database của account */
async function armScheduler(account) {
  stopBot(account._id);
  const bot = botFor(account._id);
  if (account.disabled || !account.canRunBot) return;

  const { Setting } = modelsFor(account);
  bot.state.runTime = (await Setting.findById("schedule").lean())?.runTime || null;

  const wait = bot.state.runTime
    ? msUntilNext(bot.state.runTime)
    : account.role === "admin"
      ? INTERVAL_MS
      : null;
  if (wait === null) return;

  clearTimeout(bot.timer);
  bot.state.nextRun = new Date(Date.now() + wait).toISOString();
  bot.timer = setTimeout(async () => {
    try {
      // Đọc lại: quyền có thể đã đổi từ lúc hẹn
      const fresh = await User.findById(account._id).lean();
      if (!fresh || fresh.disabled || !fresh.canRunBot) return;
      await armScheduler(fresh);
      await runPipeline(fresh);
    } catch (err) {
      console.error("❌ Lịch chạy:", err.message);
    }
  }, wait);
}

async function armAllSchedulers() {
  const accounts = await User.find({ canRunBot: true, disabled: false }).lean();
  for (const account of accounts) await armScheduler(account);
}

const forgetBot = (userId) => {
  stopBot(userId);
  bots.delete(String(userId));
};

module.exports = {
  INTERVAL_MS,
  setIo,
  botFor,
  runPipeline,
  armScheduler,
  armAllSchedulers,
  stopBot,
  forgetBot,
};
