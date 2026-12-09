// Gửi mail qua Gmail SMTP
const nodemailer = require("nodemailer");

let transporter = null;

const isMailConfigured = () =>
  Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

function getTransporter() {
  transporter ??= nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      // Google hiển thị App Password có dấu cách, bỏ đi trước khi dùng
      pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, ""),
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  return transporter;
}

async function sendOtpMail(to, code, purpose) {
  const action = purpose === "register" ? "đăng ký tài khoản" : "đặt lại mật khẩu";
  await getTransporter().sendMail({
    from: `"FinSight AI" <${process.env.GMAIL_USER}>`,
    to,
    subject: `${code} là mã xác thực FinSight AI`,
    text: `Mã ${action} của bạn: ${code}\nMã có hiệu lực trong 5 phút.\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
  });
}

module.exports = { isMailConfigured, sendOtpMail };
