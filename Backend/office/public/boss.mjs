// Nhân vật Boss do người dùng điều khiển. Toạ độ là điểm giữa chân, tính bằng pixel bản đồ.
import { T, findPath } from './path.mjs';

const SPEED = 62; // pixel mỗi giây
const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};

const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

export function createBoss(walk, start, saved) {
  const ok = isPoint(saved?.pos) && Array.isArray(saved.path) && saved.path.every(isPoint);
  let [x, y] = ok ? saved.pos : start;
  let dir = ok ? saved.dir : 'down';
  let path = ok ? [...saved.path] : [];
  const held = new Set();
  const free = (px, py) => walk[Math.floor(py / T)]?.[Math.floor(px / T)] === '1';

  // Tìm đường theo ô (BFS) tới ô được bấm; không tới được thì giữ đường cũ.
  function walkTo(tx, ty) {
    const found = findPath(walk, [Math.floor(x / T), Math.floor(y / T)], [Math.floor(tx / T), Math.floor(ty / T)]);
    if (found) path = found;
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
    snapshot: () => ({ pos: [x, y], dir, path: [...path] }),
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
