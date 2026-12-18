// Tìm đường trên lưới ô của bản đồ (walk.json), dùng chung cho Boss và nhân vật.
export const T = 16;

export const isFree = (walk, col, row) => walk[row]?.[col] === '1';
export const cellOf = ([x, y]) => [Math.floor(x / T), Math.floor(y / T)];
/** Điểm giữa chân nhân vật khi đứng trong một ô. */
export const centerOf = ([col, row]) => [col * T + 8, row * T + 12];

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Đường đi ngắn nhất (BFS) từ ô `from` tới ô `to`.
 * Trả về danh sách điểm giữa các ô cần đi qua (không gồm ô xuất phát),
 * hoặc null nếu không tới được. Ô xuất phát không cần đi được (vd. đang ngồi ghế).
 */
export function findPath(walk, from, to) {
  const key = (cell) => `${cell[0]},${cell[1]}`;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (key(cell) === key(to)) {
      const path = [];
      for (let c = cell; prev.get(key(c)); c = prev.get(key(c))) path.unshift(centerOf(c));
      return path;
    }
    for (const [dx, dy] of STEPS) {
      const next = [cell[0] + dx, cell[1] + dy];
      if (!isFree(walk, next[0], next[1]) || prev.has(key(next))) continue;
      prev.set(key(next), cell);
      queue.push(next);
    }
  }
  return null;
}

/** Ô đi được gần `cell` nhất (để dắt nhân vật tới sát ghế rồi bước nốt). */
export function nearestFree(walk, cell) {
  let best = null;
  let bestDistance = Infinity;
  walk.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      if (!isFree(walk, col, row)) continue;
      const distance = (col - cell[0]) ** 2 + (row - cell[1]) ** 2;
      if (distance < bestDistance) [best, bestDistance] = [[col, row], distance];
    }
  });
  return best;
}

// Phòng Boss (cửa kính ở cột 27-28, hàng 10-11, và các ô sau đó) chỉ Boss vào được: nhân vật khác coi đó là tường.
export const BOSS_ROOM_FROM_COL = 28;
export const BOSS_ROOM_FROM_ROW = 10;
export const closeBossRoom = (walk) =>
  walk.map((row, r) => (r < BOSS_ROOM_FROM_ROW ? row : row.slice(0, BOSS_ROOM_FROM_COL).padEnd(row.length, '0')));
