import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath, cellOf, isFree } from '../office/public/path.mjs';
import { WALK, NPC_WALK, TILES } from '../office/public/world.mjs';
import { SEATS, BOSS_START, PC } from '../office/public/layout.mjs';
import { MEETING_SEATS, BOSS_SEAT } from '../office/public/meeting.mjs';
import { createCrowd, HOMES, SPOTS, STOP_RADIUS } from '../office/public/npc.mjs';
import { createBoss } from '../office/public/boss.mjs';

const walk = NPC_WALK;
const seats = SEATS;
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('nơi ở và chỗ làm việc vặt đều đi được và nối được với nhau', () => {
  for (const cell of Object.values(HOMES)) assert.ok(isFree(walk, ...cell));
  for (const spot of SPOTS) {
    assert.ok(isFree(walk, ...spot.cell), spot.id);
    for (const home of Object.values(HOMES)) assert.ok(findPath(walk, home, spot.cell), `${spot.id}`);
  }
});

test('đi dạo ngẫu nhiên không bao giờ bước vào ô cấm', () => {
  const crowd = createCrowd({ walk, seats, rand: seeded(7) });
  for (let i = 0; i < 6000; i++) {
    for (const p of Object.values(crowd.update(0.05, {}))) {
      // Ngồi ghế và bước vào, ra ghế thì được đè lên ô đồ đạc.
      if (p.anim === 'stand') assert.ok(isFree(walk, ...cellOf(p.pos)), `đứng ở ô cấm ${cellOf(p.pos)}`);
    }
  }
});

test('Boss lại gần thì nhân vật dừng, quay mặt về Boss và đi tiếp khi Boss rời đi', () => {
  const crowd = createCrowd({ walk, seats, rand: seeded(3) });
  let out;
  for (let i = 0; i < 400; i++) out = crowd.update(0.05, {});
  const target = out.be.pos;
  const boss = [target[0] - 20, target[1]];
  for (let i = 0; i < 40; i++) out = crowd.update(0.05, { boss });
  assert.equal(out.be.ready, true);
  assert.equal(out.be.dir, 'left');
  assert.equal(out.be.anim, 'stand');
  const frozenAt = out.be.pos;
  for (let i = 0; i < 100; i++) out = crowd.update(0.05, { boss });
  assert.deepEqual(out.be.pos, frozenAt);
  const away = [target[0] - STOP_RADIUS * 6, target[1]];
  for (let i = 0; i < 600; i++) out = crowd.update(0.05, { boss: away });
  assert.equal(out.be.ready, false);
});

test('có việc thì đi về ghế và ngồi làm, kể cả khi Boss ở gần', () => {
  const crowd = createCrowd({ walk, seats, rand: seeded(11) });
  let out;
  for (let i = 0; i < 2000; i++) out = crowd.update(0.05, { states: { db: 'work', fe: 'help' }, boss: seats.db.pos });
  assert.deepEqual(out.db.pos, seats.db.pos);
  assert.equal(out.db.anim, 'work');
  assert.equal(out.fe.anim, 'help');
});

test('họp: mọi người vào ngồi đúng ghế, tan họp thì rời phòng được', () => {
  const crowd = createCrowd({ walk, seats, meetingSeats: MEETING_SEATS, rand: seeded(5) });
  let out;
  for (let i = 0; i < 100; i++) crowd.update(0.05, {});
  const states = { db: 'work' };
  for (let i = 0; i < 600; i++) out = crowd.update(0.05, { states, boss: BOSS_SEAT.pos, meeting: true });
  for (const [id, seat] of Object.entries(MEETING_SEATS)) {
    assert.deepEqual(out[id].pos, seat.pos, id);
    assert.equal(out[id].anim, 'sit');
  }
  for (let i = 0; i < 1500; i++) out = crowd.update(0.05, { states });
  assert.deepEqual(out.db.pos, seats.db.pos);
  for (const id of ['be', 'fe', 'dp', 'tt']) assert.ok(out[id].anim !== 'stand' || isFree(walk, ...cellOf(out[id].pos)), id);
});

test('rảnh thì ngồi nhiều ghế khác nhau, không ai ngồi chồng, và nhường ghế cho chủ', () => {
  const crowd = createCrowd({ walk, seats, meetingSeats: MEETING_SEATS, rand: seeded(9) });
  const used = new Set();
  let out;
  for (let i = 0; i < 20000; i++) {
    out = crowd.update(0.05, {});
    const sitting = Object.values(out).filter((p) => p.anim === 'sit').map((p) => String(p.pos));
    assert.equal(new Set(sitting).size, sitting.length);
    sitting.forEach((p) => used.add(p));
  }
  assert.ok(used.size >= 6, `mới dùng ${used.size} ghế`);
  for (let i = 0; i < 1500; i++) out = crowd.update(0.05, { states: { db: 'work' } });
  assert.deepEqual(out.db.pos, seats.db.pos);
  for (const id of ['be', 'fe', 'dp', 'tt']) assert.notDeepEqual(out[id].pos, seats.db.pos);
});

