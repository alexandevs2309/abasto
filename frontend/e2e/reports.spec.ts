import { test, expect } from '@playwright/test';

const user = process.env.SMOKE_USER || 'smoke_ui';
const pass = process.env.SMOKE_PASS || '';
const api = 'http://127.0.0.1:8000/api/v1';

async function loginSeed(page: any) {
  const res = await page.request.post(`${api}/auth/login/`, { data: { username: user, password: pass } });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  await page.addInitScript((d: any) => {
    localStorage.setItem('colmado_token', d.token);
    localStorage.setItem('colmado_company', d.memberships?.[0]?.company_id || '');
    localStorage.setItem('colmado_branch', d.memberships?.[0]?.branch_id || '');
  }, data);
  return data;
}

test('reports route requires auth', async ({ page }) => {
  await page.goto('/reports');
  await page.waitForURL('**/login');
});

test('reports page renders summary and sections', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Centro de operaciones', exact: true })).toBeVisible();
  await expect(page.getByText('Ventas (API)')).toBeVisible();
  await expect(page.getByText('Productos sin existencias').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ventas recientes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Movimientos de inventario recientes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Estado de caja' })).toBeVisible();
});

test('reports handles 401', async ({ page }) => {
  await loginSeed(page);
  await page.route('**/api/v1/sales/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid token' }) }));
  await page.goto('/reports');
  await page.waitForURL('**/login');
});
