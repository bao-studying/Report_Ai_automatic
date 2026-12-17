import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findPath, cellOf, isFree, closeBossRoom } from '../office/public/path.mjs';
import { MEETING_SEATS, BOSS_SEAT } from '../office/public/meeting.mjs';
import { createCrowd, HOMES, SPOTS, STOP_RADIUS } from '../office/public/npc.mjs';
import { createBoss } from '../office/public/boss.mjs';

const walk = JSON.parse(fs.readFileSync(new URL('../office/public/pixel/walk.json', import.meta.url), 'utf8'));
const at = (col, row) => [col * 16 + 8, (row - 9) * 16 + 14];
const seats = {
  db: { pos: at(3, 14), dir: 'up' }, be: { pos: at(7, 14), dir: 'up' }, fe: { pos: at(3, 18), dir: 'right' },
  dp: { pos: at(7, 16), dir: 'left' }, tt: { pos: at(7, 18), dir: 'left' },
};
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
  const before = createBoss(walk, [88, 100]);
  before.walkTo(200, 100);
  for (let i = 0; i < 10; i++) before.step(0.05);
  const after = createBoss(walk, [88, 100], reload(before.snapshot()));
  assert.deepEqual(after.pos, before.pos);
  for (let i = 0; i < 200; i++) { before.step(0.05); after.step(0.05); }
  assert.deepEqual(after.pos, before.pos);
});

test('phòng Boss: Boss vào được tới máy tính, nhân vật khác bị chặn ở cửa kính', () => {
  const stand = [Math.floor(360 / 16), Math.floor(92 / 16)];
  assert.ok(isFree(walk, ...stand));
  assert.ok(findPath(walk, HOMES.fe, stand), 'Boss đi từ văn phòng tới máy tính');
  assert.ok(!isFree(walk, 22, 3) && !isFree(walk, 22, 4), 'bàn Boss không đi xuyên được');
  assert.equal(walk[0].length, 26);
  const closed = closeBossRoom(walk);
  assert.equal(findPath(closed, HOMES.fe, stand), null);
  const crowd = createCrowd({ walk: closed, seats, rand: seeded(5) });
  for (let i = 0; i < 6000; i++) {
    for (const p of Object.values(crowd.update(0.05, {}))) assert.ok(cellOf(p.pos)[0] < 19, `vào phòng Boss ${cellOf(p.pos)}`);
  }
});

test('chờ tích hợp: ôm hồ sơ vào phòng họp ngồi chờ, gộp xong thì ra', () => {
  const crowd = createCrowd({ walk, seats, meetingSeats: MEETING_SEATS, rand: seeded(5) });
  let out;
  for (let i = 0; i < 900; i++) out = crowd.update(0.05, { states: { be: 'merge' } });
  assert.deepEqual(out.be.pos, MEETING_SEATS.be.pos);
  assert.equal(out.be.anim, 'sit');
  // Người khác không được ngồi chiếm ghế đang chờ.
  for (let i = 0; i < 3000; i++) {
    out = crowd.update(0.05, { states: { be: 'merge' } });
    for (const [id, p] of Object.entries(out)) if (id !== 'be') assert.notDeepEqual(p.pos, MEETING_SEATS.be.pos);
  }
  for (let i = 0; i < 100; i++) out = crowd.update(0.05, { states: {} });
  assert.notDeepEqual(out.be.pos, MEETING_SEATS.be.pos);
});
