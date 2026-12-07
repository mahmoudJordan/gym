import { expect, test } from '@playwright/test'

test('live app loads, registers the service worker and reaches the API', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await expect(page.getByText('Welcome to')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('live-onboarding.png') })

  // Secure context + service worker: required for install and offline.
  const sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported'
    const reg = await navigator.serviceWorker.ready
    return reg.active ? reg.scope : 'no-active-worker'
  })
  expect(sw).toContain('/gym/')

  // API reachable under the sub-path, with credentials.
  const health = await page.evaluate(async () => (await fetch(new URL('api/health', document.baseURI).toString())).json())
  expect(health.ok).toBe(true)
  const me = await page.evaluate(async () => (await fetch(new URL('api/auth/me', document.baseURI).toString(), { credentials: 'include' })).status)
  expect(me).toBe(401)

  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('tablist', { name: 'This week' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('live-today.png') })
  expect(errors).toEqual([])
})
