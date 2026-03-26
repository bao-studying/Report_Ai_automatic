require("dotenv").config();
const axios = require("axios");

//====================
// FILE HIỂN THỊ DANH SÁCH MODEL AI CÓ THỂ SỬ DỤNG
// CÁCH CHẠY: node list.model.js
// ps: không khả dụng mấy vì đã const model-ai-lastest (tự động dùng ai mới nhất)
//====================


async function checkMyModels() {
  const API_KEY = process.env.GEMINI_API_KEY;
  // Gọi thẳng vào API của Google để hỏi: "Tôi dùng được những gì?"
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`;

  try {
    const response = await axios.get(url);
    console.log("==========================================");
    console.log("✅ KẾT NỐI THÀNH CÔNG!");
    console.log("Dưới đây là các model mà Key của bạn có quyền dùng:");

    response.data.models.forEach((model) => {
      console.log(`- ${model.name}`);
    });
    console.log("==========================================");
    console.log(
      "Đây là danh sách các model AI có thể sử dụng qua api gg",
    );
  } catch (error) {
    console.error("❌ Lỗi rồi Bảo ơi:", error.response?.data || error.message);
  }
}

checkMyModels();
