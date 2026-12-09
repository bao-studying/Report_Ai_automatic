// Gửi mail qua API HTTPS của Brevo (không dùng cổng SMTP)
const axios = require("axios");

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

const isMailConfigured = () =>
  Boolean(process.env.BREVO_API_KEY && process.env.SENDER_EMAIL);

async function sendMail(to, subject, textContent) {
  try {
    await axios.post(
      BREVO_URL,
      {
        sender: { name: "FinSight AI", email: process.env.SENDER_EMAIL.trim() },
        to: [{ email: to }],
        subject,
        textContent,
      },
      {
        headers: { "api-key": process.env.BREVO_API_KEY.trim(), accept: "application/json" },
        timeout: 15000,
      },
    );
  } catch (err) {
    // Chỉ giữ lý do Brevo trả về, không để lộ header chứa API key
    const reason = err.response?.data?.message || err.message;
    throw new Error(`Brevo ${err.response?.status || ""}: ${reason}`);
  }
}

function sendOtpMail(to, code, purpose) {
  const action = purpose === "register" ? "đăng ký tài khoản" : "đặt lại mật khẩu";
  return sendMail(
    to,
    `${code} là mã xác thực FinSight AI`,
    `Mã ${action} của bạn: ${code}\nMã có hiệu lực trong 5 phút.\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
  );
}

const sendTestMail = (to) =>
  sendMail(to, "FinSight AI: mail thử", "Cấu hình gửi mail đang hoạt động.");

module.exports = { isMailConfigured, sendOtpMail, sendTestMail };
