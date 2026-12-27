import { FIELDS, OUTPUT, MAX } from './rules.js'

const start = FIELDS.length * OUTPUT[0]
const limit = FIELDS.length * OUTPUT[MAX]

// A challenge is just a target for the visitor. It never awards resources.
export function readGoal(url) {
  const target = Number(url.searchParams.get('goal'))
  return Number.isInteger(target) && target > start && target <= limit ? target : null
}

export function invitation(name, hourly, page) {
  const goal = Math.min(hourly + OUTPUT[1] - OUTPUT[0], limit)
  const text = `我在《脆上建國》蓋了「${name}」🏰\n18 塊田，每小時產出 ${hourly} 份資源。\n換你了！你會先升級哪塊田，挑戰每小時 ${goal} 份？`
  const intent = new URL('https://www.threads.com/intent/post')
  intent.searchParams.set('text', text)
  // Rebuild the URL from scratch. Never forward a visitor's query, fragment or local address.
  const local = page.protocol !== 'https:' || ['127.0.0.1', 'localhost', '[::1]'].includes(page.hostname)
  const link = local ? '' : page.origin + '/?goal=' + goal
  if (link) intent.searchParams.set('url', link)
  return { text, link, intent: intent.href }
}
