/**
 * server.js — FinSight AI Server (MongoDB + Basic Auth + Serve Frontend)
 * Chạy: node server.js
 */

require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const auth = require("basic-auth");
const path = require("path");
const { Server } = require("socket.io");

const Report = require("./models/Report");
const { analyzeMarketWithAI } = require("./ai-engine");
const { printReport } = require("./reporter");
const { fetchNewsWithFallback } = require("./search-service");
const { sendTelegramNotification } = require("./utils/telegram");

// ─── Cấu hình ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 10000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://localhost:27017/finsight_ai";

const INTERVAL_MS = process.env.INTERVAL_HOURS
  ? parseInt(process.env.INTERVAL_HOURS) * 3600000
  : 72 * 3600000; // Mặc định 72 giờ (3 ngày)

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

/** Gán sau khi khởi tạo Socket.IO (dùng emit từ runPipeline) */
let ioRef = null;

// ══════════════════════════════════════════════════════════════════════════════
//  KẾT NỐI MONGODB — GIỮ NGUYÊN CÁCH CŨ CỦA BẠN
// ══════════════════════════════════════════════════════════════════════════════
async function connectDB() {
  try {
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 20000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
    });
    console.log("🍃 MongoDB Connected: FinSight Database");
  } catch (err) {
    console.error("🔥 Không thể kết nối MongoDB:", err.message);
    console.error(
      "   👉 Kiểm tra MONGO_URI (Atlas: IP 0.0.0.0/0, user/pass đúng, chuỗi mongodb+srv://...).",
    );
    process.exit(1);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  MIDDLEWARE BẢO MẬT — Basic Auth
// ══════════════════════════════════════════════════════════════════════════════
const authMiddleware = (req, res, next) => {
  const user = auth(req);
  if (!user || user.name !== ADMIN_USER || user.pass !== ADMIN_PASS) {
    res.set("WWW-Authenticate", 'Basic realm="FinSight Admin"');
    return res.status(401).send("❌ Bạn cần đăng nhập để truy cập.");
  }
  next();
};

// ══════════════════════════════════════════════════════════════════════════════
//  EXPRESS APP
// ══════════════════════════════════════════════════════════════════════════════
const app = express();

const extraOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (process.env.RENDER_EXTERNAL_URL) {
  const u = process.env.RENDER_EXTERNAL_URL.replace(/\/$/, "");
  if (!extraOrigins.includes(u)) extraOrigins.push(u);
}

// CORS: dev + thêm domain production qua CORS_ORIGINS (vd: https://xxx.onrender.com)
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:3000",
      "http://localhost:5174",
      ...extraOrigins,
    ],
    credentials: true,
  }),
);

app.use(express.json());

// Phục vụ build của React Frontend (quan trọng khi deploy)
app.use(express.static(path.join(__dirname, "../frontend/dist")));

// Public route
app.get("/ping", (req, res) => res.send("pong"));

// ── Protected API Routes ──
app.get("/api/reports" , async (_req, res) => {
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

app.get("/api/reports/:id",   async (req, res) => {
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

app.get("/api/status",  async (_req, res) => {
  try {
    const count = await Report.countDocuments();
    res.json({
      ...pipelineState,
      intervalHours: INTERVAL_MS / 3600000,
      reportsCount: count,
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi lấy trạng thái pipeline" });
  }
});

app.post("/api/bot/trigger",  (req, res) => {
  if (pipelineState.isRunning) {
    return res
      .status(409)
      .json({ message: "Pipeline đang chạy, vui lòng đợi." });
  }
  res.json({
    message: "Pipeline đã được kích hoạt thành công. Theo dõi tại /api/status",
  });
  runPipeline(); // Chạy nền
});

app.post("/api/bot/schedule", (req, res) => {
  res.json({
    ok: true,
    message:
      "Đã nhận cấu hình lịch. Chu kỳ thực tế vẫn theo INTERVAL_HOURS trên server.",
  });
});

// ── Catch-all route cho React Router (Phải đặt sau tất cả route API)
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/dist", "index.html"));
});

const httpServer = http.createServer(app);
const socketCorsOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:5174",
  ...extraOrigins,
];
ioRef = new Server(httpServer, {
  cors: { origin: socketCorsOrigins, credentials: true },
});
ioRef.on("connection", (socket) => {
  console.log("🔌 Socket.io client:", socket.id);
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
    thumbnail: item.thumbnail || null, // Giữ thumbnail nếu có
  }));
}

async function runPipeline() {
  if (pipelineState.isRunning) {
    console.log("⏳ Pipeline đang chạy, bỏ qua lần này.");
    return;
  }

  pipelineState.isRunning = true;
  pipelineState.lastRun = new Date().toISOString();
  pipelineState.lastError = null;

  ioRef?.emit("bot-log", "🤖 Pipeline bắt đầu: thu thập tin & phân tích...");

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

    await sendTelegramNotification(report);

    ioRef?.emit("pipeline-finished", {
      id: report._id,
      timestamp: report.timestamp,
      sentiment:
        report.insights?.system_thinking?.market_sentiment_macro || "N/A",
      topTrends: report.insights?.alpha_trends?.slice(0, 2) || [],
    });

    pipelineState.lastSuccess = new Date().toISOString();
    pipelineState.nextRun = new Date(Date.now() + INTERVAL_MS).toISOString();

    console.log(`💾 Đã lưu báo cáo mới vào DB → ID: ${report._id}`);
    console.log(
      `⏰ Lần chạy tiếp theo: ${new Date(pipelineState.nextRun).toLocaleString("vi-VN")}\n`,
    );
  } catch (err) {
    pipelineState.lastError = err.message;
    console.error("🔥 LỖI PIPELINE:", err.message);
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
//  KHỞI ĐỘNG SERVER
// ══════════════════════════════════════════════════════════════════════════════
(async () => {
  await connectDB();

  httpServer.listen(PORT, () => {
    console.log("==========================================");
    console.log("🚀  FINSIGHT AI SERVER — KHỞI ĐỘNG");
    console.log(`🌐  API: http://localhost:${PORT}`);
    console.log(`🔁  Chu kỳ tự động: ${INTERVAL_MS / 3600000} giờ`);
    console.log("==========================================\n");
  });


  // Chạy ngay 1 lần khi startup để kiểm tra
  runPipeline();

  // Không chạy pipeline ngay khi khởi động
  setInterval(runPipeline, INTERVAL_MS);

  console.log(
    `⏰ Pipeline sẽ tự động chạy sau mỗi ${INTERVAL_MS / 3600000} giờ.`,
  );
  console.log(
    `   Lần chạy đầu tiên có thể kích hoạt thủ công qua POST /api/run`,
  );
})();
