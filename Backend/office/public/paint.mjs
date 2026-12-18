// Vẽ văn phòng bằng code (không dùng ảnh nền). Mọi hàm nhận ctx đã scale sẵn, toạ độ là pixel logic (ô = 16).
import { COLS, ROWS, T, W, H, GLASS, TV, FILES } from './layout.mjs';
import { DOORS, FLOOR_AT, FURNITURE, ROOMS, TILES, roomKindAt } from './world.mjs';

const R = (g, c, x, y, w, h) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const isWallAt = (c, r) => TILES[r]?.[c] === '#';
const facedAt = (c, r) =>
  isWallAt(c, r) && (isFloorAt(c, r + 1) || (isWallAt(c, r + 1) && isFloorAt(c, r + 2)));
const isFloorAt = (c, r) => TILES[r]?.[c] === '.' || TILES[r]?.[c] === 'D';
// Số ngẫu nhiên cố định theo ô, để vân đá luôn giống nhau mỗi lần tải.
const noise = (a, b) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const FLOOR = {
  office: ['#262b3a', '#2a3042', '#1f2331'],
  lounge: ['#1e212b', '#222632', '#2d3340'],
  lobby: ['#e9ecf2', '#141720', '#9aa3b5'],
  meeting: ['#20242f', '#242936', '#3a4358'],
  empty: ['#1d212c', '#212633', '#334055'],
  boss: ['#1f222c', '#242836', '#4a4126'],
};

function floorCell(g, c, r, kind, doorId) {
  const x = c * T;
  const y = r * T;
  if (doorId) {
    R(g, '#3a4156', x, y, T, T);
    R(g, '#454d66', x + 1, y + 1, T - 2, T - 2);
    R(g, '#2b3144', x, y + T / 2 - 1, T, 1);
    return;
  }
  const [a, b, line] = FLOOR[kind] ?? FLOOR.office;
  if (kind === 'lobby') {
    R(g, (c + r) % 2 ? a : b, x, y, T, T);
    return;
  }
  R(g, (c + r) % 2 ? a : b, x, y, T, T);
  R(g, line, x, y, T, 1);
  R(g, line, x, y, 1, T);
  if (kind === 'lounge' || kind === 'meeting') {
    // vân đá cẩm thạch
    const n = noise(c, r);
    if (n > 0.55) R(g, 'rgba(255,255,255,0.05)', x + Math.floor(n * 8), y + Math.floor(noise(r, c) * 10), 6, 1);
    if (n < 0.2) R(g, 'rgba(255,255,255,0.04)', x + 3, y + 5, 1, 7);
  }
}

// Mặt tường nhìn từ phía nam: hai ô cao, đỉnh tường sáng hơn.
function faceCell(g, c, r, top, bottom) {
  const x = c * T;
  const y = r * T;
  R(g, '#303650', x, y, T, T);
  R(g, '#383f5b', x, y, T, T / 2);
  R(g, 'rgba(255,255,255,0.04)', x, y + 7, T, 1);
  R(g, 'rgba(0,0,0,0.22)', x + T - 1, y, 1, T);
  if (top) {
    R(g, '#59627f', x, y, T, 4);
    R(g, '#6f7a9a', x, y, T, 1);
    R(g, '#1c2030', x, y + 4, T, 1);
  }
  if (bottom) {
    R(g, '#1b1f2e', x, y + T - 3, T, 3);
    R(g, '#454d68', x, y + T - 3, T, 1);
  }
}

// Đỉnh tường (nhìn từ trên xuống).
function capCell(g, c, r) {
  const x = c * T;
  const y = r * T;
  R(g, '#242938', x, y, T, T);
  R(g, '#2d3347', x + 1, y + 1, T - 2, T - 2);
  const edge = '#58617e';
  if (!isWallAt(c, r - 1)) R(g, edge, x, y, T, 1);
  if (!isWallAt(c - 1, r)) R(g, edge, x, y, 1, T);
  if (!isWallAt(c + 1, r)) R(g, '#1a1d29', x + T - 1, y, 1, T);
  if (!isWallAt(c, r + 1)) R(g, '#1a1d29', x, y + T - 1, T, 1);
}

