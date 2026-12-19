// Sinh pixel/walk.json khớp với ảnh nền bg.webp: phòng (sàn), cửa, và chỗ đồ đạc chiếm.
// Chạy: node office/tools/gen-walk.mjs   (từ thư mục Backend). Sửa số liệu ở đây rồi chạy lại, đừng sửa tay walk.json.
import fs from 'node:fs';

const COLS = 37;
const ROWS = 19;
// [cột đầu, hàng đầu, cột cuối, hàng cuối], gồm cả hai đầu. Một ô = 16 pixel logic.
const ROOMS = [
  [10, 2, 18, 11], // phòng máy tính
  [20, 2, 26, 9], // phòng nghỉ
  [27, 2, 32, 6], // góc máy arcade, rổ bóng
  [20, 10, 26, 11], // sảnh caro
  [10, 14, 26, 17], // phòng họp
  [1, 10, 8, 15], // phòng trống
  [29, 10, 35, 15], // phòng Boss
];
// Cửa: ô sàn đi xuyên qua tường.
const DOORS = [
  [19, 3, 19, 4], // máy tính - phòng nghỉ
  [19, 10, 19, 11], // máy tính - sảnh
  [9, 10, 9, 11], // máy tính - phòng trống
  [20, 12, 22, 13], // sảnh - phòng họp (cửa đôi)
  [27, 10, 28, 11], // sảnh - phòng Boss (cửa kính)
];
// Đồ đạc không đi xuyên được, đọc theo vị trí trong ảnh nền.
const BLOCKS = [
  [10, 2, 18, 2], // giá máy chủ, bàn điều khiển, tủ sách sát tường trên
  [11, 3, 13, 4], [15, 3, 17, 4], // hai bàn trên
  [11, 7, 13, 8], [14, 7, 16, 8], // hai bàn cụm trên
  [11, 10, 13, 10], [14, 10, 16, 10], // hai bàn cụm dưới
  [10, 5, 10, 7], [10, 9, 10, 10], // máy in, tủ bên tường trái
  [18, 9, 18, 10], // bảng điện bên phải
  [11, 11, 11, 11], // thùng rác
  [20, 2, 21, 3], [25, 2, 26, 2], // ghế bành, cây ở mép trên phòng nghỉ
  [22, 4, 24, 4], [21, 5, 21, 6], [25, 5, 25, 6], [22, 7, 24, 7], [23, 5, 24, 6], // bộ sofa và bàn
  [20, 8, 20, 9], [26, 8, 26, 9], // cây dưới phòng nghỉ
  [27, 4, 27, 6], // quầy cà phê (chừa ô trên cùng làm lối sang góc arcade)
  [27, 2, 32, 2], // dãy máy arcade
  [28, 6, 29, 6], [32, 5, 32, 6], // giá bóng, trụ rổ
  [14, 15, 22, 16], // bàn họp
  [30, 10, 33, 11], // bàn Boss
  [30, 13, 30, 14], [34, 13, 34, 14], [31, 14, 32, 14], [31, 15, 33, 15], // ghế bành, bàn, sofa phòng Boss
  [29, 15, 29, 15], [35, 15, 35, 15], // cây phòng Boss
];

const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('0'));
const fill = ([c0, r0, c1, r1], v) => {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = v;
};
[...ROOMS, ...DOORS].forEach((rect) => fill(rect, '1'));
BLOCKS.forEach((rect) => fill(rect, '0'));
const out = grid.map((row) => row.join(''));
fs.writeFileSync(new URL('../public/pixel/walk.json', import.meta.url), `${JSON.stringify(out, null, 0).replace(/","/g, '",\n"')}\n`);
console.log(out.map((row, i) => `${String(i).padStart(2)} ${row.replace(/0/g, '#').replace(/1/g, '.')}`).join('\n'));
