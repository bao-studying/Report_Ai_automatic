const mongoose = require("mongoose");

// Cấu hình do admin đặt trên web (ghi đè biến môi trường)
const ConfigSchema = new mongoose.Schema({
  _id: String, // tên biến, ví dụ "GEMINI_API_KEY"
  value: String, // key bí mật được mã hóa
});

module.exports = mongoose.model("Config", ConfigSchema, "finsight_config");
