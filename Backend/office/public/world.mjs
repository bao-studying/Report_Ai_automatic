// Thế giới văn phòng: MỘT bản mô tả duy nhất (phòng, cửa, đồ đạc) sinh ra cả hình vẽ lẫn lưới đi lại,
// nên tường, cửa và lối đi không bao giờ lệch nhau. Không dùng canvas ở đây để test được trong Node.
import { COLS, ROWS, SEATS, SPARE_SEAT, DESKS, PC, FILES, TV } from './layout.mjs';
import { BOSS_SEAT, MEETING_SEATS, TABLE } from './meeting.mjs';

// Sàn của từng phòng: rect = [cột đầu, hàng đầu, cột cuối, hàng cuối] (gồm cả hai đầu).
export const ROOMS = [
  { id: 'office', kind: 'office', rect: [10, 2, 18, 11] },
  { id: 'lounge', kind: 'lounge', rect: [20, 2, 26, 9] },
  { id: 'lounge2', kind: 'lounge', rect: [27, 2, 32, 6] },
  { id: 'lobby', kind: 'lobby', rect: [20, 10, 26, 11] },
  { id: 'meeting', kind: 'meeting', rect: [10, 14, 26, 17] },
  { id: 'empty', kind: 'empty', rect: [1, 9, 8, 15] },
  { id: 'boss', kind: 'boss', rect: [28, 9, 35, 15], bossOnly: true },
];

// Ô cửa: là sàn đi được nằm xuyên qua tường. axis v = cửa trong tường dọc, h = cửa trong tường ngang.
export const DOORS = [
  { id: 'office-lounge', axis: 'v', cells: [[19, 3], [19, 4]] },
  { id: 'office-lobby', axis: 'v', cells: [[19, 10], [19, 11]] },
  { id: 'office-empty', axis: 'v', cells: [[9, 10], [9, 11]] },
  { id: 'lobby-meeting', axis: 'h', cells: [[20, 12], [21, 12], [20, 13], [21, 13]] },
  { id: 'boss-glass', axis: 'v', glass: true, bossOnly: true, cells: [[27, 10], [27, 11]] },
];

// Đồ đạc. layer: 'wall' vẽ cố định trên nền; 'dyn' xếp lớp theo độ sâu cùng nhân vật.
// block = [cột đầu, hàng đầu, cột cuối, hàng cuối] các ô đồ đạc chiếm, người không đi xuyên được.
const f = (kind, x, y, w, h, block, extra = {}) => ({ kind, x, y, w, h, block, layer: 'dyn', z: y + h, ...extra });
const wall = (kind, x, y, w, h, block) => ({ ...f(kind, x, y, w, h, block), layer: 'wall' });

export const FURNITURE = [
  // Phòng máy tính
  wall('rack', 160, 8, 32, 40, [10, 2, 11, 2]),
  wall('wallscreen', 196, 8, 28, 18, null),
  wall('clock', 224, 6, 16, 16, null),
  wall('bookshelf', 240, 6, 48, 42, [15, 2, 17, 2]),
  f('plant', 288, 26, 16, 22, [18, 2, 18, 2]),
  f('plant', 160, 170, 16, 22, [10, 11, 10, 11]),
  f('locker', 160, 144, 16, 32, [10, 9, 10, 10]),
  f('vending', 288, 144, 16, 32, [18, 9, 18, 10]),
  ...Object.entries(DESKS).map(([id, [x, y]]) =>
    f('desk', x, y, 48, 32, [x / 16, y / 16, x / 16 + 2, y / 16 + 1], { id })),
  ...Object.values(SEATS).map((s) => f('chair', s.pos[0] - 8, s.pos[1] - 16, 16, 18, null, { dir: 'up', z: s.pos[1] })),
  f('chair', SPARE_SEAT[0] - 8, SPARE_SEAT[1] - 16, 16, 18, null, { dir: 'up', z: SPARE_SEAT[1] }),

  // Phòng nghỉ
  f('plant', 320, 26, 16, 22, [20, 2, 20, 2]),
  f('plant', 416, 26, 16, 22, [26, 2, 26, 2]),
  f('plant', 320, 122, 16, 22, [20, 8, 20, 8]),
  f('armchair', 336, 46, 28, 22, [21, 3, 22, 3], { tone: 'dark', z: 60 }),
  f('armchair', 388, 32, 28, 24, [24, 2, 25, 2], { tone: 'cream', z: 46 }),
  f('sofa', 352, 62, 48, 20, [22, 4, 24, 4], { side: 'top', z: 70 }),
  f('sofa', 336, 80, 16, 48, [21, 5, 21, 7], { side: 'left', z: 90 }),
  f('sofa', 400, 80, 16, 48, [25, 5, 25, 7], { side: 'right', z: 90 }),
  f('sofa', 352, 112, 48, 20, [22, 7, 24, 7], { side: 'bottom', z: 120 }),
  f('coffeetable', 360, 86, 32, 22, [22, 5, 24, 6]),
  f('counter', 432, 62, 16, 52, [27, 4, 27, 6]),
  f('arcade', 435, 14, 26, 38, [27, 2, 28, 2], { tone: 0 }),
  f('arcade', 467, 14, 26, 38, [29, 2, 30, 2], { tone: 1 }),
  f('arcade', 499, 14, 26, 38, [31, 2, 32, 2], { tone: 2 }),
  f('stool', 440, 50, 16, 14, null, { z: 60 }),
  f('stool', 472, 50, 16, 14, null, { z: 60 }),
  f('ballrack', 450, 94, 30, 18, [28, 6, 29, 6]),
  f('hoop', 500, 58, 28, 54, [32, 5, 32, 6]),

  // Phòng họp
  wall('meetsign', 164, 199, 52, 18, null),
  wall('tvframe', TV.x - 2, TV.y - 2, TV.w + 4, TV.h + 4, null),
  wall('cabinet', FILES.x, FILES.y, FILES.w, FILES.h, null),
  f('plant', 160, 258, 16, 22, [10, 17, 10, 17]),
  f('plant', 416, 258, 16, 22, [26, 17, 26, 17]),
  ...Object.values(MEETING_SEATS).map((s) =>
    f('chair', s.pos[0] - 8, s.pos[1] - 16, 16, 18, null, { dir: s.dir, z: s.dir === 'up' ? s.pos[1] - 1 : s.pos[1] - 4 })),
  f('chair', BOSS_SEAT.pos[0] - 8, BOSS_SEAT.pos[1] - 16, 16, 18, null, { dir: 'right', big: true, z: BOSS_SEAT.pos[1] - 4 }),
  f('meettable', TABLE.x, TABLE.y, TABLE.w, TABLE.h, [14, 15, 22, 16]),

  // Phòng Boss
  wall('bookshelf', 464, 112, 32, 32, null),
  wall('wallscreen', 504, 118, 44, 20, null),
  wall('rack', 556, 108, 16, 36, null),
  f('chair', PC.x + PC.w / 2 - 8, PC.y - 18, 16, 18, null, { dir: 'down', big: true, z: PC.y - 2 }),
  f('bossdesk', PC.x, PC.y, PC.w, PC.h, [30, 10, 33, 11]),
  f('armchair', 464, 212, 22, 26, [29, 13, 29, 14], { tone: 'dark', side: 'left', z: 232 }),
  f('armchair', 546, 212, 22, 26, [34, 13, 34, 14], { tone: 'dark', side: 'right', z: 232 }),
  f('coffeetable', 498, 222, 32, 18, [31, 14, 32, 14]),
  f('sofa', 490, 238, 48, 18, [31, 15, 33, 15], { side: 'bottom', z: 246 }),
  f('plant', 448, 234, 16, 22, [28, 15, 28, 15]),
  f('plant', 560, 234, 16, 22, [35, 15, 35, 15]),
];

