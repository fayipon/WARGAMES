import { act, advance, newVillage, GameError } from '../game/rules.js'

function reply(data, status = 200, extra = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...extra } })
}

async function hash(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

async function handle(request, env) {
  const url = new URL(request.url)
  if (url.pathname !== '/api/village') return reply({ error: '找不到頁面' }, 404)
  if (request.method !== 'POST') return reply({ error: '請使用 POST' }, 405, { Allow: 'POST' })
  const origin = request.headers.get('origin')
  if (
    (origin && origin !== url.origin) ||
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    !request.headers.get('content-type')?.startsWith('application/json')
  ) {
    return reply({ error: '來源不符' }, 403)
  }
  const maxBytes = 2048
  if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: '請求過長' }, 413)
  const body = new Uint8Array(maxBytes)
  let size = 0
  for await (const chunk of request.body ?? []) {
    if (size + chunk.length > maxBytes) return reply({ error: '請求過長' }, 413)
    body.set(chunk, size)
    size += chunk.length
  }
  let input
  try {
    input = JSON.parse(new TextDecoder().decode(body.subarray(0, size)))
  } catch {
    return reply({ error: '請求格式錯誤' }, 400)
  }
  if (!['enter', 'sync', 'rename', 'build', 'watch', 'claim'].includes(input?.action))
    return reply({ error: '請求格式錯誤' }, 400)

  // The mock must never grant a reward on a deployed origin.
  const simulation = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  const token = request.headers.get('cookie')?.match(/(?:^|;\s*)wg=([a-f0-9]{64})(?:;|$)/)?.[1]
  const key = token && (await hash(token))
  const row =
    key &&
    (await env.DB.prepare('SELECT state, revision FROM villages WHERE session_hash = ?')
      .bind(key)
      .first())
  const time = Date.now()
  if (!row) {
    if (input.action !== 'enter') return reply({ error: '找不到訪客存檔，請重新載入' }, 401)
    const session = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
    const village = newVillage(time)
    await env.DB.prepare('INSERT INTO villages(session_hash, state) VALUES(?, ?)')
      .bind(await hash(session), JSON.stringify(village))
      .run()
    const cookie =
      'wg=' +
      session +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' +
      (url.protocol === 'https:' ? '; Secure' : '')
    return reply({ village, revision: 0, simulation }, 201, { 'Set-Cookie': cookie })
  }
  const saved = JSON.parse(row.state)
  if (input.action === 'enter' || input.action === 'sync') {
    return reply({ village: advance(saved, time), revision: row.revision, simulation })
  }
  // Stale tabs, retries and simultaneous clicks cannot spend a balance twice.
  const stale = () => reply({ error: '村莊狀態已變更，已重新同步' }, 409)
  if (input.revision !== row.revision) return stale()
  const village = act(saved, input, time, simulation)
  const result = await env.DB.prepare(
    'UPDATE villages SET state = ?, revision = revision + 1 WHERE session_hash = ? AND revision = ?',
  )
    .bind(JSON.stringify(village), key, row.revision)
    .run()
  if (result.meta.changes !== 1) return stale()
  return reply({ village, revision: row.revision + 1, simulation })
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch (error) {
      if (error instanceof GameError) return reply({ error: error.message }, 422)
      console.error('Village request failed', error.name)
      return reply({ error: '暫時無法連線，請稍後重試' }, 503)
    }
  },
}
