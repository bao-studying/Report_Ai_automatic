/**
 * server.js — FinSight AI Server (MongoDB Edition)
 * Đã tích hợp: Basic Auth + Home Route + Không tự chạy pipeline ngay
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const auth = require("basic-auth"); // ← Cần cài: npm install basic-auth

const Report = require("./models/Report");
const { analyzeMarketWithAI } = require("./ai-engine");
const { printReport } = require("./reporter");
const { fetchNewsWithFallback } = require("./search-service");

// ─── Cấu hình ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 10000;
const MONGO_URI = process.env.MONGO_URI;

const INTERVAL_MS = process.env.INTERVAL_HOURS
  ? parseInt(process.env.INTERVAL_HOURS) * 3600000
  : 72 * 3600000; // Mặc định 72 giờ

const ADMIN_USER = process.env.ADMIN_USER || "bao_admin";
const ADMIN_PASS = process.env.ADMIN_PASS || "finsight2026";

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
  nextRun: new Date(Date.now() + INTERVAL_MS).toISOString(),
};

// ══════════════════════════════════════════════════════════════════════════════
//  KẾT NỐI MONGODB — GIỮ NGUYÊN CODE CŨ CỦA BẠN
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
    process.exit(1);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  MIDDLEWARE BẢO MẬT (Basic Auth)
// ══════════════════════════════════════════════════════════════════════════════
const authMiddleware = (req, res, next) => {
  const user = auth(req);
  if (!user || user.name !== ADMIN_USER || user.pass !== ADMIN_PASS) {
    res.set("WWW-Authenticate", 'Basic realm="FinSight Admin"');
    return res.status(401).send("Bạn cần đăng nhập để xem dữ liệu này.");
  }
  next();
};

// ══════════════════════════════════════════════════════════════════════════════
//  EXPRESS API
// ══════════════════════════════════════════════════════════════════════════════
const app = express();
app.use(cors());
app.use(express.json());

// ── Public routes ──
app.get("/", (req, res) => {
  res.send(`
    <div style="font-family: sans-serif; text-align: center; padding: 50px; background:#0a0a0a; color:#ddd;">
      <h1>🚀 FinSight AI Server is LIVE</h1>
      <p>Kết nối MongoDB: ✅ Thành công</p>
      <p>Chu kỳ quét: <b>${INTERVAL_MS / 3600000} giờ</b></p>
      <p style="margin-top:20px;">
        <a href="/api/reports" style="color:#D4AF37;">Xem danh sách báo cáo (Cần đăng nhập)</a>
      </p>
    </div>
  `);
});

app.get("/ping", (req, res) => res.send("pong"));

// ── Protected routes ──
app.get("/api/reports", authMiddleware, async (_req, res) => {
  try {
    const reports = await Report.find()
      .select("timestamp insights.system_thinking.market_sentiment_macro")
      .sort({ timestamp: -1 })
      .limit(20)
      .lean();

    res.json(
      reports.map((r) => ({
        id: r._id,
        timestamp: r.timestamp,
        sentiment: r.insights?.system_thinking?.market_sentiment_macro || "N/A",
      })),
    );
  } catch (err) {
    res.status(500).json({ error: "Lỗi truy vấn danh sách báo cáo" });
  }
});

app.get("/api/reports/:id", authMiddleware, async (req, res) => {
  try {
    const report = await Report.findById(req.params.id).lean();
    if (!report)
      return res.status(404).json({ error: "Báo cáo không tồn tại" });
    res.json(report);
  } catch (err) {
    if (err.name === "CastError")
      return res.status(400).json({ error: "ID không hợp lệ" });
    res.status(500).json({ error: "Lỗi server" });
  }
});

app.get("/api/status", authMiddleware, async (_req, res) => {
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

app.post("/api/run", authMiddleware, (_req, res) => {
  if (pipelineState.isRunning)
    return res
      .status(409)
      .json({ message: "Pipeline đang chạy, vui lòng đợi." });

  res.json({ message: "Pipeline đã được kích hoạt. Theo dõi tại /api/status" });
  runPipeline(); // Chạy nền
});

// ══════════════════════════════════════════════════════════════════════════════
//  PIPELINE (Giữ nguyên logic cũ)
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
//  GRACEFUL SHUTDOWN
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
  await connectDB();

  app.listen(PORT, () => {
    console.log("==========================================");
    console.log("🚀  FINSIGHT AI SERVER — KHỞI ĐỘNG");
    console.log(`🌐  API: http://localhost:${PORT}`);
    console.log(`🔁  Chu kỳ: mỗi ${INTERVAL_MS / 3600000} giờ`);
    console.log("==========================================\n");
  });

  // Không chạy pipeline ngay khi khởi động
  setInterval(runPipeline, INTERVAL_MS);
  console.log(
    `⏰ Pipeline sẽ tự động chạy sau mỗi ${INTERVAL_MS / 3600000} giờ.`,
  );
})();
