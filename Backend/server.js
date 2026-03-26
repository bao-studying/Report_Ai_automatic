/**
 * server.js — FinSight AI: Entry point duy nhất (MongoDB Edition)
 * Chạy: node server.js
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const Report = require("./models/Report");
const { analyzeMarketWithAI } = require("./ai-engine");
const { printReport } = require("./reporter");
const { fetchNewsWithFallback } = require("./search-service");

// ─── Cấu hình ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://localhost:27017/finsight_ai";
const INTERVAL_MS = process.env.INTERVAL_HOURS
  ? parseInt(process.env.INTERVAL_HOURS) * 3600000
  : 6 * 3600000;

const SEARCH_QUERIES = [
  "thị trường tài chính Việt Nam 2026 cơ hội đầu tư",
  "khởi nghiệp startup Việt Nam dòng tiền 2026",
  "kinh tế vĩ mô Việt Nam chính sách tiền tệ 2026",
  "xu hướng tiêu dùng Việt Nam 2026 ngành tăng trưởng",
  "bất động sản chứng khoán vàng Việt Nam 2026",
];

// ─── Trạng thái pipeline ──────────────────────────────────────────────────────
const pipelineState = {
  isRunning: false,
  lastRun: null,
  lastSuccess: null,
  lastError: null,
  nextRun: null,
};

// ══════════════════════════════════════════════════════════════════════════════
//  KẾT NỐI MONGODB
// ══════════════════════════════════════════════════════════════════════════════
async function connectDB() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("🍃 MongoDB Connected: FinSight Database");
  } catch (err) {
    console.error("🔥 Không thể kết nối MongoDB:", err.message);
    console.error(
      "   👉 Kiểm tra MONGO_URI trong .env hoặc MongoDB có đang chạy không.",
    );
    process.exit(1); // ✅ Dừng hẳn nếu DB lỗi, tránh crash ngầm sau này
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  EXPRESS API
// ══════════════════════════════════════════════════════════════════════════════
const app = express();
app.use(cors());
app.use(express.json());

/** GET /api/reports — Danh sách 20 báo cáo gần nhất (metadata) */
app.get("/api/reports", async (_req, res) => {
  try {
    const reports = await Report.find()
      .select("timestamp insights.system_thinking.market_sentiment_macro")
      .sort({ timestamp: -1 })
      .limit(20)
      .lean(); // ✅ .lean() trả plain object, nhanh hơn Mongoose document

    res.json(
      reports.map((r) => ({
        id: r._id, // ✅ Dùng _id — App.jsx gọi getReportDetail(id)
        timestamp: r.timestamp,
        sentiment: r.insights?.system_thinking?.market_sentiment_macro || "N/A",
      })),
    );
  } catch (err) {
    res.status(500).json({ error: "Lỗi truy vấn danh sách báo cáo" });
  }
});

/** GET /api/reports/:id — Chi tiết 1 báo cáo theo MongoDB _id */
app.get("/api/reports/:id", async (req, res) => {
  try {
    const report = await Report.findById(req.params.id).lean(); // ✅ .lean()
    if (!report)
      return res.status(404).json({ error: "Báo cáo không tồn tại" });
    res.json(report);
  } catch (err) {
    // ✅ Phân biệt lỗi ID không hợp lệ vs lỗi server
    if (err.name === "CastError")
      return res.status(400).json({ error: "ID không hợp lệ" });
    res.status(500).json({ error: "Lỗi server" });
  }
});

/** GET /api/status — Trạng thái pipeline */
app.get("/api/status", async (_req, res) => {
  try {
    const count = await Report.countDocuments();
    res.json({
      ...pipelineState,
      intervalHours: INTERVAL_MS / 3600000,
      reportsCount: count,
    });
  } catch {
    res.status(500).json({ error: "Lỗi lấy trạng thái" });
  }
});

/** POST /api/run — Trigger pipeline thủ công */
app.post("/api/run", (_req, res) => {
  if (pipelineState.isRunning)
    return res
      .status(409)
      .json({ message: "Pipeline đang chạy, vui lòng đợi." });
  res.json({ message: "Pipeline đã được kích hoạt. Theo dõi tại /api/status" });
  runPipeline(); // Không await — chạy nền
});

// ══════════════════════════════════════════════════════════════════════════════
//  PIPELINE
// ══════════════════════════════════════════════════════════════════════════════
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
      console.error(`   ❌ Thất bại hoàn toàn: ${err.message}`);
    }
  }

  if (allArticles.length === 0)
    throw new Error("Không thu thập được dữ liệu từ bất kỳ Search API nào.");

  console.log(`\n✅ Tổng cộng: ${allArticles.length} bài báo (unique)\n`);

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

async function runPipeline() {
  if (pipelineState.isRunning) {
    console.log("⏳ Pipeline đang chạy, bỏ qua.");
    return;
  }

  pipelineState.isRunning = true;
  pipelineState.lastRun = new Date().toISOString();
  pipelineState.lastError = null;

  console.log("\n==========================================");
  console.log("🤖  FINSIGHT AI — DAILY MARKET REPORT");
  console.log(`📅  ${new Date().toLocaleString("vi-VN")}`);
  console.log("==========================================\n");

  try {
    const refinedNews = await collectMarketData();
    const insights = await analyzeMarketWithAI(refinedNews);
    if (!insights) throw new Error("AI không trả về kết quả hợp lệ.");

    printReport(insights);

    // ✅ Dùng Date object thay vì string để đúng với schema
    const report = await Report.create({
      timestamp: new Date(),
      insights,
      rawArticles: refinedNews,
    });

    pipelineState.lastSuccess = new Date().toISOString();
    pipelineState.nextRun = new Date(Date.now() + INTERVAL_MS).toISOString();

    console.log(`\n💾 ✅ Đã lưu DB: Report ID [${report._id}]`);
    console.log(
      `⏰ Lần tiếp: ${new Date(pipelineState.nextRun).toLocaleString("vi-VN")}\n`,
    );
  } catch (err) {
    pipelineState.lastError = err.message;
    console.error("\n🔥 LỖI PIPELINE:", err.message);
  } finally {
    pipelineState.isRunning = false;
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  GRACEFUL SHUTDOWN — Ctrl+C / SIGTERM
// ══════════════════════════════════════════════════════════════════════════════
async function shutdown(signal) {
  console.log(`\n🛑 Nhận ${signal} — Đang đóng kết nối...`);
  await mongoose.connection.close();
  console.log("🍃 MongoDB đã ngắt kết nối an toàn.");
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ══════════════════════════════════════════════════════════════════════════════
//  KHỞI ĐỘNG
// ══════════════════════════════════════════════════════════════════════════════
(async () => {
  await connectDB(); // ✅ Kết nối DB trước, nếu lỗi thì dừng

  app.listen(PORT, () => {
    console.log("==========================================");
    console.log("🚀  FINSIGHT AI SERVER — KHỞI ĐỘNG");
    console.log(`🌐  API: http://localhost:${PORT}`);
    console.log(`🔁  Chu kỳ: mỗi ${INTERVAL_MS / 3600000} giờ`);
    console.log("==========================================\n");
  });

  // ✅ Không await — pipeline chạy nền, server sẵn sàng nhận request ngay
  runPipeline();
  setInterval(runPipeline, INTERVAL_MS);
})();
