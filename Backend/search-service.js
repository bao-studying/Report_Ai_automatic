/**
 * search-service.js
 * Cơ chế thác đổ (Waterfall): Tavily -> Exa -> Serper
 * Nếu một API hết quota / lỗi -> tự động chuyển sang API tiếp theo
 */

const axios = require("axios");

const delay = (ms) => new Promise((res) => setTimeout(res, ms));

// Danh sách API theo thứ tự ưu tiên
const API_PROVIDERS = [
  { name: "Tavily", envKey: "TAVILY_API_KEY", fetch: fetchTavily },
  { name: "Exa", envKey: "EXA_API_KEY", fetch: fetchExa },
  { name: "Serper", envKey: "SERPER_API_KEY", fetch: fetchSerper },
];

// --- Tavily Search -----------------------------------------------------------
async function fetchTavily(query, apiKey) {
  const res = await axios.post(
    "https://api.tavily.com/search",
    {
      api_key: apiKey,
      query,
      search_depth: "basic",
      include_answer: false,
      max_results: 10,
      topic: "news",
    },
    { timeout: 12000 },
  );
  return (res.data.results || []).map((item) => ({
    title: item.title || "",
    source: item.url || "",
    snippet: item.content?.slice(0, 300) || "",
    date: item.published_date || null,
    thumbnail: item.image || null,
  }));
}

// --- Exa Search -------------------------------------------------------------
async function fetchExa(query, apiKey) {
  const res = await axios.post(
    "https://api.exa.ai/search",
    {
      query,
      numResults: 10,
      type: "neural",
      useAutoprompt: true,
      category: "news",
      contents: { text: { maxCharacters: 300 } },
    },
    {
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      timeout: 12000,
    },
  );
  return (res.data.results || []).map((item) => ({
    title: item.title || "",
    source: item.url || "",
    snippet: item.text?.slice(0, 300) || "",
    date: item.publishedDate || null,
    thumbnail: item.image || null,
  }));
}

// --- Serper Search ----------------------------------------------------------
async function fetchSerper(query, apiKey) {
  const res = await axios.post(
    "https://google.serper.dev/news",
    { q: query, gl: "vn", hl: "vi", num: 10, tbs: "qdr:w2" },
    {
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      timeout: 12000,
    },
  );
  return (res.data.news || []).map((item) => ({
    title: item.title || "",
    source: item.link || "",
    snippet: item.snippet || "",
    date: item.date || null,
    thumbnail: item.imageUrl || null,
  }));
}

// --- Phân loại lỗi cần fallback ---------------------------------------------
function isQuotaOrAuthError(err) {
  const status = err.response?.status;
  const msg = (err.response?.data?.message || err.message || "").toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    status === 429 ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("unauthorized") ||
    msg.includes("forbidden") ||
    msg.includes("exceeded") ||
    msg.includes("invalid api")
  );
}

// --- Hàm chính: Waterfall Fallback ------------------------------------------
/**
 * Thử từng API theo thứ tự TAVILY -> EXA -> SERPER
 * Hết quota / lỗi auth -> chuyển API tiếp theo tự động
 * @param {string} query
 * @returns {Array} mảng { title, source, snippet, date }
 */
async function fetchNewsWithFallback(query) {
  for (const provider of API_PROVIDERS) {
    const apiKey = process.env[provider.envKey];

    if (!apiKey) {
      console.log(`      ⏭️  ${provider.name}: Chưa cấu hình key, bỏ qua.`);
      continue;
    }

    try {
      console.log(`      🔑 Đang dùng: [${provider.name}]`);
      const results = await provider.fetch(query, apiKey);

      if (results.length === 0) {
        console.warn(
          `      ⚠️  ${provider.name}: Trả về 0 kết quả, thử API tiếp...`,
        );
        continue;
      }

      console.log(`      ✅ ${provider.name}: OK — ${results.length} bài`);
      return results;
    } catch (err) {
      const status = err.response?.status || "ERR";
      const reason = err.response?.data?.message || err.message;

      if (isQuotaOrAuthError(err)) {
        console.warn(
          `      ❌ ${provider.name} [${status}] Quota/Auth lỗi -> fallback tiếp`,
        );
        console.warn(`         ${reason}`);
      } else {
        console.warn(
          `      ❌ ${provider.name} [${status}] Lỗi kết nối -> fallback tiếp`,
        );
        console.warn(`         ${reason}`);
      }
      await delay(400);
    }
  }

  throw new Error(
    "Tất cả Search API đều thất bại (Tavily, Exa, Serper). Kiểm tra .env",
  );
}

module.exports = { fetchNewsWithFallback };
