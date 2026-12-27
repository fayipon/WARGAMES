import { test } from 'node:test'
import assert from 'node:assert/strict'
import { invitation, readGoal } from '../game/challenge.js'

test('public challenge includes a bounded target, no previous URL state, and encodes the village name', () => {
  const page = new URL('https://village.example/?goal=123&foo=private#old')
  const draft = invitation('夏&秋#1', 59, page)
  const intent = new URL(draft.intent)
  assert.equal(intent.origin + intent.pathname, 'https://www.threads.com/intent/post')
  assert.match(intent.searchParams.get('text'), /夏&秋#1/)
  assert.equal(intent.searchParams.get('url'), 'https://village.example/?goal=64')
  assert.equal(readGoal(new URL(draft.link)), 64)
  assert.equal(readGoal(new URL(invitation('山城', 5400, page).link)), 5400)
})

test('local links stay private and invalid targets are ignored', () => {
  for (const origin of ['http://127.0.0.1:8787', 'https://localhost', 'http://[::1]']) {
    const draft = invitation('山城', 54, new URL(origin))
    assert.equal(draft.link, '')
    assert.equal(new URL(draft.intent).searchParams.has('url'), false)
  }
  for (const raw of ['54', '-1', '5401', '92.5', 'abc', 'Infinity', '']) {
    assert.equal(readGoal(new URL('https://village.example/?goal=' + raw)), null)
  }
})
