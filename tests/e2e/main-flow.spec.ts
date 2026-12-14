import { expect, test, type Page } from '@playwright/test'

/** First run: onboarding with defaults, then pick Monday on the week strip so the test works on any weekday. */
async function onboardAndOpenMonday(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Welcome to')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('heading', { name: /Today|day$/ })).toBeVisible()
  await page.getByRole('tab', { name: /^Mon / }).click()
  await expect(page.getByRole('button', { name: /^Start/ })).toBeVisible()
}

async function startWorkout(page: Page) {
  await onboardAndOpenMonday(page)
  await page.getByRole('button', { name: /^Start/ }).click()
  await expect(page.getByTestId('set-counter')).toContainText('Set 1 of 3')
}

async function logSetAndSkipRest(page: Page) {
  await page.getByTestId('done').click()
  const skip = page.getByTestId('skip-rest')
  await expect(skip.or(page.getByText('What you did'))).toBeVisible()
  if (await skip.isVisible()) await skip.click()
  await expect(skip).toBeHidden()
}

test('first run: pick program, complete a workout, see last weights next time', async ({ page }) => {
  await startWorkout(page)

  // One-tap weight adjust, then Done: no keyboard needed.
  await page.getByRole('button', { name: 'Increase Weight' }).click()
  await page.getByTestId('done').click()
  await expect(page.getByRole('dialog', { name: 'Rest timer' })).toBeVisible()
  await page.getByTestId('skip-rest').click()
  await expect(page.getByTestId('skip-rest')).toBeHidden()
  await expect(page.getByTestId('set-counter')).toContainText('Set 2 of 3')

  // Finish every remaining set with the thumb only.
  for (let i = 0; i < 40 && !page.url().includes('/summary/'); i++) {
    await logSetAndSkipRest(page)
  }
  await expect(page.getByText('What you did')).toBeVisible()
  await expect(page.getByText('Duration')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()

  // Today now shows the session as completed and the "last" weights on the list.
  await expect(page.getByText('Completed')).toBeVisible()
  await expect(page.getByText(/last .* × /).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^Start/ })).toHaveCount(0)
})

test('an in-progress workout survives a reload', async ({ page }) => {
  await startWorkout(page)
  await page.getByTestId('done').click()
  await page.getByTestId('skip-rest').click()
  await expect(page.getByTestId('set-counter')).toContainText('Set 2 of 3')
  await page.waitForTimeout(500) // let the IndexedDB write land, as a real pause between sets would

  await page.reload()
  await expect(page.getByTestId('set-counter')).toContainText('Set 2 of 3')
  await expect(page.getByRole('button', { name: 'Edit set 1' })).toBeVisible()

  // Leaving shows a Resume button on Today.
  await page.getByRole('button', { name: 'Leave workout' }).click()
  await page.getByRole('button', { name: 'Leave', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Resume workout' })).toBeVisible()
})

test('the rest timer reaches zero and moves to the next set', async ({ page }) => {
  await startWorkout(page)
  await page.getByTestId('done').click()
  const dialog = page.getByRole('dialog', { name: 'Rest timer' })
  await expect(dialog).toBeVisible()
  // −15 s eight times brings a 90 s rest down to the 1 s floor.
  const minus = page.getByRole('button', { name: '−15 s' })
  for (let i = 0; i < 8; i++) await minus.click()
  await expect(dialog).toBeHidden({ timeout: 10_000 })
  await expect(page.getByTestId('set-counter')).toContainText('Set 2 of 3')
})

test('a logged set can be undone with one tap', async ({ page }) => {
  await startWorkout(page)
  await page.getByTestId('done').click()
  await page.getByTestId('skip-rest').click()
  await page.getByRole('button', { name: 'Edit set 1' }).click()
  await page.getByRole('button', { name: 'Undo set' }).click()
  await expect(page.getByTestId('set-counter')).toContainText('Set 1 of 3')
  await expect(page.getByRole('button', { name: 'Edit set 1' })).toHaveCount(0)
})

test('tutorial animation is one tap from the logging screen', async ({ page }) => {
  await startWorkout(page)
  await page.getByRole('button', { name: /How to do / }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('How to do it')).toBeVisible()
  await expect(dialog.getByRole('img', { name: / animation$/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('How to do it')).toHaveCount(0)
})

test('exercise actions: later, restart, switch and jump', async ({ page }) => {
  await startWorkout(page)
  const title = page.locator('.display.text-2xl').first()
  const first = (await title.textContent())!

  // Later: the exercise moves to the end and the next one comes up.
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(title).not.toHaveText(first)
  await expect(page.getByRole('button', { name: /How to do / })).toHaveCount(1) // slide animation finished
  const second = (await title.textContent())!

  // Restart: logged sets are wiped and the counter returns to set 1.
  await page.getByTestId('done').click()
  await page.getByTestId('skip-rest').click()
  await expect(page.getByTestId('set-counter')).toContainText('Set 2 of 3')
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restart' }).click()
  await expect(page.getByTestId('set-counter')).toContainText('Set 1 of 3')
  await expect(page.getByRole('button', { name: 'Edit set 1' })).toHaveCount(0)

  // Switch: pick the first alternative.
  await page.getByRole('button', { name: 'Switch' }).click()
  await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click()
  await expect(title).not.toHaveText(second)

  // Jump: the delayed exercise is last in the list; every exercise has three sets.
  await expect(page.getByRole('button', { name: /How to do / })).toHaveCount(1)
  await page.getByRole('button', { name: 'Jump' }).click()
  const rows = page.getByRole('dialog').getByRole('listitem')
  await expect(rows.last()).toContainText(first)
  await expect(page.getByRole('dialog').getByText('0 of 3 sets')).toHaveCount(await rows.count())
  await rows.last().getByRole('button').first().click()
  await expect(title).toHaveText(first)
})

test('the gym plan is the default program, and older installs are switched to it once', async ({ page }) => {
  await onboardAndOpenMonday(page)
  await expect(page.getByText('Gym Plan')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 1 · Upper' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Machine chest press 3 × 10/ })).toBeVisible()
  await page.getByRole('tab', { name: /^Fri / }).click()
  await expect(page.getByRole('heading', { name: 'Day 4 · Lower' })).toBeVisible()

  // Simulate an install from before the gym plan: old program, no content version.
  await page.evaluate(async () => {
    const open = indexedDB.open('liftday')
    const db: IDBDatabase = await new Promise((res, rej) => { open.onsuccess = () => res(open.result); open.onerror = () => rej(open.error) })
    const store = db.transaction('settings', 'readwrite').objectStore('settings')
    const cur: Record<string, unknown> = await new Promise((res) => { const r = store.get('settings'); r.onsuccess = () => res(r.result) })
    delete cur.contentVersion
    await new Promise((res) => { const r = store.put({ ...cur, programId: 'full-body-starter', trainingDays: ['mon', 'wed', 'fri'] }); r.onsuccess = () => res(null) })
    db.close()
  })
  await page.reload()
  await expect(page.getByText('Gym Plan')).toBeVisible()

  // A later manual choice sticks.
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Full Body Starter/ }).click()
  await page.reload()
  await page.getByRole('link', { name: 'Today' }).click()
  await expect(page.getByText('Full Body Starter')).toBeVisible()
})
