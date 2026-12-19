// Phòng họp ở dưới cùng bản đồ: vị trí bàn và chỗ ngồi (pixel logic, điểm giữa chân).
export const TABLE = { x: 232, y: 239, w: 127, h: 34 };
export const BOSS_SEAT = { pos: [224, 262], dir: 'right' }; // đầu bàn
export const MEETING_SEATS = {
  db: { pos: [272, 246], dir: 'down' },
  be: { pos: [319, 246], dir: 'down' },
  fe: { pos: [271, 281], dir: 'up' },
  tt: { pos: [319, 281], dir: 'up' },
  dp: { pos: [368, 262], dir: 'left' }, // đối diện Boss
};
