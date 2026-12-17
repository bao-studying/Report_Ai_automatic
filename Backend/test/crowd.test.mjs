import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findPath, cellOf, isFree } from '../office/public/path.mjs';
import { MEETING_SEATS, BOSS_SEAT } from '../office/public/meeting.mjs';
import { createCrowd, HOMES, SPOTS, STOP_RADIUS } from '../office/public/npc.mjs';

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
      assert.ok(isFree(walk, ...cellOf(p.pos)), `ở ô cấm ${cellOf(p.pos)}`);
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
  for (const id of ['be', 'fe', 'dp', 'tt']) assert.ok(isFree(walk, ...cellOf(out[id].pos)), id);
});
