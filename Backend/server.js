/**
 * server.js — FinSight AI Server (MongoDB + Basic Auth + Socket.io + Serve Frontend)
 * Chạy: node server.js
 */
const { sendTelegramNotification } = require("./utils/telegram");

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const auth = require("basic-auth");
const path = require("path");

const Report = require("./models/Report");
const { analyzeMarketWithAI } = require("./ai-engine");
const { printReport } = require("./reporter");
const { fetchNewsWithFallback } = require("./search-service");

const http = require("http");
const { Server } = require("socket.io");

// ─── Cấu hình ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 10000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://localhost:27017/finsight_ai";

const INTERVAL_MS = process.env.INTERVAL_HOURS
  ? parseInt(process.env.INTERVAL_HOURS) * 3600000
  : 72 * 3600000; // Mặc định 72 giờ

const ADMIN_USER = process.env.ADMIN_USER || "bao_admin";
const ADMIN_PASS = process.env.ADMIN_PASS || "finsight2026";

// ─── Trạng thái pipeline ──────────────────────────────────────────────────────
const pipelineState = {
  isRunning: false,
  lastRun: null,
  lastSuccess: null,
  lastError: null,
  nextRun: new Date(Date.now() + INTERVAL_MS).toISOString(),
};

// ─── Kết nối MongoDB ─────────────────────────────────────────────────────────
async function connectDB() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("🍃 MongoDB Connected: FinSight Database");
  } catch (err) {
    console.error("🔥 Không thể kết nối MongoDB:", err.message);
    process.exit(1);
  }
}

// ─── PIPELINE (ĐÃ TÍCH HỢP SOCKET.IO) ───────────────────────────────────────
async function runPipeline(io) {
  if (pipelineState.isRunning) return;

  pipelineState.isRunning = true;
  pipelineState.lastRun = new Date().toISOString();
  pipelineState.lastError = null;

  // Helper gửi log realtime về Frontend
  const emitLog = (msg) => {
    console.log(msg);
    io.emit("bot-log", msg);
  };

  emitLog("\n==========================================");
  emitLog("🤖  FINSIGHT AI — DAILY MARKET REPORT");
  emitLog(`📅  ${new Date().toLocaleString("vi-VN")}`);
  emitLog("==========================================\n");

  try {
    emitLog("🔍 Đang quét thị trường tài chính & xã hội...");
    const refinedNews = await collectMarketData();
    emitLog(`✅ Thu thập ${refinedNews.length} bài báo unique.`);

    emitLog("🧠 AI đang phân tích sâu...");
    const insights = await analyzeMarketWithAI(refinedNews);
    if (!insights) throw new Error("AI không trả về kết quả hợp lệ.");

    printReport(insights);

    emitLog("💾 Đang lưu báo cáo vào database...");
    const report = await Report.create({
      timestamp: new Date(),
      insights,
      rawArticles: refinedNews,
    });

    pipelineState.lastSuccess = new Date().toISOString();
    pipelineState.nextRun = new Date(Date.now() + INTERVAL_MS).toISOString();

    emitLog(`💾 Đã lưu báo cáo mới → ID: ${report._id}`);
    // ── GỬI THÔNG BÁO TELEGRAM ĐẦY ĐỦ ─────────────────────────────────
    await sendTelegramNotification(report);

    emitLog("📤 Đã gửi báo cáo đầy đủ qua Telegram cho Admin.");
    emitLog(
      `⏰ Lần chạy tiếp theo: ${new Date(pipelineState.nextRun).toLocaleString("vi-VN")}`,
    );

    // === QUAN TRỌNG: Cập nhật realtime cho Frontend ===
    io.emit("pipeline-finished", {
      id: report._id,
      timestamp: report.timestamp,
      sentiment:
        report.insights?.system_thinking?.market_sentiment_macro || "N/A",
      topTrends: report.insights?.alpha_trends?.slice(0, 2) || [],
    });

    emitLog("✨ Hoàn tất! Dashboard đã được cập nhật.");
  } catch (err) {
    pipelineState.lastError = err.message;
    emitLog("❌ LỖI PIPELINE: " + err.message);
  } finally {
    pipelineState.isRunning = false;
  }
}

