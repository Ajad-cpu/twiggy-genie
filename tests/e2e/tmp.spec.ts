import { test, expect } from '@playwright/test'

test('signup redirects to login and manual login reaches discovery', async ({ page }) => {
  const email = 'auth-' + Date.now() + '@example.test'
  const password = 'Password12345'
  await page.goto('/signup')
  await page.getByLabel('Display name').fill('Auth Regression')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText('Account created successfully. Please sign in to continue.')).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/discover/)
  await page.goto('/discover')
  await expect(page.locator('.restaurant').first()).toBeVisible()
  await page.getByRole('button', { name: 'Navigation' }).click()
  await page.getByText('Sign out').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Create account')).toBeVisible({ timeout: 5000 })
})