import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:10000/api";
export const getReports = async () => {
  const response = await axios.get(`${API_URL}/reports`);
  return response.data;
};

export const getReportDetail = async (id) => {
  const response = await axios.get(`${API_URL}/reports/${id}`);
  return response.data;
};

// --- CÁC API MỚI CHO HỆ THỐNG ĐIỀU KHIỂN ---

// Đăng nhập giả định (Bạn có thể thay bằng JWT auth thật sau này)
export const loginUser = async (credentials) => {
  // Thay đổi logic gọi API auth thật của bạn ở đây
  // Tạm thời mock trả về true nếu có nhập
  return new Promise((resolve) => setTimeout(() => resolve(true), 1000));
};

// Kích hoạt bot chạy thủ công ngay lập tức
export const triggerBotManual = async () => {
  const response = await axios.post(`${API_URL}/bot/trigger`);
  return response.data;
};

// Cập nhật cài đặt hẹn giờ cho bot
export const updateBotSchedule = async (scheduleData) => {
  const response = await axios.post(`${API_URL}/bot/schedule`, scheduleData);
  return response.data;
};

