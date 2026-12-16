// Văn phòng pixel vẽ hoàn toàn bằng mã, không dùng hình của bên khác.
const COLORS = { db: '#4f9d8f', be: '#c96a4a', fe: '#8a6bbf', dp: '#c9a13b', tt: '#6c8ebf' };
const DESKS = [
  { id: 'db', x: 34, y: 46 },
  { id: 'be', x: 110, y: 46 },
  { id: 'fe', x: 186, y: 46 },
  { id: 'dp', x: 262, y: 46 },
];

export function officeScene(canvas, onPick) {
  const g = canvas.getContext('2d');
  g.scale(canvas.width / 320, canvas.height / 150); // toạ độ vẽ luôn là 320x150
  let actors = {};
  let internBusy = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const box = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const text = (value, x, y, color = '#f4efe6') => {
    g.fillStyle = color;
    g.font = '7px monospace';
    g.textAlign = 'center';
    g.fillText(value, x, y);
  };

  function person(x, y, shirt, step) {
    box(x - 4, y - 14, 8, 7, '#f1c7a3');
    box(x - 5, y - 16, 10, 4, '#3b2b2b');
    box(x - 2, y - 11, 1, 2, '#222');
    box(x + 2, y - 11, 1, 2, '#222');
    box(x - 5, y - 7, 10, 8, shirt);
    box(x - 4, y + 1, 3, step ? 4 : 5, '#2f3442');
    box(x + 1, y + 1, 3, step ? 5 : 4, '#2f3442');
  }

  function desk(x, y, lit) {
    box(x - 18, y, 36, 10, '#8a6240');
    box(x - 16, y + 10, 3, 7, '#6b4a30');
    box(x + 13, y + 10, 3, 7, '#6b4a30');
    box(x - 8, y - 11, 16, 11, '#20242e');
    box(x - 6, y - 9, 12, 7, lit ? '#9fe8c8' : '#3b4252');
  }

  function bubble(x, y, mark) {
    box(x - 5, y - 9, 10, 10, '#fff');
    box(x - 1, y + 1, 2, 2, '#fff');
    text(mark, x, y - 1, '#b3261e');
  }

  function draw(time) {
    const tick = still ? 0 : Math.floor(time / 300);
    box(0, 0, 320, 62, '#4a5066');
    box(0, 62, 320, 88, '#6d5b4b');
    for (let x = 0; x < 320; x += 20) box(x, 62, 1, 88, '#645343');
    for (const x of [20, 140, 260]) {
      box(x, 6, 34, 18, '#2b3350');
      box(x + 16, 6, 2, 18, '#4a5066');
    }

    DESKS.forEach((d, i) => {
      const actor = actors[d.id] ?? { state: 'idle', label: '' };
      const shirt = COLORS[d.id];
      if (actor.state === 'work') {
        person(d.x, d.y + 22, shirt, false);
        desk(d.x, d.y + 26, tick % 4 !== 0);
        box(d.x - 7 + (tick % 2) * 10, d.y + 24, 3, 2, '#f1c7a3');
      } else {
        desk(d.x, d.y + 26, false);
        if (actor.state === 'help') {
          person(d.x, d.y + 56, shirt, false);
          bubble(d.x + 10, d.y + 38, '!');
        } else {
          // Đi dạo trong phần sàn trước bàn mình.
          const t = still ? 0 : time / 2200 + i * 1.7;
          person(d.x + Math.sin(t) * 24, d.y + 62 + Math.cos(t * 0.7) * 6, shirt, tick % 2 === 0);
        }
      }
      text(d.id.toUpperCase(), d.x, d.y - 4);
      if (actor.label) text(actor.label.slice(0, 15), d.x, d.y + 5, '#c9d4ff');
    });

    // Thực tập sinh: chạy qua lại khi đang có việc.
    const ix = internBusy && !still ? 160 + Math.sin(time / 250) * 130 : 300;
    person(ix, 143, COLORS.tt, internBusy && tick % 2 === 0);
    text(internBusy ? 'đang chạy việc...' : 'thực tập', Math.min(ix, 290), 122);
    requestAnimationFrame(draw);
  }

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * 320) / rect.width;
    const hit = DESKS.find((d) => Math.abs(d.x - x) < 36);
    if (hit) onPick(hit.id);
  });
  requestAnimationFrame(draw);

  return {
    update(next) { actors = next; },
    busy(value) { internBusy = value; },
  };
}
