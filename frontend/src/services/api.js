import axios from "axios";

// Base URL không nên có /api ở cuối
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:10000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // Tăng timeout vì bot có thể chạy lâu
});

// Thêm interceptor để debug dễ hơn (tùy chọn)
api.interceptors.request.use((config) => {
  console.log(`🌐 API Request: ${config.method.toUpperCase()} ${config.url}`);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error("❌ API Error:", error.response?.data || error.message);
    return Promise.reject(error);
  },
);

// === EXPORT CÁC HÀM ===
export const getReports = async () => {
  const response = await api.get("/api/reports");
  return response.data;
};

export const getReportDetail = async (id) => {
  const response = await api.get(`/api/reports/${id}`);
  return response.data;
};

export const loginUser = async (credentials) => {
  // Hiện tại bạn đang mock, sau này có thể thay bằng API thật
  return new Promise((resolve) => setTimeout(() => resolve(true), 800));
};

export const triggerBotManual = async () => {
  const response = await api.post("/api/bot/trigger");
  return response.data;
};

export const updateBotSchedule = async (scheduleData) => {
  const response = await api.post("/api/bot/schedule", scheduleData);
  return response.data;
};

export default api;
