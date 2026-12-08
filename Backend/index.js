require("dotenv").config();
const fs = require("fs");
const { analyzeMarketWithAI } = require("./ai-engine");
const { printReport } = require("./reporter");
const { fetchNewsWithFallback } = require("./search-service");

const YEAR = new Date().getFullYear();
const SEARCH_QUERIES = [
  `thị trường tài chính Việt Nam ${YEAR} cơ hội đầu tư`,
  `khởi nghiệp startup Việt Nam dòng tiền ${YEAR}`,
  `kinh tế vĩ mô Việt Nam chính sách tiền tệ ${YEAR}`,
  `xu hướng tiêu dùng Việt Nam ${YEAR} ngành tăng trưởng`,
  `bất động sản chứng khoán vàng Việt Nam ${YEAR}`,
];

/**
 * Thu thập tin tức qua cơ chế xoay tua Waterfall (Tavily -> Exa -> Serper)
 */
async function collectMarketData() {
  console.log("🔍 Đang quét thị trường tài chính & xã hội...\n");

  const allArticles = [];
  const seenLinks = new Set();

  for (const query of SEARCH_QUERIES) {
    console.log(`   🔎 Query: "${query}"`);
    try {
      const items = await fetchNewsWithFallback(query);

      for (const item of items) {
        if (!seenLinks.has(item.source)) {
          seenLinks.add(item.source);
          allArticles.push(item);
        }
      }
    } catch (err) {
      // fetchNewsWithFallback chỉ throw khi CẢ 3 API đều thất bại
      console.error(`   ❌ Thất bại hoàn toàn tại query này: ${err.message}`);
    }
  }

  if (allArticles.length === 0) {
    throw new Error(
      "Không thu thập được dữ liệu từ bất kỳ Search API nào. Kiểm tra lại API keys.",
    );
  }

  console.log(`\n✅ Tổng cộng: ${allArticles.length} bài báo (unique)\n`);

  // Chuẩn hóa schema trước khi đưa vào Gemini
  return allArticles.slice(0, 50).map((item, index) => ({
    id: index + 1,
    title: item.title?.trim() || "Không có tiêu đề",
    link: item.source,
    snippet: item.snippet?.trim() || "Không có mô tả",
    source: extractDomain(item.source),
    date: item.date || null,
    thumbnail: item.thumbnail || null, // ✅ Giữ lại ảnh từ Search API
  }));
}

/** Lấy tên domain gọn từ URL để Gemini dễ đọc */
function extractDomain(url = "") {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url || "Unknown";
  }
}

/**
 * Pipeline chính: Thu thập -> AI phân tích -> In report -> Lưu JSON
 */
async function runDailyReport() {
  console.log("==========================================");
  console.log("🤖  FINSIGHT AI — DAILY MARKET REPORT");
  console.log(`📅  ${new Date().toLocaleString("vi-VN")}`);
  console.log("==========================================\n");

  try {
    // Bước 1: Thu thập tin tức
    const refinedNews = await collectMarketData();

    // Bước 2: Gemini phân tích
    const insights = await analyzeMarketWithAI(refinedNews);

    if (!insights) throw new Error("AI không trả về kết quả hợp lệ.");

    // Bước 3: In báo cáo đẹp ra console
    printReport(insights);

    // Bước 4: Lưu JSON local
    const outputPath = `./reports/report_${Date.now()}.json`;
    fs.mkdirSync("./reports", { recursive: true });
    fs.writeFileSync(
      outputPath,
      JSON.stringify(
        { timestamp: new Date().toISOString(), insights },
        null,
        2,
      ),
    );
    console.log(`💾 Đã lưu báo cáo: ${outputPath}`);

    return insights;
  } catch (error) {
    console.error("\n🔥 LỖI HỆ THỐNG:", error.message);
    process.exit(1);
  }
}

runDailyReport();
