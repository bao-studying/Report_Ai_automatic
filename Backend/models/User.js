const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    canRunBot: { type: Boolean, default: false }, // admin bật cho từng account
    disabled: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Collection riêng: "users" có thể đã được dự án khác trong cùng database dùng,
// kèm unique index lạ làm mọi lần đăng ký bị báo trùng
module.exports = mongoose.model("User", UserSchema, "finsight_users");
