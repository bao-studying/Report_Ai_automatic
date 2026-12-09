const { GoogleGenerativeAI } = require("@google/generative-ai");
const { normalizeInsights } = require("./utils/insights");

const delay = (ms) => new Promise((res) => setTimeout(res, ms));

// Danh sách các Model theo thứ tự ưu tiên (Waterfall Model)
const FALLBACK_MODELS = [
  "models/gemini-flash-latest", // Ưu tiên 1: alias trỏ tới bản Flash mới nhất
  "models/gemini-3.6-flash", // Ưu tiên 2: bản Flash ổn định đời trước
  "models/gemini-3.5-flash-lite", // Ưu tiên 3: bản nhẹ, dùng khi 2 model trên lỗi
];

/**
 * Trích xuất thời gian retry từ lỗi 429 của Gemini
 */
function extractRetryDelay(error) {
  const match = error.message?.match(/retryDelay\":\"(\d+)s/);
  if (match) return parseInt(match[1]) * 1000;

  const match2 = error.message?.match(/retry in ([\d.]+)s/i);
  if (match2) return Math.ceil(parseFloat(match2[1])) * 1000;

  return 60000; // fallback: 60 giây
}

/**
 * Phân tích tin tức thị trường bằng Gemini AI với cơ chế Fallback Models
 * @param {Array} newsData - Mảng bài báo đã chuẩn hóa
 * @param {number} modelIndex - Index của model đang dùng (mặc định 0)
 * @param {number} retryCount - Số lần retry cho model hiện tại
 * @returns {Object} - Kết quả JSON từ AI
 */
async function analyzeMarketWithAI(newsData, modelIndex = 0, retryCount = 0) {
  const MAX_RETRIES = 3;
  const currentModelName = FALLBACK_MODELS[modelIndex];

  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Thiếu GEMINI_API_KEY trong file .env");
  }

  console.log(
    `🧠 [Model: ${currentModelName}] Đang gửi ${newsData.length} bài báo để phân tích dòng tiền... (Retry: ${retryCount})`,
  );

  // Khởi tạo model hiện tại (đọc key mỗi lần vì admin có thể đổi lúc đang chạy)
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: currentModelName,
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.4,
      maxOutputTokens: 8192,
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
4. Trả về DUY NHẬT 1 object JSON hợp lệ. Tuyệt đối không có text nằm ngoài JSON.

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

  let gotResponse = false;
  try {
    const result = await model.generateContent(prompt);
    gotResponse = true; // từ đây trở đi, lỗi là do nội dung AI trả về
    const responseText = result.response.text();

    let aiAnalysis;
    try {
      aiAnalysis = JSON.parse(responseText);
    } catch (parseErr) {
      // Fallback: cố gắng trích xuất JSON nếu AI trả về text thừa
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        aiAnalysis = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("AI không trả về JSON hợp lệ: " + parseErr.message);
      }
    }

    aiAnalysis = normalizeInsights(aiAnalysis);
    validateAIResponse(aiAnalysis);
    console.log(
      `✅ [${currentModelName}] Gemini AI đã phân tích xong thành công!\n`,
    );
    return aiAnalysis;
  } catch (error) {
    const msg = error.message || "";

    // JSON hỏng / thiếu field: thử lại 1 lần, sau đó đổi model
    if (gotResponse) {
      console.warn(`⚠️ [${currentModelName}] Kết quả không hợp lệ: ${msg}`);
      if (retryCount < 1) {
        return analyzeMarketWithAI(newsData, modelIndex, retryCount + 1);
      }
      if (modelIndex < FALLBACK_MODELS.length - 1) {
        return analyzeMarketWithAI(newsData, modelIndex + 1, 0);
      }
      throw error;
    }
    const is429 = msg.includes("429") || msg.includes("Too Many Requests");
    const is503 =
      msg.includes("503") ||
      msg.includes("Service Unavailable") ||
      msg.includes("overloaded");
    const isGone = msg.includes("404") || msg.includes("is not found");
    const isDailyLimit = msg.includes("FreeTier") && msg.includes("PerDay");

    // Trường hợp lỗi 503 hoặc đã hết retry → chuyển sang model dự phòng
    if (
      (isGone || is503 || (is429 && retryCount >= MAX_RETRIES)) &&
      modelIndex < FALLBACK_MODELS.length - 1
    ) {
      console.warn(
        `⚠️ [${currentModelName}] gặp sự cố. Chuyển sang model dự phòng: ${FALLBACK_MODELS[modelIndex + 1]}`,
      );
      return analyzeMarketWithAI(newsData, modelIndex + 1, 0); // Reset retry khi chuyển model
    }

    // Trường hợp lỗi 429 nhưng còn lượt retry
    if (is429 && retryCount < MAX_RETRIES) {
      if (isDailyLimit) {
        console.error("❌ Đã hết quota Gemini miễn phí hôm nay (daily limit).");
        console.error("   👉 Bật billing hoặc đợi reset quota.");
        throw new Error("DAILY_QUOTA_EXCEEDED");
      }

      const waitMs = extractRetryDelay(error);
      const waitSec = Math.ceil(waitMs / 1000);
      console.warn(
        `   ⚠️ Rate limit 429 — chờ ${waitSec}s rồi retry model ${currentModelName} (${retryCount + 1}/${MAX_RETRIES})...`,
      );

      await delay(waitMs);
      return analyzeMarketWithAI(newsData, modelIndex, retryCount + 1);
    }

    // Nếu hết tất cả cách xử lý → throw lỗi
    console.error(`❌ Lỗi cuối cùng tại model ${currentModelName}:`, msg);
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
