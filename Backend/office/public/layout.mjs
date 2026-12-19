// Bản đồ văn phòng: nền vẽ sẵn (pixel/bg.webp) 1184x608, vẽ ở tỉ lệ 2 nên bản đồ logic là 592x304.
// Mọi toạ độ ở đây tính theo pixel logic (một ô = 16). Điểm của nhân vật là điểm giữa chân.
export const T = 16;
export const COLS = 37;
export const ROWS = 19;
export const W = COLS * T;
export const H = ROWS * T;
export const SCALE = 2;

// Sáu bàn máy tính (hai bàn trên, bốn bàn thành cụm); bàn cuối cùng là ghế nghỉ.
// glow là màn hình sáng lên khi vai đó có việc: [x, y, rộng, cao].
export const SEATS = {
  db: { pos: [193, 95], dir: 'up', glow: [174, 52, 38, 15] },
  be: { pos: [257, 95], dir: 'up', glow: [238, 52, 38, 15] },
  fe: { pos: [201, 143], dir: 'up', glow: [182, 112, 38, 14] },
  dp: { pos: [247, 148], dir: 'up', glow: [230, 112, 38, 14] },
  tt: { pos: [201, 189], dir: 'up', glow: [182, 150, 38, 14] },
};

export const BOSS_START = [360, 170]; // sảnh caro, trước phòng họp

// Màn hình trên tường phòng nghỉ, dùng làm bảng trắng ghi chú.
export const BOARD = { x: 348, y: 4, w: 55, h: 27 };

// Đồ vật bấm được trong phòng họp, và chỗ đứng trước mỗi món.
export const TV = { x: 236, y: 199, w: 57, h: 19, stand: [264, 236] };
export const FILES = { x: 386, y: 197, w: 28, h: 26, stand: [392, 236] };

// Phòng Boss ở góc dưới bên phải. Máy tính của Boss: bấm vào, hoặc đứng ở `stand` rồi Enter.
export const PC = { x: 490, y: 164, w: 54, h: 22, stand: [520, 204] };
// Cửa kính vào phòng Boss: chỉ Boss ra vào được, tự mở khi Boss đứng gần.
export const GLASS = { x: 439, y: 167, w: 16, h: 24 };
