/**
 * server.js — FinSight AI Server (MongoDB + Basic Auth + Serve Frontend)
 * Chạy: node server.js
 */

require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");
const { Server } = require("socket.io");

const Report = require("./models/Report");
const {
  authMiddleware,
  requireAdmin,
  socketAuth,
  ensureAdmin,
} = require("./utils/auth");
const { applyConfig } = require("./utils/config");
const bot = require("./utils/bot");

// ─── Cấu hình ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 10000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://localhost:27017/finsight_ai";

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

app.set("trust proxy", 1); // Render đứng sau proxy, cần IP thật của người dùng
app.use(express.json());

// Trang chính là văn phòng agent; web báo cáo (React) nằm ở /report/
app.use(express.static(path.join(__dirname, "office/public")));
app.use("/report", express.static(path.join(__dirname, "../frontend/dist")));

// Public route
app.get("/ping", (req, res) => res.send("pong"));

// ── Public: đăng ký / đặt lại mật khẩu bằng OTP ──
app.use("/api/auth", require("./routes/auth"));

// ── Protected API Routes ── (mọi route /api còn lại đều phải đăng nhập)
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: [
      "http://localhost:5173",
      "http://localhost:3000",
      "http://localhost:5174",
      ...extraOrigins,
    ],
    credentials: true,
  },
});
io.use(socketAuth);
io.on("connection", (socket) => {
  socket.join(socket.data.userId); // mỗi account chỉ nhận sự kiện của mình
});
bot.setIo(io);

app.use("/api", authMiddleware);
app.use("/api/admin", require("./routes/admin")(io));
app.use("/api/office", requireAdmin, require("./office/router")());
app.use("/api", require("./routes/data"));

// ── Catch-all cho web báo cáo (Phải đặt sau tất cả route API)
app.get(/^\/report(\/.*)?$/, (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/dist", "index.html"));
});
// Link cũ khác trỏ về văn phòng
app.get(/^\/(?!api).*/, (req, res) => res.redirect("/"));

/** Gỡ TTL index cũ (từng tự xóa báo cáo sau 30 ngày) */
async function dropReportTtlIndexes() {
  try {
    const indexes = await Report.collection.indexes();
    for (const index of indexes) {
      if (index.expireAfterSeconds !== undefined) {
        await Report.collection.dropIndex(index.name);
        console.log(`🗂️  Đã gỡ TTL index: ${index.name}`);
      }
    }
  } catch (err) {
    if (err.codeName !== "NamespaceNotFound") throw err;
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
  await dropReportTtlIndexes();
  await applyConfig();
  await ensureAdmin();
  // Không chạy khi khởi động: bot chỉ chạy theo giờ hẹn hoặc khi bấm nút
  await bot.armAllSchedulers();

  httpServer.listen(PORT, () => {
    console.log("==========================================");
    console.log("🚀  FINSIGHT AI SERVER — KHỞI ĐỘNG");
    console.log(`🌐  API: http://localhost:${PORT}`);
    console.log("==========================================\n");
  });
})();
