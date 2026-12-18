// Bản đồ văn phòng: toàn bộ không gian được vẽ bằng code (world.mjs, paint.mjs), tỉ lệ 2 nên bản đồ logic là 592x304.
// Mọi toạ độ ở đây tính theo pixel logic (một ô = 16). Điểm của nhân vật là điểm giữa chân.
export const T = 16;
export const COLS = 37;
export const ROWS = 19;
export const W = COLS * T;
export const H = ROWS * T;
export const SCALE = 2;

// Sáu bàn máy tính (hai bàn trên, bốn bàn thành cụm); bàn cuối cùng là ghế nghỉ.
// Bàn rộng 48, cao 32 (ba ô x hai ô); ghế ở ô ngay dưới bàn.
// glow là màn hình sáng lên khi vai đó có việc: [x, y, rộng, cao].
export const DESKS = {
  db: [176, 48], be: [240, 48], fe: [176, 96], dp: [240, 96], tt: [176, 144], spare: [240, 144],
};
const seat = (id) => [DESKS[id][0] + 24, DESKS[id][1] + 46];
const glow = (id) => [DESKS[id][0] + 7, DESKS[id][1] + 2, 34, 11];
export const SEATS = Object.fromEntries(
  ['db', 'be', 'fe', 'dp', 'tt'].map((id) => [id, { pos: seat(id), dir: 'up', glow: glow(id) }]),
);
export const SPARE_SEAT = seat('spare');

export const BOSS_START = [360, 170]; // sảnh caro, trước phòng họp

// Màn hình trên tường phòng nghỉ, dùng làm bảng trắng ghi chú.
export const BOARD = { x: 348, y: 4, w: 55, h: 27 };

// Đồ vật bấm được trong phòng họp, và chỗ đứng trước mỗi món.
export const TV = { x: 236, y: 199, w: 57, h: 19, stand: [264, 236] };
export const FILES = { x: 386, y: 197, w: 28, h: 26, stand: [392, 236] };

// Phòng Boss ở góc dưới bên phải. Máy tính của Boss: bấm vào, hoặc đứng ở `stand` rồi Enter.
export const PC = { x: 482, y: 162, w: 60, h: 26, stand: [512, 204] };
// Cửa kính vào phòng Boss: chỉ Boss ra vào được, tự mở khi Boss đứng gần.
export const GLASS = { x: 432, y: 160, w: 16, h: 32 };
