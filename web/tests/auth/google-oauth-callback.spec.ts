import { test, expect } from '@playwright/test';

test.describe('Google OAuth Callback Route', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('redirects cancelled OAuth error back to /login with clear message and working retry', async ({ page }) => {
    await page.goto('/api/auth/callback?error=access_denied&error_description=User+cancelled');

    await page.waitForURL(/\/login/);
    expect(page.url()).toContain('/login');
    await expect(page.getByText(/cancelled/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });

  test('redirects direct navigation with no code back to /login with clear error', async ({ page }) => {
    await page.goto('/api/auth/callback');

    await page.waitForURL(/\/login/);
    expect(page.url()).toContain('/login');
    await expect(page.getByText(/no authentication code/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });

  test('redirects invalid/expired authorization code back to /login without authenticating', async ({ page }) => {
    await page.goto('/api/auth/callback?code=invalid-expired-test-code');

    await page.waitForURL(/\/login/);
    expect(page.url()).toContain('/login');
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });

  test('prevents open-redirect attacks via next parameter', async ({ page }) => {
    await page.goto('/api/auth/callback?error=access_denied&next=https://evil.example.com');

    await page.waitForURL(/\/login/);
    expect(page.url()).not.toContain('evil.example.com');
    expect(page.url()).toContain('/login');
  });
});
