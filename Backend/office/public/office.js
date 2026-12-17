// Văn phòng pixel: hình và bản đồ từ pixel-agents (xem pixel/CREDITS.txt).
import { createBoss } from './boss.mjs';
import { createCrowd } from './npc.mjs';
import { closeBossRoom } from './path.mjs';
import { BOSS_SEAT, MEETING_SEATS, TABLE } from './meeting.mjs';

const T = 16;
const OFFICE_W = 20 * T; // văn phòng và phòng họp
const W = 26 * T; // thêm phòng Boss nhỏ bên phải
const H = 19 * T; // 12 hàng văn phòng + 7 hàng phòng họp
const SCALE = 3;
const IDS = ['db', 'be', 'fe', 'dp', 'tt'];
const NAMES = { db: 'Dữ liệu', be: 'Logic', fe: 'Giao diện', dp: 'Điều phối', tt: 'Thực tập' };
const ROW = { down: 0, up: 1, right: 2 };
// Trạng thái văn phòng lưu trên trình duyệt này, để tải lại trang không bị làm lại từ đầu.
const SAVE_KEY = 'finsight_office_scene_v1';
function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
  } catch {
    return {};
  }
}

// Toạ độ là điểm giữa chân nhân vật, tính bằng pixel của bản đồ.
const at = (col, row) => [col * T + 8, (row - 9) * T + 14];
const SEATS = {
  db: { pos: at(3, 14), dir: 'up', pc: [3 * T, 3 * T] },
  be: { pos: at(7, 14), dir: 'up', pc: [7 * T, 3 * T] },
  fe: { pos: at(3, 18), dir: 'right' },
  dp: { pos: at(7, 16), dir: 'left' },
  tt: { pos: at(7, 18), dir: 'left' },
};

// Bảng trắng trên tường phòng bên phải (toạ độ bản đồ), thay chỗ bức tranh lớn.
const BOARD = { x: 212, y: 4, w: 56, h: 26 };

// Đồ vật bấm được trên tường phòng họp, và chỗ đứng trước mỗi món.
const TV = { x: 96, y: 197, w: 64, h: 27, stand: [128, 232] };
const FILES = { x: 248, y: 197, w: 32, h: 27, stand: [264, 232] };
// Máy tính trong phòng Boss: bấm vào máy, hoặc đứng ở `stand` rồi Enter, để mở các khung quản lý.
const PC = { x: 352, y: 48, w: 16, h: 32, stand: [360, 92] };
// Cửa kính phòng Boss: chỉ Boss ra vào được, tự mở khi Boss đứng gần.
const GLASS = { x: 304, y: 112, w: 16, h: 48 };
const inside = (box, x, y) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;

