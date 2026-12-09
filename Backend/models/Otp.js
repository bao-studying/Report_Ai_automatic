const mongoose = require("mongoose");

const OtpSchema = new mongoose.Schema({
  _id: String, // "<purpose>:<email>"
  codeHash: String,
  expiresAt: Date,
  attempts: Number,
  sentAt: Date,
  sendCount: Number,
  windowStart: Date,
  // Mongo tự dọn bản ghi sau khi hết cửa sổ giới hạn gửi (1 giờ)
  purgeAt: { type: Date, expires: 0 },
});

module.exports = mongoose.model("Otp", OtpSchema, "finsight_otps");
