import { ref, computed, onMounted, onUnmounted, shallowRef } from 'vue'
import { advance, newVillage, FIELDS } from '../game/rules.js'

export function useVillage() {
  const base = shallowRef(null)
  const now = ref(0)
  const village = computed(() => (base.value ? advance(base.value, now.value) : newVillage(0)))
  const simulation = ref(false)
  const busy = ref(false)
  const failure = ref('')
  const message = ref('')
  const ready = computed(() => !!base.value)
  let revision = 0
  let clockStart = 0
  let popTimer
  let tickTimer
  let lastSync = 0

  function notify(text) {
    clearTimeout(popTimer)
    message.value = text
    popTimer = setTimeout(() => {
      message.value = ''
    }, 3500)
  }
  function tick() {
    if (!base.value) return
    const old = village.value.job
    now.value = base.value.at + Math.floor(performance.now() - clockStart)
    if (old && !village.value.job) notify(FIELDS[old.id].name + ' 升級完成！')
  }

  async function request(action, params) {
    const res = await fetch('/api/village', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, action, revision }),
      signal: AbortSignal.timeout(12000),
    })
    const data = await res.json()
    if (!res.ok) {
      if (res.status === 409 || res.status === 422) {
        await request('sync')
        notify(data.error)
        return false
      }
      throw new Error(data.error, { cause: 'api' })
    }
    revision = data.revision
    base.value = data.village
    simulation.value = data.simulation
    clockStart = performance.now()
    now.value = data.village.at
    lastSync = Date.now()
    failure.value = ''
    return true
  }

  async function send(action, params) {
    if (busy.value) return false
    busy.value = true
    try {
      return await request(action, params)
    } catch (err) {
      failure.value = err.cause === 'api' ? err.message : '無法連線，請檢查網路後重試'
      return false
    } finally {
      busy.value = false
    }
  }
  function connect() {
    return send(ready.value ? 'sync' : 'enter')
  }
  function resume() {
    if (document.visibilityState === 'visible') {
      tick()
      if (Date.now() - lastSync > 15000 || failure.value) connect()
    }
  }
  onMounted(() => {
    connect()
    tickTimer = setInterval(tick, 500)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
  })
  onUnmounted(() => {
    clearInterval(tickTimer)
    clearTimeout(popTimer)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('online', resume)
  })
  return { village, ready, simulation, busy, failure, message, send, connect, notify }
}

export function clock(ms) {
  const n = Math.ceil(Math.max(0, ms) / 1000)
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':')
}
export function label(id) {
  const f = FIELDS[id]
  return f.name + ' ' + String(f.number).padStart(2, '0')
}
