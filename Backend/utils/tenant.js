// Mỗi account một database riêng. Admin dùng database chính (giữ dữ liệu cũ).
const mongoose = require("mongoose");
const Report = require("../models/Report");
const Setting = require("../models/Setting");

// Atlas gói Free giới hạn tên database 38 ký tự: 11 + 24 = 35
const dbName = (userId) => `finsight_u_${userId}`;

const userDb = (userId) =>
  mongoose.connection.useDb(dbName(userId), { useCache: true });

function modelsFor(account) {
  if (account.role === "admin") return { Report, Setting };
  const db = userDb(account._id);
  return {
    Report: db.models.Report || db.model("Report", Report.schema),
    Setting: db.models.Setting || db.model("Setting", Setting.schema),
  };
}

async function dropUserDatabase(account) {
  if (account.role === "admin") throw new Error("Không xóa database chính");
  await userDb(account._id).dropDatabase();
}

module.exports = { dbName, modelsFor, dropUserDatabase };
