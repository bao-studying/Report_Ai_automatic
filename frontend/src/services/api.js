import axios from "axios";

/**
 * Gốc backend (không có /api). Nếu VITE_API_URL kết thúc bằng /api thì bỏ để tránh /api/api/...
 */
export function getApiBaseUrl() {
  const raw = import.meta.env.VITE_API_URL || "http://localhost:10000";
  return String(raw).trim().replace(/\/+$/, "").replace(/\/api$/i, "");
}

const API_BASE_URL = getApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// Debug interceptor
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

// ==================== API FUNCTIONS ====================

export const getReports = async () => {
  const response = await api.get("/api/reports");
  return response.data;
};

export const getReportDetail = async (id) => {
  const response = await api.get(`/api/reports/${id}`);
  return response.data;
};

export const triggerBotManual = async () => {
  const response = await api.post("/api/bot/trigger");
  return response.data;
};

export const updateBotSchedule = async (scheduleData) => {
  const response = await api.post("/api/bot/schedule", scheduleData);
  return response.data;
};

// Login tạm thời (mock)
export const loginUser = async (credentials) => {
  return new Promise((resolve) => setTimeout(() => resolve(true), 800));
};

export default api;
