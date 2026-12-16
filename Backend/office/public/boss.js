// Nhân vật Boss do người dùng điều khiển. Toạ độ là điểm giữa chân, tính bằng pixel bản đồ.
const T = 16;
const SPEED = 62; // pixel mỗi giây
const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};

export function createBoss(walk, start) {
  let [x, y] = start;
  let dir = 'down';
  let path = [];
  const held = new Set();
  const free = (px, py) => walk[Math.floor(py / T)]?.[Math.floor(px / T)] === '1';
  const center = ([c, r]) => [c * T + 8, r * T + 12];

  // Tìm đường theo ô (BFS) tới ô được bấm.
  function walkTo(tx, ty) {
    const from = [Math.floor(x / T), Math.floor(y / T)];
    const goal = [Math.floor(tx / T), Math.floor(ty / T)];
    const key = String;
    const prev = new Map([[key(from), null]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      if (key(cell) === key(goal)) {
        path = [];
        for (let c = cell; prev.get(key(c)); c = prev.get(key(c))) path.unshift(center(c));
        return;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = [cell[0] + dx, cell[1] + dy];
        if (walk[next[1]]?.[next[0]] !== '1' || prev.has(key(next))) continue;
        prev.set(key(next), cell);
        queue.push(next);
      }
    }
  }

  function step(seconds) {
    let dx = 0;
    let dy = 0;
    for (const code of held) {
      dx += KEYS[code][0];
      dy += KEYS[code][1];
    }
    const far = SPEED * seconds;
    if (dx || dy) {
      path = [];
    } else if (path.length) {
      const [tx, ty] = path[0];
      if (Math.hypot(tx - x, ty - y) <= far) {
        [x, y] = path.shift();
        return true;
      }
      dx = Math.abs(tx - x) > 0.5 ? Math.sign(tx - x) : 0;
      dy = Math.abs(ty - y) > 0.5 ? Math.sign(ty - y) : 0;
    }
    if (!dx && !dy) return false;
    dir = dx ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    const length = Math.hypot(dx, dy);
    const nx = x + (dx / length) * far;
    const ny = y + (dy / length) * far;
    // Xét riêng từng trục để trượt dọc theo tường.
    if (free(nx, y)) x = nx;
    if (free(x, ny)) y = ny;
    return true;
  }

  return {
    step,
    walkTo,
    press(code) {
      if (!KEYS[code]) return false;
      held.add(code);
      return true;
    },
    release(code) { held.delete(code); },
    stop() { held.clear(); },
    get pos() { return [x, y]; },
    get dir() { return dir; },
  };
}