const inRect = (c, r, [c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1;

// Lưới ô: '.' sàn, 'D' cửa, '#' tường, ' ' ngoài bản đồ.
function build() {
  const floor = Array.from({ length: ROWS }, () => Array(COLS).fill(null)); // id phòng hoặc 'door:<id>'
  for (const room of ROOMS) {
    for (let r = room.rect[1]; r <= room.rect[3]; r++)
      for (let c = room.rect[0]; c <= room.rect[2]; c++) floor[r][c] = room.id;
  }
  for (const door of DOORS) for (const [c, r] of door.cells) floor[r][c] = `door:${door.id}`;
  const isFloor = (c, r) => Boolean(floor[r]?.[c]);
  const tiles = Array.from({ length: ROWS }, () => Array(COLS).fill(' '));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isFloor(c, r)) {
        tiles[r][c] = floor[r][c].startsWith('door:') ? 'D' : '.';
        continue;
      }
      let near = false;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) near ||= isFloor(c + dc, r + dr);
      // Tường phía bắc của phòng cao hai ô: thấy được mặt tường.
      near ||= isFloor(c, r + 1) || isFloor(c, r + 2);
      if (near) tiles[r][c] = '#';
    }
  }
  // Lấp chỗ hở lẻ loi giữa hai đoạn tường cùng hàng (vd. cột giữa hai phòng ở sát mép trên).
  for (let r = 0; r < ROWS; r++)
    for (let c = 1; c < COLS - 1; c++)
      if (tiles[r][c] === ' ' && tiles[r][c - 1] === '#' && tiles[r][c + 1] === '#') tiles[r][c] = '#';
  return { floor, tiles };
}

const built = build();
export const FLOOR_AT = built.floor; // [hàng][cột] -> id phòng | 'door:...' | null
export const TILES = built.tiles.map((row) => row.join(''));
export const isWall = (c, r) => TILES[r]?.[c] === '#';
export const isFloorCell = (c, r) => '.D'.includes(TILES[r]?.[c] ?? ' ') && TILES[r]?.[c] !== ' ';

const grid = TILES.map((row) => [...row].map((ch) => (ch === '.' || ch === 'D' ? '1' : '0')));
for (const item of FURNITURE) {
  if (!item.block) continue;
  for (let r = item.block[1]; r <= item.block[3]; r++)
    for (let c = item.block[0]; c <= item.block[2]; c++) if (grid[r]?.[c]) grid[r][c] = '0';
}
/** Lưới đi được của Boss: '1' đi được, '0' không. */
export const WALK = grid.map((row) => row.join(''));

// Nhân vật khác không vào được phòng Boss và cửa kính của nó.
const closed = grid.map((row) => [...row]);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const id = FLOOR_AT[r][c];
    const bossOnly = ROOMS.some((room) => room.id === id && room.bossOnly) || DOORS.some((d) => `door:${d.id}` === id && d.bossOnly);
    if (bossOnly) closed[r][c] = '0';
  }
}
export const NPC_WALK = closed.map((row) => row.join(''));

export const roomKindAt = (c, r) => ROOMS.find((room) => room.id === FLOOR_AT[r]?.[c])?.kind ?? null;
export { inRect };