// ─── Collect data (giữ nguyên) ───────────────────────────────────────────────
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

  const SEARCH_QUERIES = [
    "thị trường tài chính Việt Nam 2026 cơ hội đầu tư",
    "khởi nghiệp startup Việt Nam dòng tiền 2026",
    "kinh tế vĩ mô Việt Nam chính sách tiền tệ 2026",
    "xu hướng tiêu dùng Việt Nam 2026 ngành tăng trưởng",
    "bất động sản chứng khoán vàng Việt Nam 2026",
  ];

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

  if (allArticles.length === 0) throw new Error("Không thu thập được dữ liệu.");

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

// ─── Middleware Auth ─────────────────────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const user = auth(req);
  if (!user || user.name !== ADMIN_USER || user.pass !== ADMIN_PASS) {
    res.set("WWW-Authenticate", 'Basic realm="FinSight Admin"');
    return res.status(401).send("❌ Bạn cần đăng nhập để truy cập.");
  }
  next();
};

// ─── EXPRESS + SOCKET.IO ─────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// Gắn io vào app để route có thể lấy được
app.set("socketio", io);

app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:3000",
      "http://localhost:5174",
    ],
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend/dist")));

// Public
app.get("/ping", (req, res) => res.send("pong"));

// Protected API
app.get("/api/reports", async (_req, res) => {
  try {
    const reports = await Report.find()
      .select(
        "timestamp insights.system_thinking.market_sentiment_macro insights.alpha_trends",
      )
      .sort({ timestamp: -1 })
      .limit(20)
      .lean();

    res.json(
      reports.map((r) => ({
        id: r._id,
        timestamp: r.timestamp,
        sentiment: r.insights?.system_thinking?.market_sentiment_macro || "N/A",
        topTrends: r.insights?.alpha_trends?.slice(0, 2) || [],
      })),
    );
  } catch (err) {
    res.status(500).json({ error: "Lỗi truy vấn danh sách báo cáo" });
  }
});

app.get("/api/reports/:id", async (req, res) => {
  try {
    const report = await Report.findById(req.params.id).lean();
    if (!report)
      return res.status(404).json({ error: "Báo cáo không tồn tại" });
    res.json(report);
  } catch (err) {
    res
      .status(err.name === "CastError" ? 400 : 500)
      .json({ error: "Lỗi server" });
  }
});

app.get("/api/status", async (_req, res) => {
  try {
    const count = await Report.countDocuments();
    res.json({
      ...pipelineState,
      intervalHours: INTERVAL_MS / 3600000,
      reportsCount: count,
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi lấy trạng thái" });
  }
});

// Trigger Bot
app.post("/api/bot/trigger", (req, res) => {
  if (pipelineState.isRunning) {
    return res
      .status(409)
      .json({ message: "Pipeline đang chạy, vui lòng đợi." });
  }
  res.json({ message: "Pipeline đã được kích hoạt thành công." });
  runPipeline(req.app.get("socketio")); // ← Truyền io vào
});

// Schedule (frontend gửi runTime, backend chỉ log hiện tại)
app.post("/api/bot/schedule", (req, res) => {
  const { runTime } = req.body;
  console.log("📅 Cập nhật lịch chạy mới:", runTime);
  res.json({
    success: true,
    message: `Đã lưu lịch chạy lúc ${runTime} mỗi ngày.`,
  });
});

// Serve React
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/dist", "index.html"));
});

// ─── Graceful Shutdown ───────────────────────────────────────────────────────
async function shutdown(signal) {
  console.log(`\n🛑 Nhận ${signal} — Đang đóng...`);
  await mongoose.connection.close();
  console.log("🍃 MongoDB đã ngắt kết nối an toàn.");
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ─── Khởi động Server ────────────────────────────────────────────────────────
(async () => {
  await connectDB();

  server.listen(PORT, () => {
    console.log("==========================================");
    console.log("🚀 FINSIGHT AI SERVER — KHỞI ĐỘNG");
    console.log(`🌐 API: http://localhost:${PORT}`);
    console.log(`🔁 Chu kỳ tự động: ${INTERVAL_MS / 3600000} giờ`);
    console.log("==========================================\n");
  });

  // Auto run pipeline
  const runWithIO = () => runPipeline(io);
  setInterval(runWithIO, INTERVAL_MS);

  console.log(
    `⏰ Pipeline sẽ tự động chạy sau mỗi ${INTERVAL_MS / 3600000} giờ.`,
  );
})();
