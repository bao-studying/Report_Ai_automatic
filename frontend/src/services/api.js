import axios from "axios";

/**
 * Gốc backend (không có /api). Nếu VITE_API_URL kết thúc bằng /api thì bỏ để tránh /api/api/...
 */
export function getApiBaseUrl() {
  // Bản deploy được chính backend phục vụ nên mặc định dùng cùng domain
  const raw =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:10000" : window.location.origin);
  return String(raw).trim().replace(/\/+$/, "").replace(/\/api$/i, "");
}

const API_BASE_URL = getApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// ==================== ĐĂNG NHẬP ====================
// Giữ trong sessionStorage: đóng tab là phải đăng nhập lại
const STORAGE_KEY = "finsight_auth";
// "Ghi nhớ đăng nhập" giữ trong localStorage, chỉ chứa mã có hạn, không chứa mật khẩu
const REMEMBER_KEY = "finsight_remember";

function readStored() {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(REMEMBER_KEY),
    );
  } catch {
    return null;
  }
}

let credentials = readStored();

export const getCredentials = () => credentials;

export function logout() {
  credentials = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // trình duyệt chặn storage: bỏ qua
  }
}

function toBasicHeader({ username, password }) {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

// Debug interceptor
api.interceptors.request.use((config) => {
  if (credentials) config.headers.Authorization = toBasicHeader(credentials);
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

export const getStatus = async () => {
  const response = await api.get("/api/status");
  return response.data;
};

export const sendOtp = async (data) => {
  const response = await api.post("/api/auth/send-otp", data);
  return response.data;
};

export const verifyOtp = async (data) => {
  const response = await api.post("/api/auth/verify-otp", data);
  return response.data;
};

export const loginUser = async ({ username, password, remember }) => {
  credentials = { username, password };
  try {
    await getStatus(); // sai mật khẩu → server trả 401
  } catch (err) {
    credentials = null;
    throw err;
  }
  if (remember) {
    try {
      const { token } = (await api.post("/api/remember")).data;
      credentials = { username, password: token };
    } catch {
      remember = false; // không cấp được mã thì vẫn đăng nhập như thường
    }
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
    if (remember) localStorage.setItem(REMEMBER_KEY, JSON.stringify(credentials));
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // trình duyệt chặn storage: chỉ giữ trong bộ nhớ
  }
};



// ==================== TÀI KHOẢN & QUẢN TRỊ ====================
export const getMe = async () => (await api.get("/api/me")).data;
export const getAdminUsers = async () => (await api.get("/api/admin/users")).data;
export const updateAdminUser = async (id, data) =>
  (await api.patch(`/api/admin/users/${id}`, data)).data;
export const deleteAdminUser = async (id) =>
  (await api.delete(`/api/admin/users/${id}`)).data;
export const getAdminConfig = async () => (await api.get("/api/admin/config")).data;
export const saveAdminConfig = async (key, value) =>
  (await api.put(`/api/admin/config/${key}`, { value })).data;
export const removeAdminConfig = async (key) =>
  (await api.delete(`/api/admin/config/${key}`)).data;
export const sendTestEmail = async () => (await api.post("/api/admin/test-email")).data;

export default api;
