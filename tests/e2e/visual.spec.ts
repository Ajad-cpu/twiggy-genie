import { expect, test } from '@playwright/test'

const sizes = [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]
test('responsive routes render with real catalogue data and no browser or HTTP errors', async ({ page }) => {
  test.setTimeout(360000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push('Page error ' + e.name))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('Console error ' + m.location().lineNumber)
  })
  page.on('response', (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + ' ' + new URL(r.url()).pathname.split('/').slice(0, 3).join('/'))
  })
  page.on('requestfailed', (r) => {
    if (!/ABORTED|CANCELLED/i.test(r.failure()?.errorText ?? ''))
      errors.push('Network failure ' + r.resourceType())
  })
  async function capture(name: string) {
    await expect(page.locator('main')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(async () => {
        window.scrollTo(0, 0)
        for (const el of document.querySelectorAll('.messages')) el.scrollTop = 0
        await Promise.all(
          [...document.images].map(async (img) => {
            img.loading = 'eager'
            await img.decode()
          }),
        )
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect.soft(overflow, name + ' at ' + width).toBeLessThanOrEqual(1)
      if (process.env.TWIGGY_SCREENSHOTS === 'true')
        await page.screenshot({
          path: 'screenshots/' + width + 'x' + height + '/' + name + '.png',
          animations: 'disabled',
          maskColor: '#dce4d9',
          mask: [page.getByLabel('Invitation URL')],
        })
    }
  }
  const email = 'visual-' + Date.now() + '@example.test'
  await page.goto('/signup')
  await expect(page.getByText('Join Twiggy')).toBeVisible()
  await capture('01-welcome')
  await page.getByLabel('Display name').fill('Visual User')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('Password12345')
  await page.getByLabel('Confirm password').fill('Password12345')
  await capture('02-demo-login')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
  await capture('03-signup')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('Password12345')
  await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.locator('.restaurant').first()).toBeVisible()
  await capture('04-discovery')
  await page.goto('/restaurants/R001')
  await expect(page.locator('.dish').first()).toBeVisible()
  await capture('05-menu')
  await page.goto('/chat')
  await page.getByLabel('Message Genie').fill('Find a dosa')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.locator('.suggestions .dish').first()).toBeVisible()
  await expect(page.getByText(/Which one should I add/)).toBeVisible()
  await capture('06-chat')
  await page.getByLabel('Message Genie').fill('Order D0001')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'confirm order', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Cart', exact: true }).click()
  await expect(page.getByText('Checkout')).toBeVisible()
  await capture('07-cart')
  await page.getByText('Checkout').click()
  await expect(page.getByText('Confirm Order', { exact: true })).toBeVisible()
  await capture('08-checkout')
  await page.getByText('Confirm Order', { exact: true }).click()
  await expect(page.getByText('Reorder to cart')).toBeVisible()
  await capture('09-tracking')
  await expect(page.locator('.tag').filter({ hasText: 'delivered' })).toBeVisible({ timeout: 30000 })
  await page.goto('/profile')
  await expect(page.getByText('Save profile')).toBeVisible()
  await capture('10-profile')
  await page.goto('/addresses')
  await expect(page.getByText('Simulated delivery point')).toBeVisible()
  await capture('11-addresses')
  await page.goto('/groups')
  await page.getByText('Create group order').click()
  await expect(page.locator('.dish').first()).toBeVisible()
  await capture('12-groups')
  await page.goto('/mcp')
  await expect(page.getByText('place_order')).toBeVisible()
  await capture('13-mcp')
  await page.goto('/report')
  await expect(page.getByText('Strict success', { exact: true })).toBeVisible()
  await capture('14-report')
  await page.goto('/preferences')
  await expect(page.locator('.dish').first()).toBeVisible()
  await expect(page.getByText('Order my usual')).toBeVisible()
  await capture('15-preferences')
  await page.getByText('Order my usual').click()
  await expect(page.getByLabel('Message Genie')).toHaveValue('Order my usual')
  await page.getByLabel('Send', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'confirm order', exact: true })).toBeVisible()
  await page.goto('/preferences')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByText('Clear preference memory').click()
  await expect(page.getByText(/No favourites yet/)).toBeVisible()
  await page.getByLabel('Remember delivered orders').uncheck()
  await expect(page.getByText(/Memory is off/)).toBeVisible()
  expect(errors).toEqual([])
})
