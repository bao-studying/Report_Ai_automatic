// API quản trị: tài khoản, API key, email
const express = require("express");
const mongoose = require("mongoose");

const User = require("../models/User");
const { requireAdmin } = require("../utils/auth");
const { dropUserDatabase, modelsFor } = require("../utils/tenant");
const config = require("../utils/config");
const { isMailConfigured, sendTestMail } = require("../utils/mailer");
const bot = require("../utils/bot");

function adminRouter(io) {
  const router = express.Router();
  router.use(requireAdmin);

  const handle = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error("❌ admin:", err.message);
      res.status(500).json({ error: "Lỗi server" });
    }
  };

  /** Chỉ cho sửa/xóa tài khoản thường */
  async function findTarget(req, res) {
    const account = mongoose.isValidObjectId(req.params.id)
      ? await User.findById(req.params.id).lean()
      : null;
    if (!account) res.status(404).json({ error: "Không tìm thấy tài khoản" });
    else if (account.role === "admin") {
      res.status(400).json({ error: "Không thể sửa tài khoản admin" });
    } else return account;
    return null;
  }

  router.get("/users", handle(async (_req, res) => {
    const accounts = await User.find().sort({ createdAt: -1 }).lean();
    res.json(
      await Promise.all(
        accounts.map(async (a) => ({
          id: a._id,
          email: a.email,
          role: a.role,
          canRunBot: a.canRunBot,
          disabled: a.disabled,
          createdAt: a.createdAt,
          reports: await modelsFor(a).Report.estimatedDocumentCount(),
        })),
      ),
    );
  }));

  router.patch("/users/:id", handle(async (req, res) => {
    const account = await findTarget(req, res);
    if (!account) return;
    const update = {};
    for (const field of ["canRunBot", "disabled"]) {
      if (typeof req.body?.[field] === "boolean") update[field] = req.body[field];
    }
    await User.updateOne({ _id: account._id }, update);
    await bot.armScheduler({ ...account, ...update });
    if (update.disabled) io.in(String(account._id)).disconnectSockets(true);
    res.json({ ok: true });
  }));

  router.delete("/users/:id", handle(async (req, res) => {
    const account = await findTarget(req, res);
    if (!account) return;
    if (bot.botFor(account._id).state.isRunning) {
      return res.status(409).json({ error: "Bot của tài khoản này đang chạy, thử lại sau." });
    }
    bot.forgetBot(account._id);
    io.in(String(account._id)).disconnectSockets(true);
    await User.deleteOne({ _id: account._id });
    await dropUserDatabase(account);
    res.json({ ok: true });
  }));

  router.get("/config", (_req, res) => {
    res.json({ canEncrypt: config.canEncrypt(), items: config.describeConfig() });
  });

  router.put("/config/:key", handle(async (req, res) => {
    const { key } = req.params;
    const value = typeof req.body?.value === "string" ? req.body.value.trim() : "";
    if (!Object.hasOwn(config.MANAGED, key)) {
      return res.status(404).json({ error: "Biến không được quản lý" });
    }
    if (!value || value.length > 2000) {
      return res.status(400).json({ error: "Giá trị không hợp lệ" });
    }
    if (config.MANAGED[key].secret && !config.canEncrypt()) {
      return res.status(503).json({ error: "Thêm biến CONFIG_SECRET trên Render để lưu API key." });
    }
    await config.saveConfig(key, value);
    res.json({ ok: true });
  }));

  router.delete("/config/:key", handle(async (req, res) => {
    if (!Object.hasOwn(config.MANAGED, req.params.key)) {
      return res.status(404).json({ error: "Biến không được quản lý" });
    }
    await config.removeConfig(req.params.key);
    res.json({ ok: true });
  }));

  router.post("/test-email", handle(async (req, res) => {
    if (!isMailConfigured()) {
      return res.status(503).json({ error: "Chưa cấu hình Brevo." });
    }
    try {
      await sendTestMail(req.account.email);
      res.json({ ok: true, to: req.account.email });
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  }));

  return router;
}

module.exports = adminRouter;
