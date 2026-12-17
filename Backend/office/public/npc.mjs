// Hành vi của nhân vật trong văn phòng: đi dạo, làm việc vặt, trò chuyện,
// về ghế khi có việc, và dừng lại chờ lệnh khi Boss đến gần.
import { cellOf, centerOf, findPath, isFree, nearestFree } from './path.mjs';

export const SPEED = 36; // pixel mỗi giây, chậm hơn Boss (62)
export const STOP_RADIUS = 40; // Boss lại gần hơn mức này thì dừng
export const RESUME_RADIUS = 56; // Boss ra xa hơn mức này (và đủ lâu) thì đi tiếp
const RESUME_DELAY = 0.7;
const GLANCES = ['down', 'left', 'right'];

// Ô nhân vật rảnh khi chưa có ai điều động (toạ độ ô: [cột, hàng]).
export const HOMES = { db: [12, 3], be: [11, 9], fe: [2, 6], dp: [11, 11], tt: [4, 11] };

// Chỗ để làm việc vặt, mỗi chỗ một người tại một thời điểm.
export const SPOTS = [
  { id: 'sach-1', cell: [2, 2], dir: 'up', anim: 'read', bubble: '📖', time: [6, 10] },
  { id: 'sach-2', cell: [8, 2], dir: 'up', anim: 'read', bubble: '📖', time: [6, 10] },
  { id: 'dong-ho', cell: [5, 2], dir: 'up', anim: 'stand', bubble: '🕐', time: [2, 4] },
  { id: 'tranh', cell: [12, 2], dir: 'up', anim: 'stand', bubble: '🖼️', time: [3, 5] },
  { id: 'cay-1', cell: [9, 2], dir: 'up', anim: 'stand', bubble: '🌱', time: [3, 5] },
  { id: 'cay-2', cell: [17, 2], dir: 'right', anim: 'stand', bubble: '🌱', time: [3, 5] },
  { id: 'ca-phe-1', cell: [12, 6], dir: 'right', anim: 'stand', bubble: '☕', time: [4, 7] },
  { id: 'ca-phe-2', cell: [17, 5], dir: 'left', anim: 'stand', bubble: '☕', time: [4, 7] },
];
// Ghế ngồi nghỉ: pos là chỗ ngồi (pixel), z là lớp vẽ so với đồ đạc.
// owner: ghế làm việc của người đó, họ có việc thì người khác phải đứng dậy.
const seatAt = (id, x, y, dir, extra) => ({ id, pos: [x, y], dir, ...extra });
export const SIT_SPOTS = [
  seatAt('ghe-go', 56, 126, 'right', { z: 145 }),
  seatAt('sofa-tren-1', 232, 80, 'down', { z: 81 }),
  seatAt('sofa-tren-2', 248, 80, 'down', { z: 81 }),
  seatAt('sofa-trai', 217, 108, 'right', { z: 113 }),
  seatAt('sofa-phai', 263, 108, 'left', { z: 113 }),
  seatAt('sofa-duoi', 240, 123, 'up', { z: 125 }),
];
const SIT_BUBBLES = ['', '💭', '📱', '☕', '😌', '📖'];

// Việc nhỏ làm ngay tại chỗ.
const GESTURES = [
  { bubble: '🥱', anim: 'stand', time: [2, 3] },
  { bubble: '💭', anim: 'stand', time: [2, 4] },
  { bubble: '📱', anim: 'stand', time: [3, 5] },
];

const MODES = ['wait', 'seat', 'meet', 'walk', 'spot', 'approach', 'host', 'chat'];
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isSaved = (n) => isPoint(n?.pos) && MODES.includes(n.mode) && Array.isArray(n.path) && n.path.every(isPoint);

const faceVector = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
const faceTo = (from, to) => faceVector(to[0] - from[0], to[1] - from[1]);
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * seats: { id: { pos, dir } } chỗ ngồi; homes: { id: [cột, hàng] } nơi xuất hiện.
 * update(dt, { states, boss }) trả về { id: { pos, dir, anim, bubble, ready, want } }.
 * anim: walk | stand | read | work | help | sit. meeting = true thì mọi người vào phòng họp.
 */
