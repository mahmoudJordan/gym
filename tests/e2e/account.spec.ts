import { expect, test, type Page } from '@playwright/test'

async function onboard(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Welcome to')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click()
}

test('onboarding lets the user pick training days and the week strip follows them', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue' }).click()
  // Default Mon/Tue/Thu/Fri; switch to Tue/Thu/Sat/Sun → the four-day gym plan stays suggested.
  for (const d of ['Mon', 'Fri', 'Sat', 'Sun']) await page.getByRole('button', { name: d }).click()
  await expect(page.getByText('we suggest Gym Plan')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Gym Plan' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('tab', { name: /^Mon .*, (rest|today)$/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /^Tue .*, (today|missed|upcoming|done)$/ })).toBeVisible()
  await page.getByRole('tab', { name: /^Sun / }).click()
  await expect(page.getByRole('heading', { name: /Lower|Upper/ })).toBeVisible()
})

test('create an account, log a workout, and see it synced on a fresh device', async ({ browser }) => {
  const email = `e2e-${Date.now()}@example.com`
  const password = 'correct-horse-battery'

  // Device 1: sign up, then do a workout.
  const ctx1 = await browser.newContext()
  const page = await ctx1.newPage()
  await onboard(page)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('link', { name: /Account/ }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/Password/).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page.getByText('Signed in as')).toBeVisible()
  await expect(page.getByText(/Synced/)).toBeVisible({ timeout: 10_000 })

  await page.getByRole('link', { name: 'Today' }).click()
  await page.getByRole('tab', { name: /^Mon / }).click()
  await page.getByRole('button', { name: /^Start/ }).click()
  await page.getByTestId('done').click()
  await page.getByTestId('skip-rest').click()
  await expect(page.getByTestId('skip-rest')).toBeHidden()
  await page.getByRole('button', { name: 'Exercise list' }).click()
  await page.getByRole('button', { name: 'Finish workout now' }).click()
  await expect(page.getByText('What you did')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByText(/· synced/)).toBeVisible({ timeout: 10_000 })
  await ctx1.close()

  // Device 2: fresh storage, sign in, the workout and the last weights are there.
  const ctx2 = await browser.newContext()
  const page2 = await ctx2.newPage()
  await onboard(page2)
  await page2.getByRole('link', { name: 'Settings' }).click()
  await page2.getByRole('link', { name: /Account/ }).click()
  await page2.getByRole('button', { name: 'Sign in', exact: true }).first().click()
  await page2.getByLabel('Email').fill(email)
  await page2.getByLabel(/Password/).fill(password)
  await page2.getByRole('button', { name: 'Sign in', exact: true }).last().click()
  await expect(page2.getByText('Signed in as')).toBeVisible()
  await expect(page2.getByText(/Synced/)).toBeVisible({ timeout: 10_000 })
  await page2.getByRole('link', { name: 'Progress' }).click()
  await expect(page2.getByTestId('workouts-count')).toHaveText('1')
  await ctx2.close()
})

test('onboarding offers an account; a second device signing in there gets the saved program', async ({ browser }) => {
  const email = `e2e-onb-${Date.now()}@example.com`
  const password = 'correct-horse-battery'

  // Device 1: drop to three days (Full Body Starter, not the default), then create the account on the last onboarding step.
  const ctx1 = await browser.newContext()
  const page = await ctx1.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Fri' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Full Body Starter' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Save your progress' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/Password/).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page.getByText('Full Body Starter')).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByText(/· synced/)).toBeVisible({ timeout: 10_000 })
  await ctx1.close()

  // Device 2: skip straight to the account step and sign in; the account's program wins over the defaults.
  const ctx2 = await browser.newContext()
  const page2 = await ctx2.newPage()
  await page2.goto('/')
  await page2.getByRole('button', { name: 'Skip' }).click()
  await page2.getByRole('button', { name: 'Sign in', exact: true }).first().click()
  await page2.getByLabel('Email').fill(email)
  await page2.getByLabel(/Password/).fill(password)
  await page2.getByRole('button', { name: 'Sign in', exact: true }).last().click()
  await expect(page2.getByText('Full Body Starter')).toBeVisible()
  await ctx2.close()
})