const load = (name) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được hình ${name}`));
    image.src = `pixel/${name}.png`;
  });

export function officeScene(canvas, { onPick, onAct, onBoard, onTv, onFiles, onPc, onNear }) {
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actors = {};
  let internBusy = false;
  let note = '';
  let progress = []; // % từng hạng mục, hiện trên TV
  let names = {}; // tên đặt trong hồ sơ, hiện trên đầu nhân vật
  const drawn = {}; // vị trí nhân vật ở khung hình cuối, để bấm trúng
  let boss;
  let crowd;
  let loaded = false; // đã nhận việc từ bảng task
  const saved = readSaved();
  let meeting = saved.meeting === true;
  let bossToSeat = saved.bossToSeat === true; // Boss đang đi tới hoặc đang ngồi đầu bàn
  const bossAnchor = [BOSS_SEAT.pos[0] - 8, BOSS_SEAT.pos[1]]; // ô trống cạnh ghế
  let near; // vai hoặc đồ vật đứng gần Boss nhất
  let nearShown; // gợi ý đã báo cho trang
  let doorOpen = 0; // 0 khép, 1 mở hết
  let pcOpen = false; // máy tính của Boss đang mở
  let openAtPc = false; // bấm vào máy: tới nơi sẽ tự mở

  function sprite(image, x, y, flip = false, sx = 0, sy = 0, w = image.width, h = image.height) {
    g.save();
    g.translate((Math.round(x) + (flip ? w : 0)) * SCALE, Math.round(y) * SCALE);
    g.scale(flip ? -SCALE : SCALE, SCALE);
    g.drawImage(image, sx, sy, w, h, 0, 0, w, h);
    g.restore();
  }

  function label(value, x, y, color) {
    g.font = '600 15px system-ui, sans-serif';
    g.textAlign = 'center';
    const width = g.measureText(value).width + 10;
    const cx = Math.max(width / 2, Math.min(x * SCALE, canvas.width - width / 2));
    g.fillStyle = 'rgba(20,22,32,0.82)';
    g.fillRect(cx - width / 2, y * SCALE - 15, width, 20);
    g.fillStyle = color;
    g.fillText(value, cx, y * SCALE);
  }

  // Hiện tối đa 3 dòng đầu của ghi chú; bấm vào bảng để đọc hết và sửa.
  function whiteboard() {
    const [x, y, w, h] = [BOARD.x, BOARD.y, BOARD.w, BOARD.h].map((v) => v * SCALE);
    g.fillStyle = '#8b93a7';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#f7f8f4';
    g.fillRect(x + 4, y + 4, w - 8, h - 10);
    ['#c0392b', '#2471a3', '#1e8449'].forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect(x + 12 + i * 18, y + h - 5, 12, 3);
    });
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = note ? '#22304a' : '#8b93a7';
    const lines = note.split('\n').filter((l) => l.trim());
    const fit = (line) => {
      if (g.measureText(line).width <= w - 16) return line;
      let cut = line;
      while (cut && g.measureText(`${cut}…`).width > w - 16) cut = cut.slice(0, -1);
      return `${cut}…`;
    };
    (lines.length ? lines.slice(0, 3) : ['Bảng ghi chú']).forEach((line, i) =>
      g.fillText(fit(line), x + 8, y + 18 + i * 17));
  }

  const fill = (color, x, y, w, h) => {
    g.fillStyle = color;
    g.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE);
  };

  // Bìa hồ sơ cầm tay; lệch sang một bên để vẫn thấy khi nhân vật quay lưng.
  function folder(x, y, dir) {
    const left = Math.round(x) + { left: -9, right: 2, down: -4, up: 3 }[dir];
    const top = Math.round(y) - 13;
    fill('#5a3720', left - 1, top - 1, 9, 8);
    fill('#e8b94a', left, top, 7, 6);
    fill('#f7f8f4', left + 1, top + 1, 5, 2);
  }

  // Phòng Boss vẽ bằng mã: tường, thảm; lối vào ở hàng 7-9 có cửa kính.
  function bossRoom() {
    fill('#161e2b', OFFICE_W, 0, W - OFFICE_W, 192);
    fill('#283750', 320, 8, 80, 24);
    fill('#000', 320, 31, 80, 1);
    fill('#2f5d54', 320, 32, 80, 160);
    for (let y = 32; y < 192; y += 16) fill('#2a5249', 320, y, 80, 1);
    for (let x = 320; x < 400; x += 16) fill('#2a5249', x, 32, 1, 160);
    fill('#283750', 320, 192, 80, 6); // tường dưới
    fill('#3f6990', GLASS.x, GLASS.y, GLASS.w, GLASS.h); // sàn dưới cửa
    fill('#283750', 304, 88, 16, 24); // đầu tường trên cửa
    fill('#000', 304, 111, 16, 1);
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#c9d4ff';
    g.fillText('PHÒNG BOSS', 324 * SCALE, 117 * SCALE);
  }

  // Cửa kính trượt: hai cánh khép lại khi Boss ở xa, tách ra hai bên khi Boss lại gần.
  function glassDoor(open) {
    const gap = 3 + 21 * open; // độ rộng khe giữa hai cánh, tính bằng pixel bản đồ
    const leaf = (GLASS.h - gap) / 2;
    for (const y of [GLASS.y, GLASS.y + GLASS.h - leaf]) {
      g.fillStyle = 'rgba(150,220,255,0.38)';
      g.fillRect(GLASS.x * SCALE, y * SCALE, GLASS.w * SCALE, leaf * SCALE);
      g.strokeStyle = '#bfe9f7';
      g.lineWidth = 2;
      g.strokeRect(GLASS.x * SCALE + 1, y * SCALE + 1, GLASS.w * SCALE - 2, leaf * SCALE - 2);
      fill('rgba(255,255,255,0.5)', GLASS.x + 3, y + 3, 2, Math.max(0, leaf - 6)); // vệt phản chiếu
    }
    fill('#7b8aa6', GLASS.x, GLASS.y - 1, GLASS.w, 1);
    fill('#7b8aa6', GLASS.x, GLASS.y + GLASS.h, GLASS.w, 1);
  }

  // Phòng họp vẽ bằng mã: tường, sàn và lối vào ở cột 12-13.
  function meetingRoom() {
    fill('#161e2b', 0, 192, OFFICE_W, H - 192);
    fill('#283750', 16, 196, OFFICE_W - 32, 28);
    fill('#4a5a7a', 16, 224, OFFICE_W - 32, H - 228);
    for (let x = 16; x < OFFICE_W - 16; x += 16) fill('#44536f', x, 224, 1, H - 228);
    fill('#4a5a7a', 192, 192, 32, 32); // lối vào
    g.font = '600 18px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#c9d4ff';
    g.fillText('PHÒNG HỌP', 24 * SCALE, 213 * SCALE);
  }

  function table() {
    fill('#5a3720', TABLE.x, TABLE.y, TABLE.w, TABLE.h);
    fill('#a9713f', TABLE.x + 2, TABLE.y + 2, TABLE.w - 4, TABLE.h - 8);
    for (const x of [132, 180]) {
      fill('#eee9dc', x, TABLE.y + 6, 8, 5);
      fill('#eee9dc', x, TABLE.y + 16, 8, 5);
    }
  }

  function tv() {
    fill('#0b0e15', TV.x, TV.y, TV.w, TV.h);
    fill('#16304a', TV.x + 2, TV.y + 2, TV.w - 4, TV.h - 4);
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#eceff7';
    g.fillText('TIẾN ĐỘ', (TV.x + TV.w / 2) * SCALE, (TV.y + 8) * SCALE);
    progress.slice(0, 3).forEach((p, i) => {
      const y = TV.y + 11 + i * 4;
      fill('#31425c', TV.x + 6, y, TV.w - 12, 2);
      fill(['#e8b94a', '#6fd08c', '#6fb4ff'][i], TV.x + 6, y, ((TV.w - 12) * p.percent) / 100, 2);
    });
  }

  function files() {
    fill('#2b3242', FILES.x, FILES.y, FILES.w, FILES.h);
    for (const y of [FILES.y + 2, FILES.y + 14]) {
      fill('#8b93a7', FILES.x + 2, y, FILES.w - 4, 11);
      fill('#2b3242', FILES.x + 12, y + 6, 8, 2);
    }
    fill('#e8b94a', FILES.x + 6, FILES.y - 3, 12, 5); // bìa hồ sơ ló ra
    label('Hồ sơ', FILES.x + FILES.w / 2, FILES.y - 1, '#ffd76a');
  }

  // Ghế và bàn, xếp lớp theo chiều dọc như đồ đạc khác.
  function meetingFurniture(images) {
    const benches = ['db', 'be', 'fe', 'tt'].map((id) => {
      const [x, y] = MEETING_SEATS[id].pos;
      return { z: y - 2, paint: () => sprite(images.CUSHIONED_BENCH, x - 8, y - 14) };
    });
    const chairs = [[BOSS_SEAT, false], [MEETING_SEATS.dp, true]].map(([seat, flip]) => {
      const [x, y] = seat.pos;
      return { z: y - 2, paint: () => sprite(images.WOODEN_CHAIR_SIDE, x - 8, y - 28, flip) };
    });
    return [{ z: TABLE.y + TABLE.h - 4, paint: table }, ...benches, ...chairs];
  }

  // Khung hình theo hành động: đi bộ, đứng, ngồi gõ phím, hoặc ngồi chờ giúp.
  function frameOf(anim, time) {
    if (still) return anim === 'work' || anim === 'sit' ? 3 : 1;
    if (anim === 'walk') return [0, 1, 2, 1][Math.floor(time / 150) % 4];
    if (anim === 'sit') return 3;
    if (anim === 'work') return 3 + (Math.floor(time / 280) % 2);
    return 1;
  }

  function start(images, scene) {
    let last;
    function draw(time) {
      // Chưa biết ai đang có việc thì đứng yên, kẻo nhân vật đang ngồi máy bị cho đứng dậy.
      if (!loaded) return requestAnimationFrame(draw);
      const dt = Math.min(0.05, (time - (last ?? time)) / 1000);
      last = time;
      const moving = boss.step(dt);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, canvas.width, canvas.height);
      sprite(images.bg, 0, 0);
      bossRoom();
      meetingRoom();
      tv();
      files();
      whiteboard();
      const states = Object.fromEntries(
        IDS.map((id) => [id, id === 'tt' ? (internBusy ? 'work' : 'idle') : (actors[id]?.state ?? 'idle')]),
      );
      const crew = crowd.update(dt, { states, boss: boss.pos, meeting });
      const poses = IDS.map((id) => {
        const c = crew[id];
        return [id, { ...c, state: states[id], frame: frameOf(c.anim, time) }];
      });
      const layers = scene.map((item) => {
        let image = images[item.img];
        const lit = poses.some(
          ([id, p]) => p.state === 'work' && SEATS[id].pc?.[0] === item.x && SEATS[id].pc[1] === item.y,
        );
        const bossPc = item.x === PC.x && item.y === PC.y && (pcOpen || near === 'pc');
        if (lit || bossPc) image = images[`PC_FRONT_ON_${still ? 1 : 1 + (Math.floor(time / 250) % 3)}`];
        return { z: item.z, paint: () => sprite(image, item.x, item.y, item.flip) };
      });
      layers.push(...meetingFurniture(images));
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        const row = ROW[p.dir === 'left' ? 'right' : p.dir];
        drawn[id] = p.pos;
        layers.push({
          z: p.z ?? y + 2,
          paint: () => {
            sprite(images[`char_${id}`], x - 8, y - 30, p.dir === 'left', p.frame * 16, row * 32, 16, 32);
            if (p.state === 'merge') folder(x, y, p.dir);
          },
        });
      }
      const seated = bossToSeat && !moving && Math.hypot(boss.pos[0] - bossAnchor[0], boss.pos[1] - bossAnchor[1]) < 2;
      const [bx, by] = seated ? BOSS_SEAT.pos : boss.pos;
      const bossDir = seated ? BOSS_SEAT.dir : boss.dir;
      const bossFrame = seated ? 3 : moving ? [0, 1, 2, 1][Math.floor(time / 130) % 4] : 1;
      layers.push({
        z: by + 2,
        paint: () =>
          sprite(images.char_boss, bx - 8, by - 30, bossDir === 'left', bossFrame * 16,
            ROW[bossDir === 'left' ? 'right' : bossDir] * 32, 16, 32),
      });
      near = [
        ...poses.filter(([id]) => id !== 'tt').map(([id, p]) => ({ id, pos: p.pos, reach: 30 })),
        { id: 'tv', pos: TV.stand, reach: 20 },
        { id: 'files', pos: FILES.stand, reach: 20 },
        { id: 'pc', pos: PC.stand, reach: 20 },
      ]
        .map((o) => ({ ...o, far: Math.hypot(o.pos[0] - bx, o.pos[1] - by) }))
        .filter((o) => o.far < o.reach)
        .sort((a, b) => a.far - b.far)[0]?.id;
      if (openAtPc && near === 'pc') {
        openAtPc = false;
        onPc();
      }
      const hint = near && ({ tv: 'xem tiến độ', files: 'mở hồ sơ', pc: 'mở máy tính' }[near] ?? `giao việc ${NAMES[near]}`);
      if (hint !== nearShown) onNear?.((nearShown = hint) ?? null);
      const bossNearDoor = Math.hypot(bx - (GLASS.x + 8), by - (GLASS.y + 24)) < 34;
      doorOpen += ((bossNearDoor ? 1 : 0) - doorOpen) * Math.min(1, dt * 8);
      layers.push({ z: GLASS.y + GLASS.h, paint: () => glassDoor(doorOpen) });
      layers.sort((a, b) => a.z - b.z).forEach((layer) => layer.paint());
      // Nhãn vẽ sau cùng để không bị đồ đạc che.
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        // Mọi nhãn nằm trên đầu, xếp chồng: tên, việc đang làm, lời gọi.
        const task = meeting ? '' : actors[id]?.label || (id === 'tt' && internBusy ? 'đang làm...' : '');
        label(names[id] ? `${names[id]} · ${NAMES[id]}` : NAMES[id], x, y - 27, '#fff');
        if (task) label(task.length > 18 ? `${task.slice(0, 17)}…` : task, x, y - 34, '#c9d4ff');
        if (meeting) continue;
        if (p.bubble) label(p.bubble, x, y - (task ? 41 : 34), '#fff');
        else if (p.state === 'merge') label('chờ tích hợp', x, y - (task ? 41 : 34), '#ffd76a');
        else if (p.ready) label('Sẵn sàng', x, y - (task ? 41 : 34), '#9be7a8');
        if (p.state === 'help') label('! cần bạn', x, y - (task ? 41 : 34), '#ffb4a9');
      }
      label('Boss (bạn)', bx, by - 27, '#ffd76a');
      if (hint) label(`Enter: ${hint}`, bx, by + 9, '#ffd76a');
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  const json = (name) => fetch(`pixel/${name}.json`).then((res) => res.json());
  Promise.all([json('scene'), json('walk')])
    .then(async ([scene, walk]) => {
      const names = new Set([
        'bg',
        ...scene.map((item) => item.img),
        ...IDS.map((id) => `char_${id}`),
        'char_boss',
        'CUSHIONED_BENCH',
        'WOODEN_CHAIR_SIDE',
        ...[1, 2, 3].map((n) => `PC_FRONT_ON_${n}`),
      ]);
      const images = Object.fromEntries(await Promise.all([...names].map(async (n) => [n, await load(n)])));
      boss = createBoss(walk, at(5, 15).map((v, i) => (i ? v - 2 : v)), saved.boss);
      crowd = createCrowd({ walk: closeBossRoom(walk), seats: SEATS, meetingSeats: MEETING_SEATS, still, saved: saved.crowd });
      start(images, scene.filter((item) => item.img !== 'LARGE_PAINTING'));
    })
    .catch((error) => {
      g.fillStyle = '#ffb4a9';
      g.font = '24px system-ui, sans-serif';
      g.fillText(error.message, 20, 40);
    });

  // Bấm vào nhân vật để mở việc của họ, bấm vào sàn để Boss đi tới.
  canvas.addEventListener('click', (event) => {
    canvas.focus({ preventScroll: true });
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * W) / rect.width;
    const y = ((event.clientY - rect.top) * H) / rect.height;
    const hit = Object.entries(drawn).find(
      ([, [px, py]]) => Math.abs(px - x) < 9 && y > py - 30 && y < py + 2,
    );
    const onWhiteboard = x >= BOARD.x && x <= BOARD.x + BOARD.w && y >= BOARD.y && y <= BOARD.y + BOARD.h;
    if (hit) onPick(hit[0]);
    else if (onWhiteboard) onBoard();
    else if (inside(TV, x, y)) onTv();
    else if (inside(FILES, x, y)) onFiles();
    else if (inside(PC, x, y)) {
      bossToSeat = false;
      if (near === 'pc') onPc();
      else {
        openAtPc = true;
        boss?.walkTo(...PC.stand);
      }
    } else {
      openAtPc = false;
      bossToSeat = false; // Boss tự đi chỗ khác thì đứng dậy
      boss?.walkTo(x, y);
    }
  });
  // Phím chỉ có tác dụng khi khung văn phòng đang được chọn, để không cản việc gõ chữ.
  canvas.tabIndex = 0;
  // Làm việc với thứ đang đứng cạnh (Enter, hoặc nút trên màn hình cảm ứng).
  function act() {
    if (!near) return;
    if (near === 'tv') onTv();
    else if (near === 'files') onFiles();
    else if (near === 'pc') onPc();
    else onAct(near);
  }
  canvas.addEventListener('keydown', (event) => {
    if ((event.code === 'Enter' || event.code === 'KeyE') && near) {
      if (!event.repeat) act();
    }
    else if (!boss?.press(event.code)) return;
    else {
      bossToSeat = false;
      openAtPc = false;
    }
    event.preventDefault();
  });
  canvas.addEventListener('keyup', (event) => boss?.release(event.code));
  canvas.addEventListener('blur', () => boss?.stop());

  function save() {
    if (!loaded || !crowd) return; // chưa dựng xong thì không ghi đè bản đã lưu
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ meeting, bossToSeat, boss: boss.snapshot(), crowd: crowd.snapshot() }));
    } catch {
      // trình duyệt chặn storage: bỏ qua
    }
  }
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && save());

  return {
    inMeeting: meeting,
    update(next) { actors = next; loaded = true; },
    meeting(value) {
      meeting = value;
      bossToSeat = value;
      if (value) boss?.walkTo(...bossAnchor);
    },
    act,
    computer(value) { pcOpen = value; },
    busy(value) { internBusy = value; },
    note(value) { note = value; },
    progress(value) { progress = value; },
    names(value) { names = value; },
  };
}
