import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HOUR,
  FIELDS,
  MAX,
  PER_DAY,
  MOCK_SECONDS,
  KINDS,
  OUTPUT,
  PER_BUILD,
  dayKey,
  newVillage,
  act,
  advance,
  rates,
  quote,
  boost,
} from '../game/rules.js'

const time = Date.parse('2026-01-01T02:00:00Z')
const create = () => newVillage(time)
const start = (v, id = 0) => act(v, { action: 'build', id, level: v.levels[id] }, v.at)
const watch = (v) => act(v, { action: 'watch', start: v.job.start, id: v.job.id }, v.at, true)
function redeem(v, at = v.job.mock.ready) {
  return act(v, { action: 'claim', id: v.job.id, start: v.job.start, token: v.job.mock.token }, at, true)
}

test('18 independent plots, one human guest and a 4/4/4/6 village', () => {
  const v = create()
  assert.equal(v.race, 'human')
  assert.equal(v.levels.length, 18)
  assert.deepEqual(
    KINDS.map((_, type) => FIELDS.filter((f) => f.type === type).length),
    [4, 4, 4, 6],
  )
  assert.deepEqual(v.stock, Array(4).fill(500 * HOUR))
  assert.deepEqual(rates(v.levels), [12, 12, 12, 18])
  assert.deepEqual(
    advance(v, time + 2 * HOUR).stock,
    [524, 524, 524, 536].map((q) => q * HOUR),
  )
})

test('a single build charges once and moves exactly one plot on completion', () => {
  const v = start(create(), 14)
  assert.deepEqual(
    v.stock,
    [435, 415, 430, 480].map((q) => q * HOUR),
  )
  assert.throws(() => start(v, 0), /忙碌/)
  assert.equal(advance(v, v.job.end - 1).levels[14], 0)
  const after = advance(v, v.job.end)
  assert.equal(after.job, null)
  assert.equal(after.levels[14], 1)
  assert.equal(after.levels[13], 0)
  assert.deepEqual(rates(after.levels), [12, 12, 12, 23])
  assert.equal(advance(after, after.at).history.length, 1)
  assert.equal(v.levels[14], 0)
})

test('offline earnings split on the finish boundary with no rounding losses', () => {
  const v = start(create())
  const end = v.job.end
  const later = advance(v, end + 3 * HOUR)
  assert.equal(later.stock[0], 460 * HOUR + 12 * (end - time) + 17 * 3 * HOUR)
  const partial = advance(advance(v, time + 12345), end + 11111)
  assert.deepEqual(advance(partial, later.at), later)
  assert.deepEqual(advance(later, time - 1), later)
})

test('all 18 plots can reach level 10, histories capped at 12', () => {
  let v = create()
  for (let lv = 0; lv < MAX; lv++) {
    for (let id = 0; id < 18; id++) {
      v.stock.fill(20000 * HOUR)
      const building = start(v, id)
      v = advance(building, building.job.end)
      assert.equal(v.levels[id], lv + 1)
      assert.ok(OUTPUT[lv + 1] > OUTPUT[lv])
    }
  }
  assert.equal(quote(0, MAX), null)
  assert.throws(() => start(v, 0), /最高等級/)
  assert.equal(v.history.length, 12)
})

test('out-of-bounds IDs, stale level, lack of resources and arbitrary actions are rejected', () => {
  const v = create()
  for (const id of [18, -1, 3.5, '0', null]) assert.throws(() => start(v, id), /找不到/)
  assert.throws(() => act(v, { action: 'build', id: 2, level: 3 }, v.at), /等級/)
  assert.throws(() => act(v, { action: 'money', id: 2 }, v.at), /操作/)
  v.stock[1] = 0
  assert.throws(() => start(v), /資源不足/)
  assert.equal(v.job, null)
})

test('profile validates names and does not accept changes to resources, race or clock', () => {
  const input = { action: 'rename', name: ' 松風村 ', lord: '月光', race: 'other', stock: [1], at: 0 }
  for (const name of ['    ', '弓'.repeat(13), '\u202e', 45])
    assert.throws(() => act(create(), { ...input, name }, time), /名稱/)
  const v = act(create(), input, time)
  assert.deepEqual(v, { ...create(), lord: '月光', name: '松風村' })
})

test('short ad completes a short job only after watching. No production grants or replay', () => {
  const v = start(create())
  assert.throws(() => act(v, { action: 'watch', id: 0, start: time }, time), /操作/)
  const a = watch(v)
  const ready = time + MOCK_SECONDS * 1000
  assert.throws(() => redeem(a, ready - 1), /尚未/)
  const done = redeem(a)
  assert.equal(done.job, null)
  assert.equal(done.rewarded, 1)
  assert.equal(done.levels[0], 1)
  assert.equal(done.history[0].at, ready)
  assert.equal(advance(a, ready).rewarded, 0)
  assert.throws(
    () => act(done, { action: 'claim', id: 0, start: time, token: a.job.mock.token }, ready, true),
    /已結束/,
  )
})

test('speedup scales, caps and respects daily and per-job limits even on a second day', () => {
  assert.deepEqual(
    [2, 10, 50, 600].map((m) => boost(m * 60000) / 60000),
    [2, 5, 10, 60],
  )
  let v = start(create())
  v.job.end = time + 10 * HOUR
  const first = watch(v)
  assert.throws(() => redeem(first, first.job.mock.ready + 120001), /逾時/)
  v = redeem(first)
  assert.equal(v.job.end, time + 9 * HOUR)
  assert.throws(
    () => act(v, { action: 'claim', id: 0, start: time, token: first.job.mock.token }, v.at, true),
    /失效/,
  )
  for (let i = 1; i < PER_BUILD; i++) v = redeem(watch(v))
  assert.throws(() => watch(v), /上限/)
  const another = start(create())
  another.job.end = time + 17 * HOUR
  another.rewarded = PER_DAY
  assert.throws(() => watch(another), /上限/)
  const midnight = Date.parse('2026-01-01T16:00:00Z')
  assert.equal(dayKey(midnight) - dayKey(midnight - 1), 1)
  assert.equal(advance(another, midnight - 1).rewarded, PER_DAY)
  assert.equal(watch(advance(another, midnight)).rewarded, 0)
})
