import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
async function signup(page: import('@playwright/test').Page) {
  const email = randomUUID() + '@example.test'
  const password = 'Password-' + randomUUID()
  await page.goto('/signup')
  await page.getByLabel('Display name').fill('Voice User')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/discover/)
}
test('voice callbacks only populate a reviewable draft, and denied permission leaves typing available', async ({
  page,
}) => {
  // Inject browser events only. Chat, authentication and checkout use the real server.
  await page.addInitScript(() => {
    let attempt = 0
    class Recognition {
      lang = ''
      onend!: () => void
      onerror!: (e: { error: string }) => void
      onresult!: (e: { results: { transcript: string }[][] }) => void
      start() {
        if (++attempt === 2) setTimeout(() => this.onerror({ error: 'not-allowed' }), 10)
      }
      stop() {
        this.onresult({ results: [[{ transcript: this.lang === 'hi-IN' ? 'दो प्लेट कर दो' : 'yes' }]] })
        this.onend()
      }
      abort() {
        this.onend()
      }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition })
  })
  await signup(page)
  await expect(page.locator('.restaurant').first()).toBeVisible()
  await page.goto('/chat')
  const text = page.getByLabel('Message Genie')
  await text.fill('Order D0001')
  await page.getByLabel('Send', { exact: true }).click()
  const confirm = page.getByRole('button', { name: 'confirm order', exact: true })
  await expect(confirm).toBeVisible()
  let messages = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/chat')) messages++
  })
  await page.getByLabel('Start recording').click()
  await expect(confirm).toBeDisabled()
  await page.getByLabel('Stop recording').click()
  await expect(text).toHaveValue('yes')
  await expect(confirm).toBeVisible()
  await page.getByLabel('Start recording').click()
  await expect(page.getByText(/permission denied/)).toBeVisible()
  await text.fill('')
  await page.getByLabel('Recognition language').selectOption('hi-IN')
  await page.getByLabel('Start recording').click()
  await page.getByLabel('Stop recording').click()
  await expect(text).toHaveValue('दो प्लेट कर दो')
  expect(messages).toBe(0)
  await text.fill('Mera order kahan hai?')
  await page.getByLabel('Send', { exact: true }).click()
  await expect(page.getByText(/no orders yet/).first()).toBeVisible()
  expect(messages).toBe(1)
})
test('text fallback works without a recognition API on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addInitScript(() => {
    for (const property of ['SpeechRecognition', 'webkitSpeechRecognition'])
      Object.defineProperty(window, property, { value: undefined })
  })
  await signup(page)
  await page.goto('/chat')
  await expect(page.getByText(/Voice unavailable/)).toBeVisible()
  await page.getByLabel('Chat history').click()
  await expect(page.locator('dialog').getByText('New conversation')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Open chat cart').click()
  await expect(page.locator('dialog').getByText('Your cart is empty.')).toBeVisible()
  await page.getByLabel('Close drawer').click()
  await page.getByLabel('Message Genie').fill('Show my cart')
  await page.getByLabel('Send', { exact: true }).click()
  await expect(page.locator('.messages')).toContainText('Your cart is empty.')
})
