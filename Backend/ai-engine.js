const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const delay = (ms) => new Promise((res) => setTimeout(res, ms));

/**
 * Trích xuất retryDelay (ms) từ message lỗi 429 của Gemini
 */
function extractRetryDelay(error) {
  const match = error.message?.match(/retryDelay\":\"(\d+)s/);
  if (match) return parseInt(match[1]) * 1000;
  const match2 = error.message?.match(/retry in ([\d.]+)s/i);
  if (match2) return Math.ceil(parseFloat(match2[1])) * 1000;
  return 60000; // fallback: 60s
}

/**
 * Phân tích tin tức thị trường bằng Gemini AI
 * @param {Array} newsData  - Mảng bài báo đã chuẩn hóa
 * @param {number} retryCount - Số lần đã retry (nội bộ, không truyền từ ngoài)
 * @returns {Object} - Kết quả JSON phân tích
 */
async function analyzeMarketWithAI(newsData, retryCount = 0) {
  const MAX_RETRIES = 3;

  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Thiếu GEMINI_API_KEY trong file .env");
  }

  console.log(
    `🧠 Đang gửi ${newsData.length} bài báo vào Gemini để phân tích dòng tiền...`,
  );

  // ✅ Khai báo model DUY NHẤT ở đây, không khai báo thừa bên ngoài hàm
  const model = genAI.getGenerativeModel({
    model: "models/gemini-flash-latest",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.4,
      maxOutputTokens: 4096,
    },
  });

  const newsText = newsData
    .map((item) => {
      const datePart = item.date ? `\nNgày: ${item.date}` : "";
      return `[${item.id}] Nguồn: ${item.source}${datePart}\nTiêu đề: ${item.title}\nTóm tắt: ${item.snippet}`;
    })
    .join("\n---\n");

  const prompt = `
Bạn là một "Apex Tier Venture Capitalist" và "Chiến lược gia Khởi nghiệp tinh gọn" với khả năng nhìn xuyên qua sự nhiễu loạn của thị trường để tìm ra "Alpha" (Lợi nhuận vượt trội). Bạn áp dụng tư duy bậc hai (Second-order thinking).

Dữ liệu đầu vào là ${newsData.length} tin tức thị trường Việt Nam:
"""
${newsText}
"""

NHIỆM VỤ:
1. Lọc bỏ "tin nhiễu" (noise) PR/cảm xúc. Chỉ tập trung vào "tín hiệu" (signal) liên quan đến dòng tiền, chính sách, hành vi người dùng, đứt gãy chuỗi cung ứng.
2. Thiết kế mô hình kinh doanh có thể tạo ra dòng tiền ngay lập tức (Day-1 Cashflow).
3. TOÀN BỘ nội dung text trong JSON (market_gap, lean_mvp_solution, monetization_engine, target_avatar, moat, market_sentiment_macro, hidden_signals, alpha_trends, news_summary, tags) PHẢI ĐƯỢC VIẾT BẰNG TIẾNG VIỆT. Nếu tiêu đề/snippet gốc là tiếng Anh, hãy dịch sang tiếng Việt trước khi điền vào JSON.
4. Trả về DUY NHẤT 1 object JSON hợp lệ. Tuyệt đối không có text nằm ngoài JSON.

CẤU TRÚC JSON BẮT BUỘC:
{
  "system_thinking": {
    "market_sentiment_macro": "string — Toàn cảnh vĩ mô (Tích cực / Bi quan / Hưng phấn / Thận trọng / Chuyển giao)",
    "hidden_signals": [
      "string — Tín hiệu ngầm 1 (Ví dụ: Dòng tiền đang rút khỏi X để đổ vào Y)",
      "string — Tín hiệu ngầm 2"
    ]
  },
  "alpha_trends": [
    "string — Chủ đề xu hướng 1",
    "string — Chủ đề xu hướng 2",
    "string — Chủ đề xu hướng 3"
  ],
  "cashflow_blueprints": [
    {
      "market_gap": "string — Nỗi đau / Khoảng trống cụ thể từ tin tức",
      "lean_mvp_solution": "string — Giải pháp MVP tốn ít vốn nhất",
      "monetization_engine": "string — Mô hình thu tiền ngay (Bán gói / Arbitrage / B2B Sub / Trích phí...)",
      "target_avatar": "string — Chân dung khách hàng sẵn sàng trả tiền ngay",
      "moat": "string — Lợi thế cạnh tranh để không bị copy trong 3 tháng đầu",
      "execution_difficulty": 5
    },
    {
      "market_gap": "string",
      "lean_mvp_solution": "string",
      "monetization_engine": "string",
      "target_avatar": "string",
      "moat": "string",
      "execution_difficulty": 5
    },
    {
      "market_gap": "string",
      "lean_mvp_solution": "string",
      "monetization_engine": "string",
      "target_avatar": "string",
      "moat": "string",
      "execution_difficulty": 5
    }
  ],
  "news_x_ray": [
    {
      "news_summary": "string — Tóm tắt 1 câu cốt lõi",
      "tags": ["string — Ngành nghề", "string — Mức độ rủi ro", "string — Phân loại động lực"],
      "action_rating": "Act"
    },
    {
      "news_summary": "string",
      "tags": ["string", "string", "string"],
      "action_rating": "Watch"
    },
    {
      "news_summary": "string",
      "tags": ["string", "string", "string"],
      "action_rating": "Ignore"
    },
    {
      "news_summary": "string",
      "tags": ["string", "string", "string"],
      "action_rating": "Watch"
    },
    {
      "news_summary": "string",
      "tags": ["string", "string", "string"],
      "action_rating": "Act"
    }
  ]
}

LƯU Ý QUAN TRỌNG:
- cashflow_blueprints PHẢI CÓ ĐÚNG 3 phần tử.
- news_x_ray PHẢI CÓ ĐÚNG 5 phần tử (chọn 5 bài quan trọng nhất).
- execution_difficulty phải là số nguyên (integer) từ 1 đến 10, KHÔNG phải string.
- action_rating chỉ được là: "Ignore", "Watch", hoặc "Act".
`;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    let aiAnalysis;
    try {
      aiAnalysis = JSON.parse(responseText);
    } catch (parseErr) {
      // Fallback: extract JSON nếu có text thừa bọc ngoài
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        aiAnalysis = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("AI không trả về JSON hợp lệ: " + parseErr.message);
      }
    }

    validateAIResponse(aiAnalysis);
    console.log("✅ Gemini AI đã phân tích xong!\n");
    return aiAnalysis;
  } catch (error) {
    const is429 =
      error.message?.includes("429") ||
      error.message?.includes("Too Many Requests");
    const isDailyLimit =
      error.message?.includes("FreeTier") && error.message?.includes("PerDay");

    if (is429 && retryCount < MAX_RETRIES) {
      if (isDailyLimit) {
        console.error("❌ Đã hết quota Gemini miễn phí hôm nay (daily limit).");
        console.error(
          "   👉 Bật billing: https://aistudio.google.com hoặc đợi reset lúc 7h sáng giờ VN.",
        );
        throw new Error("DAILY_QUOTA_EXCEEDED");
      }

      const waitMs = extractRetryDelay(error);
      const waitSec = Math.ceil(waitMs / 1000);
      console.warn(
        `   ⚠️  Rate limit 429 — chờ ${waitSec}s rồi retry (${retryCount + 1}/${MAX_RETRIES})...`,
      );
      await delay(waitMs);
      return analyzeMarketWithAI(newsData, retryCount + 1);
    }

    console.error("❌ Lỗi Gemini AI:", error.message);
    throw error;
  }
}

/**
 * Validate cấu trúc JSON trả về từ AI
 */
function validateAIResponse(data) {
  const required = [
    "system_thinking",
    "alpha_trends",
    "cashflow_blueprints",
    "news_x_ray",
  ];
  for (const key of required) {
    if (!data[key]) {
      throw new Error(`AI response thiếu field bắt buộc: "${key}"`);
    }
  }
  if (
    !Array.isArray(data.cashflow_blueprints) ||
    data.cashflow_blueprints.length !== 3
  ) {
    throw new Error(
      `cashflow_blueprints phải có đúng 3 phần tử, nhận được: ${data.cashflow_blueprints?.length}`,
    );
  }
  if (!Array.isArray(data.news_x_ray) || data.news_x_ray.length === 0) {
    throw new Error("news_x_ray không được rỗng");
  }
}

module.exports = { analyzeMarketWithAI };