function doorFrames(g) {
  for (const d of DOORS) {
    const xs = d.cells.map((p) => p[0]);
    const ys = d.cells.map((p) => p[1]);
    const x0 = Math.min(...xs) * T;
    const x1 = (Math.max(...xs) + 1) * T;
    const y0 = Math.min(...ys) * T;
    const y1 = (Math.max(...ys) + 1) * T;
    if (d.axis === 'v') {
      // cửa trong tường dọc: khung trên và dưới
      for (const y of [y0 - 3, y1 - 1]) {
        R(g, '#8d97b3', x0, y, T, 4);
        R(g, '#c9d2ea', x0, y, T, 1);
        R(g, d.bossOnly ? '#ffcf5a' : '#5ad2ff', x0 + 2, y + 2, T - 4, 1);
      }
      if (!d.glass) {
        // hai cánh kính trượt, thu gọn vào hai bên
        R(g, 'rgba(150,220,255,0.45)', x0 + 2, y0 + 1, T - 4, 3);
        R(g, 'rgba(150,220,255,0.45)', x0 + 2, y1 - 5, T - 4, 3);
      }
    } else {
      for (const x of [x0 - 2, x1 - 2]) {
        R(g, '#8d97b3', x, y0, 4, y1 - y0);
        R(g, '#c9d2ea', x, y0, 1, y1 - y0);
        R(g, '#5ad2ff', x + 2, y0 + 2, 1, y1 - y0 - 4);
      }
      // hai cánh cửa đôi mở sang hai bên
      R(g, '#aab3c9', x0 + 1, y0, 3, y1 - y0);
      R(g, '#aab3c9', x1 - 4, y0, 3, y1 - y0);
      R(g, '#7e89a6', x0 + 3, y0, 1, y1 - y0);
      R(g, '#7e89a6', x1 - 4, y0, 1, y1 - y0);
    }
  }
}

