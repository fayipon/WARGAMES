import { test, expect } from '@playwright/test'

test('guest save, construction, skipped ad, successful ad, history and reload', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?goal=59')
  await expect(page.getByText('已自動儲存')).toBeVisible()
  await expect(page.locator('.goal')).toContainText('54 / 59')
  await page.getByRole('button', { name: '領主資料' }).click()
  await page.getByLabel('領主名稱').fill('松鼠')
  await page.getByLabel('村莊名稱').fill('山城')
  await page.getByRole('button', { name: '儲存名稱' }).click()
  await expect(page.locator('.town')).toContainText('山城')
  await page.getByRole('button', { name: '農田 02，等級 0' }).click()
  await page.locator('[data-test=build]').click()
  await expect(page.locator('.stores b')).toHaveText(['435', '415', '430', '480'])
  await page.reload()
  await expect(page.locator('.town')).toContainText('山城')
  await expect(page.locator('.ongoing')).toContainText('農田 02')
  await page.locator('.ongoing').click()
  await page.locator('[data-test=watch]').click()
  await page.locator('.skip').click()
  await expect(page.locator('.working')).toHaveCount(1)
  await page.locator('[data-test=watch]').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.cta')).toBeDisabled()
  await dialog.getByRole('button', { name: '領取加速' }).click({ timeout: 10000 })
  await expect(page.locator('.working')).toHaveCount(0)
  await expect(page.locator('h1')).toContainText('Lv. 1')
  await expect(page.locator('.stores small').last()).toContainText('+23')
  await expect(page.locator('.goal')).toContainText('挑戰成功')
  await page.getByRole('button', { name: '脆上下戰帖' }).click()
  await expect(dialog.locator('.invite-text')).toContainText('山城')
  const intent = new URL(await dialog.getByRole('link').getAttribute('href'))
  expect(intent.searchParams.get('text')).toContain('每小時 64 份')
  expect(intent.searchParams.has('url')).toBe(false)
  await dialog.getByRole('button', { name: '關閉' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: '農田 02，等級 1' })).toBeVisible()
  await page.getByRole('button', { name: '完工紀錄' }).click()
  await expect(page.locator('.record')).toHaveCount(1)
  await expect(page.locator('.record')).toContainText('農田 02')
  expect(errors).toEqual([])
})

test('D1 atomic write, validation, no guest crossover, no early or forged claim', async ({
  request,
  playwright,
}) => {
  const send = async (data) => request.post('/api/village', { data })
  const first = await (await send({ action: 'enter' })).json()
  const attempt = {
    action: 'build',
    revision: first.revision,
    id: 0,
    level: 0,
    cost: [0, 0, 0, 0],
    duration: 0,
  }
  const race = await Promise.all([send(attempt), send(attempt)])
  expect(race.map((r) => r.status()).sort()).toEqual([200, 409])
  const { village, revision } = await (await send({ action: 'sync' })).json()
  expect(village.stock[0] / 3600000).toBeCloseTo(460, 0)
  expect(village.job.end - village.job.start).toEqual(240000)
  const job = { start: village.job.start, id: 0 }
  const watching = await (await send({ action: 'watch', ...job, revision })).json()
  const token = watching.village.job.mock.token
  const claim = { action: 'claim', ...job, revision: watching.revision }
  expect((await send({ ...claim, token })).status()).toEqual(422)
  expect((await send({ ...claim, token: 'fake' })).status()).toEqual(422)
  const other = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:8787' })
  expect((await other.post('/api/village', { data: attempt })).status()).toBe(401)
  await other.dispose()
  const foreign = await request.post('/api/village', {
    data: attempt,
    headers: { Origin: 'https://example.org' },
  })
  expect(foreign.status()).toBe(403)
})

test('rejects malformed or oversized requests before creating a village', async ({ request }) => {
  for (const [data, status] of [
    ['null', 400],
    ['{', 400],
    ['{"action":"other"}', 400],
    ['1'.repeat(2049), 413],
  ]) {
    const response = await request.post('/api/village', {
      data,
      headers: { 'content-type': 'application/json' },
    })
    expect(response.status()).toBe(status)
    expect(response.headers()['set-cookie']).toBeUndefined()
  }
})

for (const width of [320, 390, 768, 1280, 1440]) {
  test('every plot is reachable at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await expect(page.getByText('已自動儲存')).toBeVisible()
    await expect(page.locator('.spot')).toHaveCount(18)
    for (let i = 0; i < 18; i++) {
      const spot = page.locator('.spot').nth(i)
      await spot.click({ timeout: 2000 })
      await expect(spot).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.eyebrow')).toContainText(String(i + 1).padStart(2, '0'))
    }
    await page.getByRole('button', { name: '放大地圖' }).click()
    await page.getByRole('button', { name: '縮回全景' }).click()
    await page.getByRole('button', { name: '隱藏地圖標記' }).click()
    await expect(page.locator('.spot')).toHaveCount(0)
    await page.getByRole('button', { name: '顯示地圖標記' }).click()
    await page.getByRole('button', { name: '村莊總覽', exact: true }).click()
    await expect(page.locator('.fieldList button')).toHaveCount(18)
    await page.locator('.fieldList button').nth(5).click()
    await expect(page.locator('h1')).toContainText('黏土坑')
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
  })
}
