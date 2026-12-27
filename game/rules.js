// Integer resource-milliseconds let frequent actions and one long absence agree.
export const HOUR = 3_600_000
export const RACE = { id: 'human', name: '人類' }
export const OUTPUT = [3, 8, 15, 24, 36, 52, 75, 108, 152, 212, 300]
export const MAX = OUTPUT.length - 1
export const KINDS = [
  { name: '伐木場', resource: '木材', cost: [40, 95, 50, 55], seconds: 240, count: 4 },
  { name: '黏土坑', resource: '黏土', cost: [75, 40, 75, 50], seconds: 180, count: 4 },
  { name: '鐵礦場', resource: '鐵礦', cost: [95, 80, 30, 55], seconds: 360, count: 4 },
  { name: '農田', resource: '糧食', cost: [65, 85, 70, 20], seconds: 120, count: 6 },
]
export const FIELDS = KINDS.flatMap((kind, type) =>
  Array.from({ length: kind.count }, (_, i) => ({ type, number: i + 1, name: kind.name })),
)
export const MOCK_SECONDS = 5
export const PER_BUILD = 3
export const PER_DAY = 10
export const dayKey = (t) => Math.floor((t + 8 * HOUR) / (24 * HOUR))

export class GameError extends Error {}
function check(valid, message) {
  if (!valid) throw new GameError(message)
}

export function newVillage(now) {
  return {
    name: '青禾村',
    lord: '旅人',
    race: RACE.id,
    at: now,
    stock: KINDS.map(() => 500 * HOUR),
    levels: FIELDS.map(() => 0),
    job: null,
    day: dayKey(now),
    rewarded: 0,
    history: [],
  }
}

export function quote(id, level) {
  const kind = KINDS[FIELDS[id].type]
  if (level >= MAX) return null
  return {
    cost: kind.cost.map((x) => Math.round((x * 1.57 ** level) / 5) * 5),
    duration: 10000 * Math.round(((kind.seconds + 180) * 1.52 ** level - 180) / 10),
    level: level + 1,
  }
}

export function rates(levels) {
  const total = KINDS.map(() => 0)
  levels.forEach((level, id) => {
    total[FIELDS[id].type] += OUTPUT[level]
  })
  return total
}

export function canAfford(stock, cost) {
  return cost.every((n, i) => stock[i] >= n * HOUR)
}

function accrue(v, to) {
  const perHour = rates(v.levels)
  v.stock = v.stock.map((n, i) => n + (to - v.at) * perHour[i])
  v.at = to
}

function finish(v) {
  const id = v.job.id
  v.levels[id]++
  v.history.unshift({ id, level: v.levels[id], at: v.at })
  v.history.length = Math.min(12, v.history.length)
  v.job = null
}

// Advance on a copy. Reads can project a completed build without a DB write.
export function advance(saved, time) {
  const v = structuredClone(saved)
  const to = Math.max(time, v.at)
  if (v.job && v.job.end <= to) {
    accrue(v, v.job.end)
    finish(v)
  }
  accrue(v, to)
  if (v.day !== dayKey(to)) {
    v.day = dayKey(to)
    v.rewarded = 0
  }
  return v
}

export function boost(remaining) {
  return Math.min(remaining, HOUR, Math.max(300_000, Math.ceil(remaining / 5)))
}

function validName(raw) {
  const name = typeof raw === 'string' ? raw.normalize('NFC').trim() : ''
  check(name && [...name].length <= 12 && !/[\p{Cc}\p{Cf}]/u.test(name), '名稱請使用 1 到 12 個可見字元')
  return name
}

export function act(saved, input, now, allowSimulation = false) {
  const v = advance(saved, now)
  const { action, id } = input
  if (action === 'rename') {
    v.lord = validName(input.lord)
    v.name = validName(input.name)
    return v
  }
  check(Number.isInteger(id) && id >= 0 && id < FIELDS.length, '找不到這塊資源田')
  if (action === 'build') {
    check(!v.job, '建築工人正在忙碌')
    check(input.level === v.levels[id], '等級已改變，請重新選擇')
    const next = quote(id, v.levels[id])
    check(next, '已達到最高等級')
    check(canAfford(v.stock, next.cost), '資源不足')
    v.stock = v.stock.map((n, i) => n - next.cost[i] * HOUR)
    v.job = { id, start: v.at, end: v.at + next.duration, boosts: 0 }
    return v
  }
  check(allowSimulation && ['watch', 'claim'].includes(action), '無法使用這個操作')
  const job = v.job
  check(job && job.id === id && job.start === input.start, '這項工程已結束')
  check(job.boosts < PER_BUILD && v.rewarded < PER_DAY, '已達加速次數上限')
  if (action === 'watch') {
    check(job.end - v.at > MOCK_SECONDS * 1000, '即將完工，不需要加速')
    job.mock = { token: crypto.randomUUID(), ready: v.at + MOCK_SECONDS * 1000 }
  } else {
    check(job.mock && job.mock.token === input.token, '這次加速已失效')
    check(v.at >= job.mock.ready && v.at < job.mock.ready + 120000, '廣告尚未看完或已逾時')
    delete job.mock
    job.boosts++
    v.rewarded++
    job.end -= boost(job.end - v.at)
    if (job.end <= v.at) finish(v)
  }
  return v
}
