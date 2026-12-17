// Phòng họp ở nửa dưới bản đồ: vị trí bàn và chỗ ngồi (pixel, điểm giữa chân).
export const TABLE = { x: 96, y: 240, w: 128, h: 32 };
export const BOSS_SEAT = { pos: [88, 264], dir: 'right' }; // đầu bàn
export const MEETING_SEATS = {
  db: { pos: [136, 244], dir: 'down' },
  be: { pos: [184, 244], dir: 'down' },
  fe: { pos: [136, 284], dir: 'up' },
  tt: { pos: [184, 284], dir: 'up' },
  dp: { pos: [232, 264], dir: 'left' }, // đối diện Boss
};
