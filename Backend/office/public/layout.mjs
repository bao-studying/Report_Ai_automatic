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

// Vật cao trong ảnh nền: cắt đúng khoảng ảnh đó vẽ lại phía trên nhân vật khi nhân vật đứng sau nó.
// [x, y, rộng, cao] theo pixel logic; z là hàng chân của vật (nhân vật có chân thấp hơn z thì đứng trước).
export const OCCLUDERS = [
  { box: [312, 127, 18, 29], z: 156 }, // cây phòng nghỉ, trái
  { box: [420, 125, 19, 25], z: 150 }, // cây phòng nghỉ, phải
  { box: [312, 17, 18, 28], z: 45 }, // cây góc trên trái phòng nghỉ
  { box: [425, 19, 12, 24], z: 43 }, // cây góc trên phải phòng nghỉ
  { box: [154, 12, 14, 28], z: 40 }, // cây phòng máy tính, trên trái
  { box: [281, 12, 14, 28], z: 40 }, // cây phòng máy tính, trên phải
  { box: [154, 131, 14, 23], z: 154 }, // cây phòng máy tính, dưới trái
  { box: [456, 227, 14, 28], z: 255 }, // cây phòng Boss, trái
  { box: [562, 227, 13, 28], z: 255 }, // cây phòng Boss, phải
  { box: [492, 60, 23, 48], z: 108 }, // trụ rổ bóng
  { box: [232, 239, 127, 34], z: 273 }, // bàn họp che người ngồi phía sau
];
