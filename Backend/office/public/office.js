// Văn phòng pixel: hình và bản đồ từ pixel-agents (xem pixel/CREDITS.txt).
import { createBoss } from './boss.js';

const T = 16;
const W = 20 * T;
const H = 12 * T;
const SCALE = 3;
const IDS = ['db', 'be', 'fe', 'dp', 'tt'];
const NAMES = { db: 'Dữ liệu', be: 'Logic', fe: 'Giao diện', dp: 'Điều phối', tt: 'Thực tập' };
const ROW = { down: 0, up: 1, right: 2 };

// Toạ độ là điểm giữa chân nhân vật, tính bằng pixel của bản đồ.
const at = (col, row) => [col * T + 8, (row - 9) * T + 14];
const SEATS = {
  db: { pos: at(3, 14), dir: 'up', pc: [3 * T, 3 * T] },
  be: { pos: at(7, 14), dir: 'up', pc: [7 * T, 3 * T] },
  fe: { pos: at(3, 18), dir: 'right' },
  dp: { pos: at(7, 16), dir: 'left' },
  tt: { pos: at(7, 18), dir: 'left' },
};
// Đoạn đi dạo khi rảnh: đi ngang qua lại, không xuyên tường.
const WALKS = {
  db: [at(12, 12), at(18, 12)],
  be: [at(11, 18), at(17, 18)],
  fe: [at(1, 15), at(9, 15)],
  dp: [at(11, 20), at(18, 20)],
  tt: [at(1, 20), at(9, 20)],
};

const load = (name) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được hình ${name}`));
    image.src = `pixel/${name}.png`;
  });

export function officeScene(canvas, onPick, onAct = onPick) {
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actors = {};
  let internBusy = false;
  const drawn = {}; // vị trí nhân vật ở khung hình cuối, để bấm trúng
  let boss;
  let near; // vai đứng gần Boss nhất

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

  // Một nhân vật: vị trí, hướng và khung hình theo trạng thái.
  function pose(id, time) {
    const state = id === 'tt' ? (internBusy ? 'work' : 'idle') : (actors[id]?.state ?? 'idle');
    const seat = SEATS[id];
    if (state === 'work') {
      const frame = still ? 3 : 3 + (Math.floor(time / 280) % 2);
      return { state, pos: seat.pos, dir: seat.dir, frame };
    }
    if (state === 'help') return { state, pos: [seat.pos[0], seat.pos[1] + 2], dir: 'down', frame: 1 };
    const [a, b] = WALKS[id];
    const span = b[0] - a[0];
    const i = IDS.indexOf(id);
    const travel = still ? i * 20 : time / 45 + i * 57;
    const phase = travel % (span * 2);
    return {
      state,
      pos: [a[0] + (phase < span ? phase : span * 2 - phase), a[1]],
      dir: phase < span ? 'right' : 'left',
      frame: still ? 1 : [0, 1, 2, 1][Math.floor(time / 150) % 4],
    };
  }

  function start(images, scene) {
    let last;
    function draw(time) {
      const moving = boss.step(Math.min(0.05, (time - (last ?? time)) / 1000));
      last = time;
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, canvas.width, canvas.height);
      sprite(images.bg, 0, 0);
      const poses = IDS.map((id) => [id, pose(id, time)]);
      const layers = scene.map((item) => {
        let image = images[item.img];
        const lit = poses.some(
          ([id, p]) => p.state === 'work' && SEATS[id].pc?.[0] === item.x && SEATS[id].pc[1] === item.y,
        );
        if (lit) image = images[`PC_FRONT_ON_${still ? 1 : 1 + (Math.floor(time / 250) % 3)}`];
        return { z: item.z, paint: () => sprite(image, item.x, item.y, item.flip) };
      });
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        const row = ROW[p.dir === 'left' ? 'right' : p.dir];
        drawn[id] = p.pos;
        layers.push({
          z: y + 2,
          paint: () =>
            sprite(images[`char_${id}`], x - 8, y - 30, p.dir === 'left', p.frame * 16, row * 32, 16, 32),
        });
      }
      const [bx, by] = boss.pos;
      const bossFrame = moving ? [0, 1, 2, 1][Math.floor(time / 130) % 4] : 1;
      layers.push({
        z: by + 2,
        paint: () =>
          sprite(images.char_boss, bx - 8, by - 30, boss.dir === 'left', bossFrame * 16,
            ROW[boss.dir === 'left' ? 'right' : boss.dir] * 32, 16, 32),
      });
      near = poses
        .map(([id, p]) => ({ id, far: Math.hypot(p.pos[0] - bx, p.pos[1] - by) }))
        .filter((o) => o.id !== 'tt' && o.far < 30)
        .sort((a, b) => a.far - b.far)[0]?.id;
      layers.sort((a, b) => a.z - b.z).forEach((layer) => layer.paint());
      // Nhãn vẽ sau cùng để không bị đồ đạc che.
      for (const [id, p] of poses) {
        const [x, y] = p.pos;
        // Mọi nhãn nằm trên đầu, xếp chồng: tên, việc đang làm, lời gọi.
        const task = actors[id]?.label || (id === 'tt' && internBusy ? 'đang làm...' : '');
        label(NAMES[id], x, y - 27, '#fff');
        if (task) label(task.length > 18 ? `${task.slice(0, 17)}…` : task, x, y - 34, '#c9d4ff');
        if (p.state === 'help') label('! cần bạn', x, y - (task ? 41 : 34), '#ffb4a9');
      }
      label('Boss (bạn)', bx, by - 27, '#ffd76a');
      if (near) label(`Enter: giao việc ${NAMES[near]}`, bx, by + 9, '#ffd76a');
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
        ...[1, 2, 3].map((n) => `PC_FRONT_ON_${n}`),
      ]);
      const images = Object.fromEntries(await Promise.all([...names].map(async (n) => [n, await load(n)])));
      boss = createBoss(walk, at(5, 15).map((v, i) => (i ? v - 2 : v)));
      start(images, scene);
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
      ([id, [px, py]]) => id !== 'tt' && Math.abs(px - x) < 9 && y > py - 30 && y < py + 2,
    );
    if (hit) onPick(hit[0]);
    else boss?.walkTo(x, y);
  });
  // Phím chỉ có tác dụng khi khung văn phòng đang được chọn, để không cản việc gõ chữ.
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (event) => {
    if ((event.code === 'Enter' || event.code === 'KeyE') && near) {
      if (!event.repeat) onAct(near);
    }
    else if (!boss?.press(event.code)) return;
    event.preventDefault();
  });
  canvas.addEventListener('keyup', (event) => boss?.release(event.code));
  canvas.addEventListener('blur', () => boss?.stop());

  return {
    update(next) { actors = next; },
    busy(value) { internBusy = value; },
  };
}