function text(g, str, x, y, size, color, align = 'center') {
  g.font = `700 ${size}px system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(str, x, y);
  g.textBaseline = 'alphabetic';
}

function rugs(g) {
  // thảm phòng nghỉ
  R(g, '#5a3b46', 330, 62, 96, 80);
  R(g, '#6e4756', 333, 65, 90, 74);
  R(g, '#5a3b46', 337, 69, 82, 66);
  R(g, '#7d5364', 340, 72, 76, 60);
  // thảm phòng Boss
  R(g, '#3a2f1c', 478, 202, 76, 50);
  R(g, '#5a4a28', 480, 204, 72, 46);
  R(g, '#3a2f1c', 484, 208, 64, 38);
  // dây cáp dưới sàn phòng máy
  R(g, '#1a1d27', 228, 48, 8, 144);
  R(g, '#3b4560', 230, 48, 1, 144);
  R(g, '#1a1d27', 160, 90, 144, 5);
  R(g, '#1a1d27', 160, 138, 144, 5);
  R(g, '#3b4560', 160, 91, 144, 1);
  R(g, '#3b4560', 160, 139, 144, 1);
  R(g, '#566384', 227, 89, 10, 7);
  R(g, '#566384', 227, 137, 10, 7);
  // viền sáng phòng họp và phòng trống
  g.strokeStyle = '#5ad2ff';
  g.globalAlpha = 0.5;
  g.lineWidth = 1;
  g.strokeRect(168.5, 232.5, 256, 50);
  g.strokeRect(24.5, 152.5, 96, 96);
  g.globalAlpha = 1;
  for (const [x, y] of [[168, 232], [424, 232], [168, 282], [424, 282], [24, 152], [120, 152], [24, 248], [120, 248]]) R(g, '#b8e8ff', x - 1, y - 1, 3, 3);
}

function wallDecor(g) {
  // ánh đèn trần
  R(g, '#e9f4ff', 176, 33, 40, 1);
  R(g, '#e9f4ff', 240, 33, 40, 1);
  R(g, '#ffd9a0', 336, 33, 180, 1);
  text(g, 'PHÒNG TRỐNG', 76, 125, 8, '#c9d4f0');
  text(g, 'PHÒNG BOSS', 512, 247, 7, '#e8c872');
}

function drawFurniture(g, item, t) {
  KINDS[item.kind]?.(g, item, t);
}

// ---- đồ đạc ----
const plant = (g, { x, y }) => {
  R(g, 'rgba(0,0,0,0.25)', x + 2, y + 20, 12, 2);
  R(g, '#6e4f3b', x + 4, y + 14, 8, 8);
  R(g, '#8a634a', x + 4, y + 14, 8, 2);
  for (const [dx, dy, w, h, c] of [[2, 4, 6, 10, '#2d8a4b'], [8, 2, 6, 12, '#3aa65e'], [5, 0, 6, 10, '#47b86c'], [1, 8, 4, 6, '#23723c'], [11, 8, 4, 6, '#23723c']]) R(g, c, x + dx, y + dy, w, h);
};

const KINDS = {
  plant,
  rack(g, { x, y, w, h }, t) {
    for (let i = 0; i < w / 16; i++) {
      const rx = x + i * 16;
      R(g, '#1b1f2b', rx + 1, y, 14, h);
      R(g, '#2c3347', rx + 2, y + 1, 12, h - 2);
      for (let k = 0; k < 5; k++) {
        R(g, '#171a24', rx + 3, y + 3 + k * 7, 10, 5);
        const on = Math.sin(t / 300 + k * 2 + i * 5) > -0.4;
        R(g, on ? '#6bf29a' : '#2f6b48', rx + 4, y + 5 + k * 7, 2, 1);
        R(g, k % 2 ? '#5ad2ff' : '#ffb34d', rx + 8, y + 5 + k * 7, 2, 1);
      }
    }
  },
  wallscreen(g, { x, y, w, h }) {
    R(g, '#10131c', x, y, w, h);
    R(g, '#16415c', x + 1, y + 1, w - 2, h - 2);
    for (let i = 0; i < 4; i++) R(g, '#5ad2ff', x + 3, y + 3 + i * 3, 6 + ((i * 7) % 12), 1);
    R(g, '#6bf29a', x + w - 9, y + h - 6, 2, 4);
    R(g, '#6bf29a', x + w - 6, y + h - 9, 2, 7);
  },
  clock(g, { x, y }, t) {
    R(g, '#10131c', x + 2, y, 12, 16);
    g.fillStyle = '#10131c';
    g.beginPath();
    g.arc(x + 8, y + 8, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9edf7';
    g.beginPath();
    g.arc(x + 8, y + 8, 6.5, 0, Math.PI * 2);
    g.fill();
    const d = new Date(t ? Date.now() : 0);
    const a = (d.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    const b = (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    g.strokeStyle = '#10131c';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 8, y + 8);
    g.lineTo(x + 8 + Math.cos(a) * 5, y + 8 + Math.sin(a) * 5);
    g.moveTo(x + 8, y + 8);
    g.lineTo(x + 8 + Math.cos(b) * 3.5, y + 8 + Math.sin(b) * 3.5);
    g.stroke();
  },
  bookshelf(g, { x, y, w, h }) {
    R(g, '#3d2f27', x, y, w, h);
    R(g, '#59463a', x + 1, y + 1, w - 2, h - 2);
    const rows = Math.floor(h / 11);
    for (let r = 0; r < rows; r++) {
      const sy = y + 2 + r * 11;
      R(g, '#2e231d', x + 1, sy + 9, w - 2, 2);
      for (let b = 0; b < w - 4; b += 3) {
        const bh = 6 + Math.floor(noise(b + x, r) * 3);
        R(g, ['#c0563f', '#3f78c0', '#d9b34a', '#4fa36b', '#8a5bb5'][Math.floor(noise(b, r + x) * 5)], x + 2 + b, sy + 9 - bh, 2, bh);
      }
    }
  },
  desk(g, { x, y, w }) {
    R(g, 'rgba(0,0,0,0.28)', x + 1, y + 29, w - 2, 3);
    R(g, '#7f89a3', x, y + 22, w, 8);
    R(g, '#5e6882', x, y + 28, w, 2);
    R(g, '#d3dae8', x, y + 12, w, 11);
    R(g, '#eef2fa', x, y + 12, w, 1);
    R(g, '#a4afc6', x, y + 22, w, 1);
    for (const mx of [x + 7, x + 25]) {
      R(g, '#232938', mx, y + 1, 16, 12);
      R(g, '#1f6aa0', mx + 1, y + 2, 14, 9);
      R(g, '#9ee2ff', mx + 2, y + 4, 8, 1);
      R(g, '#9ee2ff', mx + 2, y + 6, 11, 1);
      R(g, '#9ee2ff', mx + 2, y + 8, 6, 1);
      R(g, '#232938', mx + 6, y + 13, 4, 2);
    }
    R(g, '#59637d', x + 14, y + 17, 20, 3);
    R(g, '#f3c36b', x + 40, y + 15, 4, 4);
  },
  chair(g, { x, y, dir, big }) {
    const w = big ? 16 : 12;
    const cx = x + 8 - w / 2;
    const base = y + 16;
    R(g, 'rgba(0,0,0,0.25)', cx, base - 1, w, 2);
    R(g, '#1a1d26', cx + 2, base - 3, w - 4, 3);
    const seat = '#3b4155';
    const back = '#2a2f40';
    if (dir === 'up') {
      R(g, seat, cx, base - 9, w, 6);
      R(g, back, cx + 1, base - 4, w - 2, 6);
    } else if (dir === 'down') {
      R(g, back, cx + 1, base - 15, w - 2, 6);
      R(g, seat, cx, base - 10, w, 7);
    } else if (dir === 'left') {
      R(g, seat, cx, base - 10, w - 2, 7);
      R(g, back, cx + w - 3, base - 14, 4, 11);
    } else {
      R(g, seat, cx + 2, base - 10, w - 2, 7);
      R(g, back, cx - 1, base - 14, 4, 11);
    }
  },
  locker(g, { x, y, w, h }) {
    R(g, '#cfd6e4', x, y, w, h);
    R(g, '#a4afc6', x, y + h - 3, w, 3);
    R(g, '#e8edf7', x, y, w, 2);
    for (let i = 0; i < 3; i++) {
      R(g, '#aeb8cf', x + 2, y + 4 + i * 9, w - 4, 7);
      R(g, '#6b7490', x + 6, y + 7 + i * 9, 4, 1);
    }
  },
  vending(g, { x, y, w, h }) {
    R(g, '#2a3040', x, y, w, h);
    R(g, '#10131c', x + 2, y + 3, w - 4, 15);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) R(g, ['#ff7a6a', '#6fd08c', '#6fb4ff'][i], x + 3 + i * 4, y + 5 + k * 6, 3, 4);
    R(g, '#5ad2ff', x + 4, y + 22, 8, 2);
    R(g, '#1a1d26', x + 4, y + 26, 8, 3);
  },
  armchair(g, { x, y, w, h, tone, side }) {
    const light = tone === 'cream';
    const main = light ? '#e4e0d6' : '#4d556e';
    const hi = light ? '#f6f3ea' : '#69728f';
    const dark = light ? '#bcb7a8' : '#2b3040';
    R(g, 'rgba(0,0,0,0.25)', x + 1, y + h - 2, w - 2, 3);
    R(g, dark, x, y + 5, w, h - 5);
    if (side === 'left') {
      R(g, main, x + 1, y + 5, w - 2, h - 8);
      R(g, dark, x, y + 3, 5, h - 3);
    } else if (side === 'right') {
      R(g, main, x + 1, y + 5, w - 2, h - 8);
      R(g, dark, x + w - 5, y + 3, 5, h - 3);
    } else {
      R(g, main, x, y, w, 8);
      R(g, hi, x + 2, y, w - 4, 2);
      R(g, main, x + 3, y + 8, w - 6, h - 10);
      R(g, dark, x, y + 6, 4, h - 8);
      R(g, dark, x + w - 4, y + 6, 4, h - 8);
    }
  },
  sofa(g, { x, y, w, h, side }) {
    const main = '#4d556e';
    const hi = '#69728f';
    const dark = '#2b3040';
    R(g, 'rgba(0,0,0,0.25)', x + 1, y + h - 1, w - 2, 3);
    R(g, dark, x, y, w, h);
    if (side === 'top') {
      R(g, main, x, y, w, 8);
      R(g, hi, x + 2, y, w - 4, 2);
      R(g, main, x + 4, y + 8, w - 8, h - 8);
      R(g, hi, x + w / 2 - 1, y + 8, 1, h - 8);
      R(g, main, x, y, 4, h);
      R(g, main, x + w - 4, y, 4, h);
    } else if (side === 'bottom') {
      R(g, main, x + 4, y, w - 8, h - 7);
      R(g, hi, x + w / 2 - 1, y, 1, h - 7);
      R(g, main, x, y + h - 8, w, 8);
      R(g, hi, x + 2, y + h - 8, w - 4, 2);
      R(g, main, x, y, 4, h);
      R(g, main, x + w - 4, y, 4, h);
    } else if (side === 'left') {
      R(g, main, x, y, 7, h);
      R(g, hi, x, y + 2, 2, h - 4);
      R(g, main, x + 7, y + 4, w - 7, h - 8);
      R(g, main, x + 7, y, w - 7, 4);
      R(g, main, x + 7, y + h - 4, w - 7, 4);
    } else {
      R(g, main, x + w - 7, y, 7, h);
      R(g, hi, x + w - 2, y + 2, 2, h - 4);
      R(g, main, x, y + 4, w - 7, h - 8);
      R(g, main, x, y, w - 7, 4);
      R(g, main, x, y + h - 4, w - 7, 4);
    }
  },
  coffeetable(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.3)', x + 1, y + h - 1, w - 2, 3);
    R(g, '#4a3626', x, y + 3, w, h - 3);
    R(g, '#6e5038', x, y, w, h - 4);
    R(g, '#8a6648', x, y, w, 1);
    R(g, '#e9edf7', x + 5, y + 4, 5, 3);
    R(g, '#6fd08c', x + w - 10, y + 2, 5, 5);
  },
  counter(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.25)', x + 1, y + h - 1, w - 2, 3);
    R(g, '#3d2c20', x + 2, y + 10, w - 2, h - 10);
    R(g, '#6e5038', x, y + 6, w, h - 12);
    R(g, '#8a6648', x, y + 6, w, 1);
    R(g, '#c8ccd8', x + 3, y + 1, 9, 12);
    R(g, '#5ad2ff', x + 5, y + 3, 5, 2);
    R(g, '#2a2f40', x + 5, y + 9, 5, 3);
    R(g, '#f3f5fa', x + 3, y + 22, 4, 4);
    R(g, '#f3f5fa', x + 3, y + 32, 4, 4);
  },
  arcade(g, { x, y, w, h, tone }, t) {
    const body = ['#2b3a8a', '#1f6f7a', '#6b2e8a'][tone];
    const lite = ['#4a62d6', '#3fb7c4', '#a85bd6'][tone];
    R(g, 'rgba(0,0,0,0.3)', x, y + h - 1, w, 3);
    R(g, body, x, y + 2, w, h - 2);
    R(g, lite, x, y + 2, 2, h - 2);
    R(g, lite, x + 1, y, w - 2, 5);
    R(g, '#f5d65a', x + 4, y + 1, w - 8, 3);
    R(g, '#10131c', x + 3, y + 7, w - 6, 14);
    const flick = Math.floor(t / 400 + tone) % 3;
    R(g, ['#2ea0ff', '#ff5a8a', '#6bf29a'][flick], x + 4, y + 8, w - 8, 12);
    R(g, '#ffffff', x + 6 + ((tone * 5 + flick * 4) % 10), y + 12, 3, 3);
    R(g, '#1a1d26', x + 2, y + 23, w - 4, 6);
    R(g, '#ff5a5a', x + 6, y + 24, 3, 3);
    R(g, '#f5d65a', x + 14, y + 25, 3, 3);
    R(g, '#10131c', x + 2, y + h - 6, w - 4, 6);
  },
  stool(g, { x, y }) {
    R(g, '#1a1d26', x + 6, y + 7, 4, 7);
    R(g, '#d9534f', x + 3, y + 3, 10, 5);
    R(g, '#ef7a76', x + 3, y + 3, 10, 1);
  },
  ballrack(g, { x, y, w, h }) {
    R(g, '#3a4156', x, y + 6, w, h - 6);
    R(g, '#59627f', x, y + 6, w, 1);
    for (let i = 0; i < 4; i++) {
      R(g, '#e8832f', x + 3 + i * 7, y + 2, 6, 6);
      R(g, '#a3561a', x + 5 + i * 7, y + 2, 1, 6);
    }
  },
  hoop(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.25)', x + 8, y + h - 3, 18, 3);
    R(g, '#8a93ab', x + 21, y + 14, 3, h - 14);
    R(g, '#3a4156', x + 16, y + h - 6, 12, 6);
    R(g, '#e9edf7', x + 4, y, 22, 16);
    R(g, '#c0392b', x + 4, y, 22, 1);
    R(g, '#c0392b', x + 4, y + 15, 22, 1);
    R(g, '#c0392b', x + 4, y, 1, 16);
    R(g, '#c0392b', x + 25, y, 1, 16);
    R(g, '#c0392b', x + 11, y + 6, 8, 5);
    R(g, '#ff9a6a', x, y + 15, 12, 2);
    R(g, '#f1f3f9', x + 1, y + 17, 10, 5);
  },
  meetsign(g, { x, y, w, h }) {
    R(g, '#10131c', x, y, w, h);
    R(g, '#1b2230', x + 1, y + 1, w - 2, h - 2);
    R(g, '#5ad2ff', x + 1, y + 1, w - 2, 1);
    text(g, 'PHÒNG HỌP', x + w / 2, y + h / 2 + 1, 7, '#eef2fa');
  },
  tvframe(g, { x, y, w, h }) {
    R(g, '#10131c', x, y, w, h);
    R(g, '#5ad2ff', x, y, w, 1);
    R(g, '#2a3040', x + w / 2 - 6, y + h, 12, 2);
  },
  cabinet(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.25)', x + 1, y + h - 1, w - 2, 3);
    R(g, '#8c97b0', x, y, w, h);
    R(g, '#c9d1e2', x, y, w, 3);
    for (let i = 0; i < 2; i++) {
      R(g, '#aeb8cf', x + 2, y + 5 + i * 10, w - 4, 8);
      R(g, '#5d6682', x + w / 2 - 4, y + 8 + i * 10, 8, 2);
    }
  },
  meettable(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.3)', x + 2, y + h - 1, w - 4, 4);
    R(g, '#2b3140', x, y + h - 6, w, 6);
    R(g, '#4c556c', x, y, w, h - 5);
    R(g, '#68738f', x, y, w, 1);
    R(g, '#5b6580', x + 2, y + 2, w - 4, h - 9);
    R(g, 'rgba(255,255,255,0.08)', x + 8, y + 4, w - 40, 3);
    for (const lx of [x + 38, x + 82]) {
      R(g, '#1a1d26', lx, y + 3, 14, 9);
      R(g, '#2e8fcb', lx + 1, y + 4, 12, 6);
      R(g, '#1a1d26', lx, y + 17, 14, 9);
      R(g, '#2e8fcb', lx + 1, y + 18, 12, 6);
    }
  },
  bossdesk(g, { x, y, w, h }) {
    R(g, 'rgba(0,0,0,0.3)', x + 1, y + h - 1, w - 2, 3);
    R(g, '#1c1f2a', x, y + 14, w, h - 14);
    R(g, '#2f3447', x, y + 8, w, 10);
    R(g, '#e0b94f', x, y + 8, w, 1);
    R(g, '#e0b94f', x, y + h - 2, w, 1);
    R(g, '#232938', x + 22, y, 16, 11);
    R(g, '#1f6aa0', x + 23, y + 1, 14, 8);
    R(g, '#232938', x + 4, y + 1, 15, 10);
    R(g, '#1f6aa0', x + 5, y + 2, 13, 7);
    R(g, '#232938', x + 41, y + 1, 15, 10);
    R(g, '#1f6aa0', x + 42, y + 2, 13, 7);
    for (const mx of [x + 7, x + 26, x + 44]) R(g, '#9ee2ff', mx, y + 4, 8, 1);
  },
};

/** Vẽ phần cố định: sàn, thảm, tường, cửa, đồ gắn tường. */
export function paintBase(g) {
  R(g, '#0b0d14', 0, 0, W, H);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const tile = TILES[r][c];
      if (tile === '.' || tile === 'D') {
        const id = FLOOR_AT[r][c];
        floorCell(g, c, r, roomKindAt(c, r), id.startsWith('door:') ? id : null);
      }
    }
  }
  rugs(g);
  // bóng đổ của tường xuống sàn
  for (let r = 1; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (isFloorAt(c, r) && isWallAt(c, r - 1)) {
        R(g, 'rgba(0,0,0,0.38)', c * T, r * T, T, 5);
        R(g, 'rgba(0,0,0,0.18)', c * T, r * T + 5, T, 3);
      }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (TILES[r][c] !== '#') continue;
      if (facedAt(c, r)) faceCell(g, c, r, !facedAt(c, r - 1), isFloorAt(c, r + 1));
      else capCell(g, c, r);
    }
  }
  doorFrames(g);
  wallDecor(g);
  for (const item of FURNITURE) if (item.layer === 'wall') drawFurniture(g, item, 0);
}

/** Đồ đạc xếp lớp theo độ sâu cùng nhân vật: [{ z, paint(g, t) }]. */
export const depthLayers = FURNITURE.filter((item) => item.layer === 'dyn').map((item) => ({
  z: item.z,
  paint: (g, t) => drawFurniture(g, item, t),
}));

export { GLASS, TV, FILES, ROOMS };
