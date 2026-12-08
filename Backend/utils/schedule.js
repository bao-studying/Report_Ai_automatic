// Tính giờ chạy theo giờ Việt Nam (UTC+7, không có giờ mùa hè)
const VN_OFFSET_MS = 7 * 3600000;
const DAY_MS = 24 * 3600000;

const isValidRunTime = (value) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Số ms từ `now` đến lần kế tiếp đồng hồ VN chỉ runTime */
function msUntilNext(runTime, now = Date.now()) {
  const [h, m] = runTime.split(":").map(Number);
  const target = (h * 60 + m) * 60000;
  const sinceMidnight = (now + VN_OFFSET_MS) % DAY_MS;
  return ((target - sinceMidnight + DAY_MS - 1) % DAY_MS) + 1;
}

/** Thời điểm (epoch ms) của lượt gần nhất đã qua */
const previousSlot = (runTime, now = Date.now()) =>
  now + msUntilNext(runTime, now) - DAY_MS;

module.exports = { isValidRunTime, msUntilNext, previousSlot };