export function createCrowd({ walk, seats, meetingSeats = {}, homes = HOMES, rand = Math.random, still = false, saved }) {
  const ids = Object.keys(seats);
  const anchors = Object.fromEntries(ids.map((id) => [id, nearestFree(walk, cellOf(seats[id].pos))]));
  const meetAnchors = Object.fromEntries(
    Object.entries(meetingSeats).map(([id, seat]) => [id, nearestFree(walk, cellOf(seat.pos))]),
  );
  const between = ([a, b]) => a + rand() * (b - a);
  const taken = new Map(); // id chỗ → id nhân vật

  const npcs = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        id, pos: centerOf(homes[id]), dir: 'down', path: [], mode: 'wait', timer: rand() * 3,
        spot: null, partner: null, frozen: false, calm: 0, anim: 'stand', bubble: '', want: 'idle',
      },
    ]),
  );
  // Khôi phục từ lần tải trang trước; chỉ dùng khi dữ liệu của mọi nhân vật còn hợp lệ.
  if (ids.every((id) => isSaved(saved?.[id]))) {
    for (const id of ids) {
      Object.assign(npcs[id], saved[id], { id });
      if (npcs[id].spot?.id) taken.set(npcs[id].spot.id, id);
    }
  }
  const assigned = (n) => n.want === 'work' || n.want === 'help';
  const merging = (n) => n.want === 'merge'; // làm xong, ôm hồ sơ vào phòng họp chờ gộp
  // Ghế nghỉ gồm ghế cố định, ghế làm việc và ghế phòng họp (khi không họp).
  const sitSpots = [
    ...SIT_SPOTS,
    ...ids.map((id) => ({ id: `ban-${id}`, owner: id, ...seats[id] })),
    ...Object.entries(meetingSeats).map(([id, s]) => ({ id: `hop-${id}`, ...s })),
  ].map((s) => ({ ...s, sit: true, cell: nearestFree(walk, cellOf(s.pos)), anim: 'sit', time: [8, 18] }));

  /** Rời ghế: bước ra ô trống cạnh đó rồi mới làm việc khác. */
  function standUp(n) {
    const { cell } = n.spot;
    release(n);
    Object.assign(n, { mode: 'walk', anim: 'walk', bubble: '', path: [centerOf(cell)] });
  }

  function release(n) {
    if (n.spot?.id && taken.get(n.spot.id) === n.id) taken.delete(n.spot.id);
    n.spot = null;
    const other = npcs[n.partner];
    n.partner = null;
    if (other?.partner === n.id) {
      other.partner = null;
      if (['host', 'chat', 'approach'].includes(other.mode)) Object.assign(other, { mode: 'wait', timer: 1, path: [] });
    }
  }

  function rest(n, seconds) {
    release(n);
    Object.assign(n, { mode: 'wait', path: [], timer: seconds });
  }

  function goToSeat(n) {
    release(n);
    n.mode = 'seat';
    const route = findPath(walk, cellOf(n.pos), anchors[n.id]) ?? [];
    n.path = [...route, seats[n.id].pos];
  }

  function goToMeeting(n) {
    release(n);
    const route = findPath(walk, cellOf(n.pos), meetAnchors[n.id]) ?? [];
    Object.assign(n, { mode: 'meet', frozen: false, path: [...route, meetingSeats[n.id].pos] });
  }

  /** Đi dọc đường đã định; trả về true nếu vừa di chuyển. */
  function follow(n, dt, speed = SPEED) {
    let left = speed * dt;
    let moved = false;
    while (left > 0 && n.path.length) {
      const [tx, ty] = n.path[0];
      const dx = tx - n.pos[0];
      const dy = ty - n.pos[1];
      const distance = Math.hypot(dx, dy);
      moved = true;
      if (distance > 0.01) n.dir = faceVector(dx, dy);
      if (distance <= left) {
        n.pos = n.path.shift();
        left -= distance;
      } else {
        n.pos = [n.pos[0] + (dx / distance) * left, n.pos[1] + (dy / distance) * left];
        left = 0;
      }
    }
    return moved;
  }

  function trySpot(n) {
    const options = SPOTS.filter((s) => isFree(walk, ...s.cell) && !taken.has(s.id));
    const spot = options[Math.floor(rand() * options.length)];
    const route = spot && findPath(walk, cellOf(n.pos), spot.cell);
    if (!route) return false;
    taken.set(spot.id, n.id);
    Object.assign(n, { mode: 'spot', spot, path: route, timer: null });
    return true;
  }

  function trySit(n) {
    const options = sitSpots.filter(
      (s) => !taken.has(s.id) && !(s.owner && assigned(npcs[s.owner])) && !(s.id.startsWith('hop-') && merging(npcs[s.id.slice(4)] ?? {})),
    );
    const spot = options[Math.floor(rand() * options.length)];
    const route = spot && findPath(walk, cellOf(n.pos), spot.cell);
    if (!route) return false;
    taken.set(spot.id, n.id);
    const bubble = SIT_BUBBLES[Math.floor(rand() * SIT_BUBBLES.length)];
    Object.assign(n, { mode: 'spot', spot: { ...spot, bubble }, path: [...route, spot.pos], timer: null });
    return true;
  }

  function gesture(n) {
    const spot = GESTURES[Math.floor(rand() * GESTURES.length)];
    Object.assign(n, { mode: 'spot', spot, path: [], timer: null });
    return true;
  }

  function tryChat(n) {
    const here = cellOf(n.pos);
    const friends = ids.map((id) => npcs[id]).filter((o) => o !== n && o.mode === 'wait' && !o.frozen && !assigned(o));
    if (!friends.length) return false;
    const friend = friends[Math.floor(rand() * friends.length)];
    const [fc, fr] = cellOf(friend.pos);
    for (const [dx, dy] of NEIGHBORS) {
      if (!isFree(walk, fc + dx, fr + dy)) continue;
      const route = findPath(walk, here, [fc + dx, fr + dy]);
      if (!route) continue;
      Object.assign(n, { mode: 'approach', partner: friend.id, path: route });
      Object.assign(friend, { mode: 'host', partner: n.id, timer: 20 });
      return true;
    }
    return false;
  }

  function tryWander(n) {
    const here = cellOf(n.pos);
    for (let i = 0; i < 8; i++) {
      const cell = [Math.floor(rand() * walk[0].length), Math.floor(rand() * walk.length)];
      if (!isFree(walk, ...cell) || Math.abs(cell[0] - here[0]) + Math.abs(cell[1] - here[1]) < 4) continue;
      const route = findPath(walk, here, cell);
      if (route?.length) {
        Object.assign(n, { mode: 'walk', path: route });
        return true;
      }
    }
    return false;
  }

  function choose(n) {
    const roll = rand();
    const done =
      roll < 0.3 ? trySit(n) : roll < 0.55 ? trySpot(n) : roll < 0.65 ? tryChat(n) : roll < 0.75 ? gesture(n) : false;
    if (!done && !tryWander(n)) n.timer = between([1, 3]);
  }

  function glance(n) {
    n.dir = GLANCES[Math.floor(rand() * GLANCES.length)];
  }

  function tick(n, dt) {
    n.bubble = '';
    switch (n.mode) {
      case 'seat':
        if (follow(n, dt) || n.path.length) {
          n.anim = 'walk';
        } else {
          n.pos = seats[n.id].pos;
          n.dir = n.want === 'help' ? 'down' : seats[n.id].dir;
          n.anim = n.want;
        }
        break;
      case 'meet': // đi họp nhanh hơn đi dạo
        if (follow(n, dt, SPEED * 2) || n.path.length) {
          n.anim = 'walk';
        } else {
          n.dir = meetingSeats[n.id].dir;
          n.anim = 'sit';
        }
        break;
      case 'walk':
        n.anim = 'walk';
        follow(n, dt);
        if (!n.path.length) {
          rest(n, between([1, 3]));
          glance(n);
        }
        break;
      case 'spot':
        if (n.path.length) {
          n.anim = 'walk';
          follow(n, dt);
          break;
        }
        if (n.timer === null) {
          n.timer = between(n.spot.time);
          if (n.spot.dir) n.dir = n.spot.dir;
        }
        n.anim = n.spot.anim;
        n.bubble = n.spot.bubble;
        n.timer -= dt;
        if (n.timer <= 0) {
          if (n.spot.sit) {
            standUp(n);
          } else {
            rest(n, between([1, 2.5]));
            glance(n);
          }
        }
        break;
      case 'approach': {
        const friend = npcs[n.partner];
        if (friend?.mode !== 'host' || friend.partner !== n.id) {
          rest(n, 1);
          break;
        }
        n.anim = 'walk';
        follow(n, dt);
        if (!n.path.length) {
          n.mode = friend.mode = 'chat';
          n.timer = between([3, 5]);
          n.dir = faceTo(n.pos, friend.pos);
          friend.dir = faceTo(friend.pos, n.pos);
        }
        break;
      }
      case 'host':
        n.anim = 'stand';
        n.timer -= dt;
        if (n.timer <= 0) rest(n, 1);
        break;
      case 'chat': {
        const friend = npcs[n.partner];
        n.anim = 'stand';
        n.bubble = '💬';
        if (friend?.mode !== 'chat') {
          rest(n, 1);
        } else if (n.timer !== null && (n.timer -= dt) <= 0) {
          rest(n, between([1, 2.5]));
        }
        break;
      }
      default: // wait
        n.anim = 'stand';
        n.timer -= dt;
        if (n.timer <= 0) choose(n);
    }
  }

  function update(dt, { states = {}, boss = null, meeting = false } = {}) {
    const inMeeting = (n) => (meeting || merging(n)) && meetingSeats[n.id];
    for (const n of Object.values(npcs)) {
      n.want = states[n.id] ?? 'idle';
      // Chủ ghế cần ghế thì người ngồi nhờ đứng dậy.
      for (const other of Object.values(npcs)) {
        if (other === n) continue;
        if ((assigned(n) && other.spot?.owner === n.id) || (merging(n) && other.spot?.id === `hop-${n.id}`)) standUp(other);
      }
      if (inMeeting(n)) {
        if (still) Object.assign(n, { mode: 'meet', path: [], pos: meetingSeats[n.id].pos });
        else if (n.mode !== 'meet') goToMeeting(n);
        continue;
      }
      if (n.mode === 'meet') {
        // Tan họp: rời ghế ra ô trống cạnh bàn rồi sinh hoạt lại.
        Object.assign(n, { mode: 'walk', path: [centerOf(meetAnchors[n.id])] });
      }
      if (assigned(n)) {
        if (still) Object.assign(n, { mode: 'seat', path: [], pos: seats[n.id].pos });
        else if (n.mode !== 'seat') goToSeat(n);
        n.frozen = false;
      } else if (n.mode === 'seat') {
        rest(n, between([0.5, 1.5]));
      }
    }

    for (const n of Object.values(npcs)) {
      if (inMeeting(n)) {
        tick(n, dt);
        continue;
      }
      if (still && !assigned(n)) {
        Object.assign(n, { pos: centerOf(homes[n.id]), mode: 'wait', anim: 'stand', bubble: '', path: [] });
        continue;
      }
      // Boss lại gần: dừng, quay mặt về phía Boss, chờ lệnh.
      if (boss && !assigned(n)) {
        const distance = Math.hypot(boss[0] - n.pos[0], boss[1] - n.pos[1]);
        if (distance < STOP_RADIUS) {
          if (!n.frozen && ['host', 'chat', 'approach'].includes(n.mode)) rest(n, 1);
          n.frozen = true;
          n.calm = 0;
        } else if (n.frozen && distance > RESUME_RADIUS) {
          n.calm += dt;
          if (n.calm >= RESUME_DELAY) {
            n.frozen = false;
            if (n.mode === 'spot' && n.spot?.dir && !n.path.length) n.dir = n.spot.dir;
          }
        }
      }
      if (n.frozen && n.anim === 'sit') continue; // đang ngồi thì cứ ngồi chờ
      if (n.frozen) {
        n.anim = 'stand';
        n.bubble = '';
        n.dir = faceTo(n.pos, boss);
        continue;
      }
      tick(n, dt);
    }

    return Object.fromEntries(
      Object.values(npcs).map((n) => {
        const help = n.anim === 'help';
        return [n.id, {
          pos: help ? [n.pos[0], n.pos[1] + 2] : n.pos,
          dir: n.dir, anim: n.anim, bubble: n.bubble, ready: n.frozen, want: n.want,
          z: n.anim === 'sit' ? n.spot?.z : undefined,
        }];
      }),
    );
  }

  /** Toàn bộ trạng thái, dạng lưu được thành JSON, để truyền lại qua `saved`. */
  const snapshot = () => structuredClone(npcs);

  return { update, snapshot };
}
