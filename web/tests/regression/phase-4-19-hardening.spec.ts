import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';

const user = {
  id: 'ac6d82fa-4ecc-4b66-955c-85c315c73872',
  email: 'regression@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};

const authStub = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json');
  if (request.method === 'GET' && request.url === '/auth/v1/user') {
    response.end(JSON.stringify(user));
  } else {
    response.writeHead(404).end('{}');
  }
});

function mockSession() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const claims = encode({ sub: user.id, aud: user.aud, role: user.role, exp: expiresAt, aal: 'aal1' });
  return 'base64-' + encode({
    access_token: `${header}.${claims}.synthetic`,
    refresh_token: 'synthetic',
    expires_at: expiresAt,
    user,
  });
}

test.describe('Phase 4.19 UX & Contextual Settings Hardening Regression', () => {
  test.beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      authStub.once('error', reject).listen(54321, '127.0.0.1', resolve);
    });
  });
  test.afterAll(async () => {
    if (!authStub.listening) return;
    await new Promise<void>((resolve) => {
      authStub.close(() => resolve());
      authStub.closeAllConnections();
    });
  });

  test.beforeEach(async ({ page, context, baseURL }) => {
    if (!baseURL || new URL(baseURL).hostname !== 'localhost') throw new Error('This suite requires the local mock app.');
    await context.addCookies([{ name: 'sb-127-auth-token', value: mockSession(), url: baseURL }]);
    await page.route('**/api/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const responses: Record<string, unknown> = {
        '/api/auth/me': { user: { ...user, name: 'Regression user', role: 'ADMIN', status: 'ACTIVE',
          tenantId: 'synthetic-workspace', companyName: 'Regression workspace' } },
        '/api/crm/leads': { leads: [], stats: [] },
        '/api/crm/invoices': { invoices: [], stats: [] },
        '/api/crm/quotations': { quotations: [], stats: [] },
        '/api/crm/pipeline': { items: [], stats: [] },
        '/api/crm/notifications': { notifications: [], unreadCount: 0 },
      };
      await route.fulfill({ json: { success: true, data: responses[pathname] ?? {} } });
    });
    await page.addLocatorHandler(
      page.getByRole('heading', { name: /two-factor|mfa/i }),
      async () => {
        const closeBtn = page.getByRole('button', { name: 'Close' });
        if (await closeBtn.isVisible().catch(() => false)) {
          await closeBtn.click();
        } else {
          await page.keyboard.press('Escape');
        }
      }
    );
  });

  test('REG-001 View mode state persists in localStorage across module navigation', async ({ page }) => {
    await page.goto('/leads');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('heading', { name: 'Contacts', exact: true })).toBeVisible();

    // Set view mode in localStorage
    await page.evaluate(() => {
      localStorage.setItem('crm:view:leads', 'table');
      window.dispatchEvent(new CustomEvent('crm-viewmode-change', {
        detail: { moduleKey: 'leads', viewMode: 'table' }
      }));
    });

    await page.goto('/quotations');
    await expect(page.getByRole('heading', { name: 'Quotations', exact: true })).toBeVisible();
    await page.goto('/leads');
    await expect(page.getByRole('heading', { name: 'Contacts', exact: true })).toBeVisible();
    const storedValue = await page.evaluate(() => localStorage.getItem('crm:view:leads'));
    expect(storedValue).toBe('table');
  });

  test('REG-002 Invoices Contextual Settings drawer opens from CRM Settings and allows section switching', async ({ page }) => {
    await page.route('**/api/crm/settings/**', async (route) => {
      await route.fulfill({ json: { success: true, data: {} } });
    });
    await page.goto('/settings?section=crm&module=invoices');
    await page.waitForLoadState('domcontentloaded');

    // Drawer should open with Invoice Settings sections
    const drawer = page.locator('[data-slot="sheet-content"], [role="dialog"]:not([data-nextjs-dialog])').first();
    await expect(drawer).toBeVisible({ timeout: 15000 });

    // Switch sections inside the drawer
    const taxSectionBtn = drawer.getByRole('button', { name: /tax/i }).first();
    await expect(taxSectionBtn).toBeVisible({ timeout: 10000 });
    await taxSectionBtn.click();

    // Close drawer via Escape
    await page.keyboard.press('Escape');
  });

  test('REG-003 Quotations page loads with standard CRM Page Container and Toolbar', async ({ page }) => {
    await page.goto('/quotations');
    await page.waitForLoadState('domcontentloaded');

    // Verify container and action buttons
    const heading = page.getByRole('heading', { name: /quotations/i }).first();
    await expect(heading).toBeVisible({ timeout: 15000 });

    const newQuoteBtn = page.getByRole('button', { name: /create quote|new quote|create quotation/i }).first();
    await expect(newQuoteBtn).toBeVisible({ timeout: 10000 });
  });

  test('REG-004 Deals page loads pipeline board with CRM Toolbar actions', async ({ page }) => {
    await page.goto('/deals');
    await page.waitForLoadState('domcontentloaded');

    // Verify deals header or pipeline board
    const dealsHeading = page.getByRole('heading', { name: /deals|pipeline/i }).first();
    await expect(dealsHeading).toBeVisible({ timeout: 15000 });
  });

  for (const allocated of [true, false]) {
    test(`edits ${allocated ? 'allocated' : 'unallocated'} payments from Project Payment History`, async ({ page }) => {
      const projectId = 'payment-edit-project';
      const paymentId = 'payment-edit-receipt';
      const api = `**/api/crm/projects/${projectId}`;
      const paymentDate = '2026-12-10T12:00:00.000Z';
      const updatedAt = '2026-12-11T12:00:00.000Z';
      let payment = {
        id: paymentId,
        projectId,
        paymentNumber: 'PAY-TEST',
        paymentDate,
        updatedAt,
        paymentType: 'ADVANCE',
        amount: '20000',
        currency: 'INR',
        status: 'SUCCESS',
        canEdit: true,
        allocations: allocated ? [{ id: 'allocation', amount: '20000', invoiceId: 'mock-invoice' }] : [],
      };
      const reversedPayment = {
        ...payment, id: 'reversed-receipt', status: 'REFUNDED', reversedAt: updatedAt, canEdit: false,
      };

      await page.route(api, (route) => route.fulfill({
        json: { success: true, data: {
          id: projectId, name: 'Payment Edit Project', status: 'IN_PROGRESS', canViewFinancials: true,
        } },
      }));
      await page.route(`${api}/payments`, (route) => route.fulfill({
        json: { success: true, payments: [payment, reversedPayment] },
      }));
      await page.route(`${api}/payments/${paymentId}`, async (route) => {
        expect(route.request().method()).toBe('PATCH');
        const patch = route.request().postDataJSON();
        expect(patch).toEqual({
          amount: allocated ? '20000' : '25000',
          paymentType: 'FINAL',
          paymentDate,
          updatedAt,
        });
        payment = { ...payment, ...patch };
        await route.fulfill({ json: { success: true } });
      });

      await page.goto(`/projects/${projectId}`);
      await expect(page.getByRole('button', { name: 'Edit payment', exact: true })).toHaveCount(1);
      await page.getByRole('button', { name: 'Edit payment', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Edit payment' });
      const amount = dialog.getByRole('textbox', { name: 'Amount' });
      await expect(amount).toHaveValue('20000');
      if (allocated) {
        await expect(amount).not.toBeEditable();
      } else {
        await amount.fill('25000');
      }
      await dialog.getByRole('combobox', { name: 'Payment type' }).click();
      await page.getByRole('option', { name: 'Final', exact: true }).click();
      await dialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(dialog).toBeHidden();
      const updatedRow = page.getByRole('row').filter({ hasText: 'Final' });
      await expect(updatedRow).toContainText(allocated ? '20,000' : '25,000');
      await page.reload();
      await expect(updatedRow).toContainText(allocated ? '20,000' : '25,000');
    });
  }
});