const reload = (value) => JSON.parse(JSON.stringify(value));

test('tải lại trang: nhân vật tiếp tục đúng chỗ và đúng việc đang làm', () => {
  for (const [states, meeting, steps] of [[{}, false, 300], [{}, false, 900], [{ db: 'work' }, false, 40], [{}, true, 60]]) {
    const options = { walk, seats, meetingSeats: MEETING_SEATS };
    const before = createCrowd({ ...options, rand: seeded(9) });
    for (let i = 0; i < steps; i++) before.update(0.05, { states, meeting });
    const after = createCrowd({ ...options, rand: seeded(9), saved: reload(before.snapshot()) });
    assert.deepEqual(after.update(0, { states, meeting }), before.update(0, { states, meeting }));
  }
});

test('tải lại trang: chỗ làm việc vặt đang dùng vẫn được giữ', () => {
  const before = createCrowd({ walk, seats, rand: seeded(7) });
  for (let i = 0; i < 4000; i++) {
    before.update(0.05, {});
    const after = createCrowd({ walk, seats, rand: seeded(7), saved: reload(before.snapshot()) });
    const spots = Object.values(after.snapshot()).map((n) => n.spot?.id).filter(Boolean);
    assert.equal(new Set(spots).size, spots.length);
  }
});

test('dữ liệu lưu bị hỏng thì bắt đầu lại như mới', () => {
  const fresh = createCrowd({ walk, seats, rand: seeded(1) }).update(0, {});
  for (const saved of [null, 'x', { db: { pos: ['a', 1] } }, { db: { pos: [1, 1], mode: 'bay', path: [] } }]) {
    assert.deepEqual(createCrowd({ walk, seats, rand: seeded(1), saved }).update(0, {}), fresh);
  }
});

test('tải lại trang: Boss đứng đúng chỗ và đi tiếp đường đang đi', () => {
  const before = createBoss(walk, BOSS_START);
  before.walkTo(BOSS_START[0] + 60, BOSS_START[1]);
  for (let i = 0; i < 10; i++) before.step(0.05);
  const after = createBoss(walk, BOSS_START, reload(before.snapshot()));
  assert.deepEqual(after.pos, before.pos);
  for (let i = 0; i < 200; i++) { before.step(0.05); after.step(0.05); }
  assert.deepEqual(after.pos, before.pos);
});

test('phòng Boss: Boss vào được tới máy tính, nhân vật khác bị chặn ở cửa kính', () => {
  const stand = cellOf(PC.stand);
  assert.ok(isFree(WALK, ...stand));
  assert.ok(findPath(WALK, HOMES.fe, stand), 'Boss đi từ văn phòng tới máy tính');
  assert.ok(!isFree(WALK, ...cellOf([PC.x + 25, PC.y + 16])), 'bàn Boss không đi xuyên được');
  assert.equal(WALK[0].length, 37);
  assert.equal(findPath(NPC_WALK, HOMES.fe, stand), null);
  const crowd = createCrowd({ walk: NPC_WALK, seats, rand: seeded(5) });
  for (let i = 0; i < 6000; i++) {
    for (const p of Object.values(crowd.update(0.05, {}))) {
      const [col, row] = cellOf(p.pos);
      assert.ok(col < 27 || row < 8 || row > 16 || col > 36, `vào phòng Boss ${[col, row]}`);
    }
  }
});

test('tường và cửa khớp với lưới đi: mọi ô đi được đều là sàn hoặc cửa, cửa nối được hai phòng', () => {
  WALK.forEach((line, row) => [...line].forEach((cell, col) => {
    if (cell === '1') assert.ok('.D'.includes(TILES[row][col]), `ô đi được trên tường ${[col, row]}`);
  }));
  for (const door of [[19, 3], [19, 10], [9, 10], [20, 12], [27, 10]]) assert.ok(isFree(WALK, ...door), `cửa ${door}`);
  // mọi chỗ làm việc, ghế họp và đồ bấm được đều nối với nhau
  for (const target of [[24, 14], [16, 14], [26, 4], [30, 5], [12, 2]]) assert.ok(findPath(NPC_WALK, HOMES.db, target), `${target}`);
});
