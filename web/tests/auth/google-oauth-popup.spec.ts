import { test, expect } from '@playwright/test';

test.describe('Google OAuth Same-Tab Redirect Flow', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Clicking Continue with Google initiates same-tab OAuth redirect without opening a popup (desktop)', async ({ page }) => {
    await page.goto('/login');

    let popupOpened = false;
    page.on('popup', () => {
      popupOpened = true;
    });

    // Intercept the external Supabase authorize navigation so we don't depend on external Google UI
    let capturedAuthorizeUrl = '';
    await page.route('**/auth/v1/authorize**', async (route) => {
      capturedAuthorizeUrl = route.request().url();
      await route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' });
    });

    const googleButton = page.getByRole('button', { name: /continue with google/i });
    await expect(googleButton).toBeVisible();
    await googleButton.click();

    await expect.poll(() => capturedAuthorizeUrl, { timeout: 10000 }).toContain('/auth/v1/authorize');
    expect(popupOpened).toBe(false);

    const parsed = new URL(capturedAuthorizeUrl);
    expect(parsed.searchParams.get('provider')).toBe('google');
    expect(parsed.searchParams.get('redirect_to')).toContain('/api/auth/callback');
    expect(parsed.searchParams.get('code_challenge')).toBeTruthy();
    expect(parsed.searchParams.get('code_challenge_method')).toBe('s256');
  });

  test('Clicking Continue with Google initiates same-tab OAuth redirect on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');

    let capturedAuthorizeUrl = '';
    await page.route('**/auth/v1/authorize**', async (route) => {
      capturedAuthorizeUrl = route.request().url();
      await route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' });
    });

    const googleButton = page.getByRole('button', { name: /continue with google/i });
    await expect(googleButton).toBeVisible();
    await googleButton.click();

    await expect.poll(() => capturedAuthorizeUrl, { timeout: 10000 }).toContain('/auth/v1/authorize');
    const parsed = new URL(capturedAuthorizeUrl);
    expect(parsed.searchParams.get('provider')).toBe('google');
    expect(parsed.searchParams.get('redirect_to')).toContain('/api/auth/callback');
  });
});
