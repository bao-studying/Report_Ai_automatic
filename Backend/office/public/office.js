// Văn phòng pixel: nền vẽ sẵn (pixel/bg.webp), nhân vật từ pixel-agents (xem pixel/CREDITS.txt).
import { createBoss } from './boss.mjs';
import { createCrowd } from './npc.mjs';
import { closeBossRoom } from './path.mjs';
import { BOSS_SEAT, MEETING_SEATS } from './meeting.mjs';
import { BOARD, BOSS_START, FILES, GLASS, H, OCCLUDERS, PC, SCALE, SEATS, TV, W } from './layout.mjs';

const IDS = ['db', 'be', 'fe', 'dp', 'tt'];
const NAMES = { db: 'Dữ liệu', be: 'Logic', fe: 'Giao diện', dp: 'Điều phối', tt: 'Thực tập' };
const ROW = { down: 0, up: 1, right: 2 };
// Trạng thái văn phòng lưu trên trình duyệt này, để tải lại trang không bị làm lại từ đầu.
// Bản đồ đã đổi nên dùng khoá mới, tránh dùng lại toạ độ của bản đồ cũ.
const SAVE_KEY = 'finsight_office_scene_v2';
function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
  } catch {
    return {};
  }
}

const inside = (box, x, y) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;

const load = (name) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được hình ${name}`));
    image.src = `pixel/${name === 'bg' ? 'bg.webp' : `${name}.png`}`;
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
    g.fillStyle = '#2a3140';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#f7f8f4';
    g.fillRect(x + 3, y + 3, w - 6, h - 9);
    ['#c0392b', '#2471a3', '#1e8449'].forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect(x + 8 + i * 14, y + h - 5, 10, 2);
    });
    g.font = '600 11px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = note ? '#22304a' : '#8b93a7';
    const lines = note.split('\n').filter((l) => l.trim());
    const fit = (line) => {
      if (g.measureText(line).width <= w - 12) return line;
      let cut = line;
      while (cut && g.measureText(`${cut}…`).width > w - 12) cut = cut.slice(0, -1);
      return `${cut}…`;
    };
    (lines.length ? lines.slice(0, 3) : ['Bảng ghi chú']).forEach((line, i) =>
      g.fillText(fit(line), x + 6, y + 15 + i * 13));
  }

  const fill = (color, x, y, w, h) => {
    g.fillStyle = color;
    g.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE);
  };

  // Cửa kính trượt: hai cánh khép lại khi Boss ở xa, tách ra hai bên khi Boss lại gần.
  function glassDoor(open) {
    const gap = 2 + (GLASS.h - 2) * open; // độ rộng khe giữa hai cánh, tính bằng pixel bản đồ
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

  // Màn hình tiến độ trên tường phòng họp: phủ lên màn hình vẽ sẵn.
  function tv() {
    fill('#0b141c', TV.x, TV.y, TV.w, TV.h);
    fill('#12303f', TV.x + 1, TV.y + 1, TV.w - 2, TV.h - 2);
    g.font = '600 11px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#eceff7';
    g.fillText('TIẾN ĐỘ', (TV.x + TV.w / 2) * SCALE, (TV.y + 6.5) * SCALE);
    progress.slice(0, 3).forEach((p, i) => {
      const y = TV.y + 9 + i * 3.4;
      fill('#31425c', TV.x + 5, y, TV.w - 10, 1.8);
      fill(['#e8b94a', '#6fd08c', '#6fb4ff'][i], TV.x + 5, y, ((TV.w - 10) * p.percent) / 100, 1.8);
    });
  }

  // Tủ hồ sơ đã có trong nền, chỉ thêm nhãn.
  function files() {
    label('Hồ sơ', FILES.x + FILES.w / 2, FILES.y - 1, '#ffd76a');
  }

  // Màn hình máy tính sáng lên khi vai đó có việc, và máy của Boss sáng khi đang mở.
  function glow(poses, time) {
    const rects = poses.filter(([, p]) => p.state === 'work').map(([id]) => SEATS[id].glow);
    if (pcOpen || near === 'pc') rects.push([PC.x + 1, PC.y + 1, PC.w - 2, PC.h - 6]);
    for (const rect of rects) {
      const alpha = still ? 0.3 : 0.22 + 0.1 * Math.sin(time / 230 + rect[0]);
      g.fillStyle = `rgba(110, 225, 255, ${alpha})`;
      g.fillRect(...rect.map((v) => v * SCALE));
    }
  }

  // Ánh sáng: các nguồn sáng trong ảnh nền (đèn sàn, nến, màn hình arcade) nhấp nháy nhẹ, tối dần ở rìa.
  const LIGHTS = [
    [318, 74, 34, '255,196,120', 0.2],
    [350, 120, 22, '255,184,100', 0.22],
    [401, 117, 22, '255,184,100', 0.22],
    [452, 36, 30, '90,170,255', 0.2],
    [476, 36, 30, '255,110,150', 0.16],
    [506, 36, 32, '120,255,170', 0.16],
    [512, 150, 70, '255,214,130', 0.1],
    [384, 14, 60, '255,230,200', 0.1],
  ];
  function ambient(time, poses) {
    g.save();
    g.scale(SCALE, SCALE);
    g.globalCompositeOperation = 'lighter';
    const lights = LIGHTS.map(([x, y, r, rgb, a]) => [x, y, r, rgb, a]);
    // Quầng sáng từ màn hình đang chạy rọi xuống bàn.
    for (const [id, p] of poses) if (p.state === 'work') lights.push([SEATS[id].glow[0] + 19, SEATS[id].glow[1] + 18, 30, '110,225,255', 0.16]);
    if (pcOpen || near === 'pc') lights.push([PC.x + PC.w / 2, PC.y + 20, 36, '110,225,255', 0.16]);
    for (const [x, y, r, rgb, a] of lights) {
      const k = still ? 1 : 0.85 + 0.15 * Math.sin(time / 420 + x * 0.37);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${rgb},${a * k})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
    const vignette = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, W, H);
    g.restore();
  }

  // Bóng đổ dưới chân: ngồi thì nhỏ và mờ hơn.
  function shadow(x, y, seated) {
    return {
      z: y + 1,
      paint: () => {
        g.fillStyle = `rgba(0,0,0,${seated ? 0.16 : 0.32})`;
        g.beginPath();
        g.ellipse(x * SCALE, (y + 1) * SCALE, (seated ? 6 : 6.5) * SCALE, 2.4 * SCALE, 0, 0, Math.PI * 2);
        g.fill();
      },
    };
  }

  // Khung hình theo hành động: đi bộ, đứng, ngồi gõ phím, hoặc ngồi chờ giúp.
  function frameOf(anim, time) {
    if (still) return anim === 'work' || anim === 'sit' ? 3 : 1;
    if (anim === 'walk') return [0, 1, 2, 1][Math.floor(time / 150) % 4];
    if (anim === 'sit') return 3;
    if (anim === 'work') return 3 + (Math.floor(time / 280) % 2);
    return 1;
  }

  function start(images) {
    let last;
    function draw(time) {
      // Chưa biết ai đang có việc thì đứng yên, kẻo nhân vật đang ngồi máy bị cho đứng dậy.
      if (!loaded) return requestAnimationFrame(draw);
      const dt = Math.min(0.05, (time - (last ?? time)) / 1000);
      last = time;
      const moving = boss.step(dt);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (images.bg) {
        // Nền đã vẽ sẵn đúng kích thước canvas (tỉ lệ 2), không nhân thêm SCALE.
        g.imageSmoothingEnabled = true;
        g.drawImage(images.bg, 0, 0, canvas.width, canvas.height);
        g.imageSmoothingEnabled = false;
      }
      else fill('#14161f', 0, 0, W, H);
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
      glow(poses, time);
      const layers = [];
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        const row = ROW[p.dir === 'left' ? 'right' : p.dir];
        drawn[id] = p.pos;
        layers.push(shadow(x, y, p.anim === 'sit' || p.anim === 'work' || p.anim === 'help'));
        layers.push({
          z: p.z ?? y + 2,
          paint: () =>
            sprite(images[`char_${id}`], x - 8, y - 30, p.dir === 'left', p.frame * 16, row * 32, 16, 32),
        });
      }
      const seated = bossToSeat && !moving && Math.hypot(boss.pos[0] - bossAnchor[0], boss.pos[1] - bossAnchor[1]) < 2;
      const [bx, by] = seated ? BOSS_SEAT.pos : boss.pos;
      const bossDir = seated ? BOSS_SEAT.dir : boss.dir;
      const bossFrame = seated ? 3 : moving ? [0, 1, 2, 1][Math.floor(time / 130) % 4] : 1;
      layers.push(shadow(bx, by, seated));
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
      const bossNearDoor = Math.hypot(bx - (GLASS.x + GLASS.w / 2), by - (GLASS.y + GLASS.h / 2)) < 34;
      doorOpen += ((bossNearDoor ? 1 : 0) - doorOpen) * Math.min(1, dt * 8);
      layers.push({ z: GLASS.y + GLASS.h, paint: () => glassDoor(doorOpen) });
      if (images.bg) {
        for (const { box: [x, y, w, h], z } of OCCLUDERS) {
          layers.push({
            z,
            paint: () => g.drawImage(images.bg, x * SCALE, y * SCALE, w * SCALE, h * SCALE, x * SCALE, y * SCALE, w * SCALE, h * SCALE),
          });
        }
      }
      layers.sort((a, b) => a.z - b.z).forEach((layer) => layer.paint());
      ambient(time, poses);
      // Nhãn vẽ sau cùng để không bị đồ đạc che.
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        // Mọi nhãn nằm trên đầu, xếp chồng: tên, việc đang làm, lời gọi.
        const task = meeting ? '' : actors[id]?.label || (id === 'tt' && internBusy ? 'đang làm...' : '');
        label(names[id] ? `${names[id]} · ${NAMES[id]}` : NAMES[id], x, y - 27, '#fff');
        if (task) label(task.length > 18 ? `${task.slice(0, 17)}…` : task, x, y - 34, '#c9d4ff');
        if (meeting) continue;
        if (p.bubble) label(p.bubble, x, y - (task ? 41 : 34), '#fff');
        else if (p.ready) label('Sẵn sàng', x, y - (task ? 41 : 34), '#9be7a8');
        if (p.state === 'help') label('! cần bạn', x, y - (task ? 41 : 34), '#ffb4a9');
      }
      label('Boss (bạn)', bx, by - 27, '#ffd76a');
      if (hint) label(`Enter: ${hint}`, bx, by + 9, '#ffd76a');
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  fetch('pixel/walk.json')
    .then((res) => res.json())
    .then(async (walk) => {
      const names = ['bg', ...IDS.map((id) => `char_${id}`), 'char_boss'];
      const images = Object.fromEntries(
        await Promise.all(names.map(async (n) => [n, await load(n).catch((error) => {
          if (n === 'bg') return null; // thiếu nền thì vẫn chạy trên nền tối
          throw error;
        })])),
      );
      boss = createBoss(walk, BOSS_START, saved.boss);
      crowd = createCrowd({ walk: closeBossRoom(walk), seats: SEATS, meetingSeats: MEETING_SEATS, still, saved: saved.crowd });
      start(images);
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
