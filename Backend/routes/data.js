// API dữ liệu của chính account đang đăng nhập
const express = require("express");
const { modelsFor } = require("../utils/tenant");
const { isValidRunTime } = require("../utils/schedule");
const bot = require("../utils/bot");
const { issueToken } = require("../utils/remember");

const router = express.Router();

router.get("/me", (req, res) => {
  const { email, role, canRunBot } = req.account;
  res.json({ email, isAdmin: role === "admin", canRunBot });
});

// Chỉ cấp mã khi vừa đăng nhập bằng mật khẩu, để mã không tự gia hạn mãi.
router.post("/remember", (req, res) => {
  if (req.remembered) return res.status(403).json({ error: "Cần đăng nhập bằng mật khẩu." });
  res.set("Cache-Control", "no-store").json({ token: issueToken(req.account) });
});

router.get("/reports", async (req, res) => {
  try {
    const { Report } = modelsFor(req.account);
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

router.get("/reports/:id", async (req, res) => {
  try {
    const { Report } = modelsFor(req.account);
    const report = await Report.findById(req.params.id).lean();
    if (!report) return res.status(404).json({ error: "Báo cáo không tồn tại" });
    res.json(report);
  } catch (err) {
    if (err.name === "CastError") return res.status(400).json({ error: "ID không hợp lệ" });
    res.status(500).json({ error: "Lỗi server" });
  }
});

router.get("/status", async (req, res) => {
  try {
    const { Report } = modelsFor(req.account);
    const { state } = bot.botFor(req.account._id);
    res.json({
      ...state,
      intervalHours: bot.INTERVAL_MS / 3600000,
      reportsCount: await Report.countDocuments(),
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi lấy trạng thái pipeline" });
  }
});

function requireBotPermission(req, res, next) {
  if (!req.account.canRunBot) {
    return res.status(403).json({ error: "Tài khoản chưa được admin cho phép chạy bot." });
  }
  next();
}

router.post("/bot/trigger", requireBotPermission, (req, res) => {
  if (bot.botFor(req.account._id).state.isRunning) {
    return res.status(409).json({ message: "Pipeline đang chạy, vui lòng đợi." });
  }
  res.json({ message: "Pipeline đã được kích hoạt. Theo dõi tại /api/status" });
  bot.runPipeline(req.account); // Chạy nền
});

router.post("/bot/schedule", requireBotPermission, async (req, res) => {
  const runTime = req.body?.runTime;
  if (!isValidRunTime(runTime)) {
    return res.status(400).json({ error: "runTime phải có dạng HH:MM" });
  }
  try {
    const { Setting } = modelsFor(req.account);
    await Setting.findByIdAndUpdate("schedule", { runTime }, { upsert: true });
    await bot.armScheduler(req.account);
    res.json({ ok: true, runTime, nextRun: bot.botFor(req.account._id).state.nextRun });
  } catch (err) {
    res.status(500).json({ error: "Không lưu được lịch chạy" });
  }
});

module.exports = router;
